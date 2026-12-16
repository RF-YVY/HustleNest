"""PDF report generation service."""
from __future__ import annotations

from datetime import date, datetime, timedelta
from html import escape
from typing import Tuple

from ..data import order_repository, product_repository
from ..models.order_models import AppSettings
from . import expense_service, finance_service, report_layout


def zero_sale_details(start_date=None, end_date=None):
    details = []
    for row in order_repository.fetch_order_report(start_date, end_date):
        if row.status.casefold() not in {"shipped", "completed", "delivered"}:
            continue
        order = order_repository.fetch_order(row.order_id)
        if not order:
            continue
        for item in order.items:
            if item.unit_price == 0 and item.quantity > 0:
                details.append(dict(order_id=row.order_id, number=row.order_number,
                    customer=row.customer_name, date=row.order_date.isoformat(),
                    product=item.product_name, quantity=item.quantity, revenue=0,
                    cost=item.line_cost, profit=-item.line_cost,
                    notes=item.price_adjustment_note or order.notes))
    return details


def _zero_sale_html(start, end):
    rows = zero_sale_details(start, end)
    if not rows:
        return ""
    html = (
        '<h2>Completed $0 items and replacement costs</h2>'
        '<p class="note">Cost of goods sold already includes the costs below.</p>'
        f'{report_layout.TABLE}<thead><tr><th>Order / customer</th><th>Product</th>'
        '<th class="text-right">Qty</th><th class="text-right">Revenue</th><th class="text-right">Cost</th>'
        '<th class="text-right">Net contribution</th><th>Notes</th></tr></thead><tbody>'
    )
    for r in rows:
        html += (
            f"<tr><td>{escape(r['number'])}<br>{escape(r['customer'])}</td><td>{escape(r['product'])}</td>"
            f'<td class="text-right">{r["quantity"]}</td><td class="text-right">$0.00</td>'
            f'<td class="text-right">{_format_currency(r["cost"])}</td>'
            f'<td class="text-right">{_format_currency(r["profit"])}</td><td>{escape(r["notes"])}</td></tr>'
        )
    return html + "</tbody></table>"


def _format_currency(amount: float) -> str:
    """Format a number as currency."""
    sign = "-" if amount < 0 else ""
    return f"{sign}${abs(amount):,.2f}"


def _format_percent(value: float) -> str:
    """Format a number as a percentage."""
    return f"{value * 100:.1f}%"


def _get_period_dates(period: str) -> Tuple[date, date]:
    """
    Get start and end dates for a named period.
    
    Args:
        period: One of "this_month", "last_month", "this_quarter", "last_quarter",
                "this_year", "last_year", "last_30_days", "last_90_days"
    
    Returns:
        Tuple of (start_date, end_date)
    """
    today = date.today()
    
    if period == "this_month":
        start = today.replace(day=1)
        end = today
    elif period == "last_month":
        first_of_this_month = today.replace(day=1)
        end = first_of_this_month - timedelta(days=1)
        start = end.replace(day=1)
    elif period == "this_quarter":
        quarter = (today.month - 1) // 3
        start = date(today.year, quarter * 3 + 1, 1)
        end = today
    elif period == "last_quarter":
        quarter = (today.month - 1) // 3
        if quarter == 0:
            start = date(today.year - 1, 10, 1)
            end = date(today.year - 1, 12, 31)
        else:
            start = date(today.year, (quarter - 1) * 3 + 1, 1)
            end_month = quarter * 3
            if end_month == 3:
                end = date(today.year, 3, 31)
            elif end_month == 6:
                end = date(today.year, 6, 30)
            else:
                end = date(today.year, 9, 30)
    elif period == "this_year":
        start = date(today.year, 1, 1)
        end = today
    elif period == "last_year":
        start = date(today.year - 1, 1, 1)
        end = date(today.year - 1, 12, 31)
    elif period == "last_30_days":
        start = today - timedelta(days=30)
        end = today
    elif period == "last_90_days":
        start = today - timedelta(days=90)
        end = today
    else:
        # Default to this month
        start = today.replace(day=1)
        end = today
    
    return start, end


def generate_sales_report_html(
    start_date: date,
    end_date: date,
    settings: AppSettings,
    include_details: bool = True,
) -> str:
    """
    Generate an HTML sales report.
    
    Args:
        start_date: Report start date
        end_date: Report end date
        settings: Application settings
        include_details: Whether to include order details
    
    Returns:
        HTML string
    """
    # Get data
    orders = order_repository.list_orders_in_range(start_date, end_date)
    total_sales = sum(o.total_amount for o in orders)
    total_cost = sum(o.total_cost for o in orders)
    total_profit = total_sales - total_cost
    margin = (total_profit / total_sales * 100) if total_sales > 0 else 0
    
    paid_sales = sum(o.total_amount for o in orders if o.is_paid)
    unpaid_sales = sum(o.total_amount for o in orders if not o.is_paid)
    
    # Get product breakdown
    product_sales = order_repository.get_product_sales_summary(start_date, end_date)
    
    html = f"""
<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <title>Sales Report</title>
    <style>{report_layout.STYLES}</style>
</head>
<body>
    {report_layout.header("Sales Report", settings.business_name, report_layout.period(start_date, end_date))}
    {report_layout.metrics([
        ("Total sales", _format_currency(total_sales), ""),
        ("Paid sales", _format_currency(paid_sales), "paid"),
        ("Unpaid sales", _format_currency(unpaid_sales), "unpaid"),
        ("Total cost", _format_currency(total_cost), ""),
        ("Gross profit", _format_currency(total_profit), "positive" if total_profit >= 0 else "negative"),
        ("Gross margin", f"{margin:.1f}%", ""),
    ])}
    
    <h2>Product Performance</h2>
    {report_layout.TABLE}
        <thead>
            <tr>
                <th>Product</th>
                <th class="text-right">Qty Sold</th>
                <th class="text-right">Revenue</th>
                <th class="text-right">Cost</th>
                <th class="text-right">Profit</th>
                <th class="text-right">Margin</th>
            </tr>
        </thead>
        <tbody>
"""
    
    for product in product_sales[:20]:
        html += f"""
            <tr>
                <td>{escape(product.product_name)}</td>
                <td class="text-right">{product.total_quantity}</td>
                <td class="text-right">{_format_currency(product.total_sales)}</td>
                <td class="text-right">{_format_currency(product.total_cost)}</td>
                <td class="text-right {'positive' if product.total_profit >= 0 else 'negative'}">{_format_currency(product.total_profit)}</td>
                <td class="text-right">{product.margin * 100:.1f}%</td>
            </tr>
"""
    
    if not product_sales:
        html += '<tr><td class="empty" colspan="6">No product sales in this period.</td></tr>'
    elif len(product_sales) > 20:
        html += '<tr><td class="note" colspan="6">Showing the first 20 products.</td></tr>'
    html += """
        </tbody>
    </table>
"""
    
    if include_details:
        html += f"""
    <h2>Order Details ({len(orders)} orders)</h2>
    {report_layout.TABLE}
        <thead>
            <tr>
                <th>Order #</th>
                <th>Date</th>
                <th>Customer</th>
                <th>Status</th>
                <th class="text-right">Amount</th>
            </tr>
        </thead>
        <tbody>
"""
        for order in orders[:50]:
            html += f"""
            <tr>
                <td>{escape(order.order_number)}</td>
                <td>{order.order_date.strftime('%Y-%m-%d')}</td>
                <td>{escape(order.customer_name)}</td>
                <td>{escape(order.status)}</td>
                <td class="text-right">{_format_currency(order.total_amount)}</td>
            </tr>
"""
        
        if not orders:
            html += '<tr><td class="empty" colspan="5">No orders in this period.</td></tr>'
        elif len(orders) > 50:
            html += f"""
            <tr>
                <td colspan="5" style="text-align: center; font-style: italic;">
                    ... and {len(orders) - 50} more orders
                </td>
            </tr>
"""
        
        html += """
        </tbody>
    </table>
"""
    
    html += f"""
    {_zero_sale_html(start_date, end_date)}
    {report_layout.footer()}
</body>
</html>
"""
    
    return html


def generate_inventory_report_html(settings: AppSettings) -> str:
    """
    Generate an HTML inventory report.
    
    Args:
        settings: Application settings
    
    Returns:
        HTML string
    """
    products = product_repository.list_products()
    unit_costs = {
        product.id: product.total_unit_cost + product_repository.product_material_cost(product.id)
        for product in products
        if product.id is not None
    }
    
    # Sort by inventory count (low first)
    products.sort(key=lambda p: p.inventory_count)
    
    low_stock = [p for p in products if p.inventory_count <= settings.low_inventory_threshold]
    total_value = sum(p.inventory_count * unit_costs.get(p.id, p.total_unit_cost) for p in products)
    total_retail = sum(p.inventory_count * p.default_unit_price for p in products)
    
    html = f"""
<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <title>Inventory Report</title>
    <style>{report_layout.STYLES}</style>
</head>
<body>
    {report_layout.header("Inventory Report", settings.business_name, f"Stock as of {date.today():%b %d, %Y}")}
    {report_layout.metrics([
        ("Products", str(len(products)), ""),
        ("Units in stock", str(sum(p.inventory_count for p in products)), ""),
        ("Inventory at cost", _format_currency(total_value), ""),
        ("Inventory at retail", _format_currency(total_retail), ""),
    ], columns=4)}
"""
    
    if low_stock:
        html += f"""
    <div class="alert">
        <strong>Low stock:</strong> {len(low_stock)} {'product' if len(low_stock) == 1 else 'products'} at or below {settings.low_inventory_threshold} units
    </div>
"""
    
    html += f"""
    <h2>Full Inventory</h2>
    {report_layout.TABLE}
        <thead>
            <tr>
                <th>SKU</th>
                <th>Product Name</th>
                <th>Status</th>
                <th class="text-right">In Stock</th>
                <th class="text-right">Unit Cost</th>
                <th class="text-right">Unit Price</th>
                <th class="text-right">Value</th>
            </tr>
        </thead>
        <tbody>
"""
    
    for product in products:
        is_low = product.inventory_count <= settings.low_inventory_threshold
        stock_class = "low-stock" if is_low else ""
        unit_cost = unit_costs.get(product.id, product.total_unit_cost)
        value = product.inventory_count * unit_cost
        
        html += f"""
            <tr>
                <td>{escape(product.sku)}</td>
                <td>{escape(product.name)}</td>
                <td>{escape(product.status)}</td>
                <td class="text-right {stock_class}">{product.inventory_count}</td>
                <td class="text-right">{_format_currency(unit_cost)}</td>
                <td class="text-right">{_format_currency(product.default_unit_price)}</td>
                <td class="text-right">{_format_currency(value)}</td>
            </tr>
"""

    if not products:
        html += '<tr><td class="empty" colspan="7">No products in inventory.</td></tr>'
    html += f"""
        </tbody>
    </table>
    
    {report_layout.footer(f"Low stock threshold of {settings.low_inventory_threshold} units")}
</body>
</html>
"""
    
    return html


def generate_pnl_report_html(
    start_date: date,
    end_date: date,
    settings: AppSettings,
) -> str:
    """
    Generate an HTML Profit & Loss statement.
    
    Args:
        start_date: Report start date
        end_date: Report end date
        settings: Application settings
    
    Returns:
        HTML string
    """
    # Get financial data
    report_rows = order_repository.fetch_order_report(start_date, end_date)
    revenue = sum(row.total_amount for row in report_rows)
    cogs = sum(row.total_cost for row in report_rows)
    gross_profit = revenue - cogs
    
    # Get paid/unpaid breakdown
    orders = order_repository.list_orders_in_range(start_date, end_date)
    paid_sales = sum(o.total_amount for o in orders if o.is_paid)
    unpaid_sales = sum(o.total_amount for o in orders if not o.is_paid)
    
    expenses = finance_service.calculate_expense_total(start_date=start_date, end_date=end_date)
    losses = finance_service.calculate_loss_total(start_date=start_date, end_date=end_date)
    
    operating_profit = gross_profit - expenses - losses
    
    # Get expense breakdown
    expense_breakdown = expense_service.get_expense_breakdown(start_date, end_date)
    
    gross_margin = gross_profit / revenue * 100 if revenue > 0 else 0
    expense_rows = "".join(
        f'<tr><td>{escape(category)}</td><td class="text-right">{_format_currency(amount)}</td></tr>'
        for category, amount in sorted(expense_breakdown.items(), key=lambda item: (-item[1], item[0].casefold()))
    )
    loss_row = (
        f'<tr><td>Losses and write-offs</td><td class="text-right negative">{_format_currency(losses)}</td></tr>'
        if losses > 0 else ""
    )
    return f"""
<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <title>Profit &amp; Loss Statement</title>
    <style>{report_layout.STYLES}</style>
</head>
<body>
    {report_layout.header("Profit & Loss Statement", settings.business_name, report_layout.period(start_date, end_date))}
    {report_layout.metrics([
        ("Sales revenue", _format_currency(revenue), ""),
        ("Gross margin", f"{gross_margin:.1f}%", ""),
        ("Net operating profit", _format_currency(operating_profit), "positive" if operating_profit >= 0 else "negative"),
    ])}
    <h2>Revenue and cost of goods sold</h2>
    {report_layout.TABLE}
        <thead><tr><th width="72%">Line item</th><th class="text-right">Amount</th></tr></thead>
        <tbody>
            <tr><td>Sales revenue</td><td class="text-right">{_format_currency(revenue)}</td></tr>
            <tr><td>Paid sales</td><td class="text-right">{_format_currency(paid_sales)}</td></tr>
            <tr><td>Unpaid sales</td><td class="text-right">{_format_currency(unpaid_sales)}</td></tr>
            <tr><td>Cost of goods sold</td><td class="text-right">{_format_currency(cogs)}</td></tr>
            <tr><td class="total">Gross profit</td><td class="text-right total">{_format_currency(gross_profit)}</td></tr>
        </tbody>
    </table>
    <h2>Operating expenses and losses</h2>
    {report_layout.TABLE}
        <thead><tr><th width="72%">Category</th><th class="text-right">Amount</th></tr></thead>
        <tbody>
            {expense_rows}
            <tr><td class="total">Total operating expenses</td><td class="text-right total">{_format_currency(expenses)}</td></tr>
            {loss_row}
            <tr><td class="grand-total">Net operating profit</td><td class="text-right grand-total">{_format_currency(operating_profit)}</td></tr>
        </tbody>
    </table>
    {_zero_sale_html(start_date, end_date)}
    {report_layout.footer()}
</body>
</html>
"""



def generate_customer_report_html(
    start_date: date,
    end_date: date,
    settings: AppSettings,
) -> str:
    """
    Generate an HTML customer sales report.
    
    Args:
        start_date: Report start date
        end_date: Report end date
        settings: Application settings
    
    Returns:
        HTML string
    """
    customers = order_repository.get_customer_sales_summary(start_date, end_date)
    
    # Sort by total sales
    customers.sort(key=lambda c: c.total_sales, reverse=True)
    
    total_revenue = sum(c.total_sales for c in customers)
    total_orders = sum(c.order_count for c in customers)
    
    html = f"""
<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <title>Customer Report</title>
    <style>{report_layout.STYLES}</style>
</head>
<body>
    {report_layout.header("Customer Report", settings.business_name, report_layout.period(start_date, end_date))}
    {report_layout.metrics([
        ("Customers", str(len(customers)), ""),
        ("Orders", str(total_orders), ""),
        ("Total revenue", _format_currency(total_revenue), ""),
    ])}
    
    <h2>Customer Sales Ranking</h2>
    {report_layout.TABLE}
        <thead>
            <tr>
                <th>#</th>
                <th>Customer</th>
                <th class="text-right">Orders</th>
                <th class="text-right">Total Sales</th>
                <th class="text-right">Avg Order</th>
                <th class="text-right">% of Revenue</th>
            </tr>
        </thead>
        <tbody>
"""
    
    for i, customer in enumerate(customers[:50], start=1):
        pct = (customer.total_sales / total_revenue * 100) if total_revenue > 0 else 0
        html += f"""
            <tr>
                <td>{i}</td>
                <td>{escape(customer.customer_name)}</td>
                <td class="text-right">{customer.order_count}</td>
                <td class="text-right">{_format_currency(customer.total_sales)}</td>
                <td class="text-right">{_format_currency(customer.average_order)}</td>
                <td class="text-right">{pct:.1f}%</td>
            </tr>
"""
    
    if not customers:
        html += '<tr><td class="empty" colspan="6">No customers with sales in this period.</td></tr>'
    elif len(customers) > 50:
        html += '<tr><td class="note" colspan="6">Showing the top 50 customers by sales.</td></tr>'
    html += f"""
        </tbody>
    </table>
    
    {report_layout.footer()}
</body>
</html>
"""
    
    return html


def generate_comparison_report_html(
    period1_start: date,
    period1_end: date,
    period2_start: date,
    period2_end: date,
    period1_label: str,
    period2_label: str,
    settings: AppSettings,
) -> str:
    """
    Generate an HTML comparison report between two periods.
    
    Args:
        period1_start, period1_end: First period dates
        period2_start, period2_end: Second period dates
        period1_label, period2_label: Labels for the periods
        settings: Application settings
    
    Returns:
        HTML string
    """
    # Get period 1 data
    p1_rows = order_repository.fetch_order_report(period1_start, period1_end)
    p1_revenue = sum(row.total_amount for row in p1_rows)
    p1_cost = sum(row.total_cost for row in p1_rows)
    p1_profit = p1_revenue - p1_cost
    p1_expenses = finance_service.calculate_expense_total(start_date=period1_start, end_date=period1_end)
    p1_orders = len(p1_rows)
    
    # Get period 2 data
    p2_rows = order_repository.fetch_order_report(period2_start, period2_end)
    p2_revenue = sum(row.total_amount for row in p2_rows)
    p2_cost = sum(row.total_cost for row in p2_rows)
    p2_profit = p2_revenue - p2_cost
    p2_expenses = finance_service.calculate_expense_total(start_date=period2_start, end_date=period2_end)
    p2_orders = len(p2_rows)
    
    def calc_change(current: float, previous: float) -> Tuple[float, str]:
        if previous == 0:
            if current == 0:
                return 0.0, "0%"
            return 0.0, "N/A"
        change = ((current - previous) / abs(previous)) * 100
        sign = "+" if change > 0 else ""
        return change, f"{sign}{change:.1f}%"
    
    rev_change, rev_change_str = calc_change(p1_revenue, p2_revenue)
    profit_change, profit_change_str = calc_change(p1_profit, p2_profit)
    order_change, order_change_str = calc_change(p1_orders, p2_orders)
    expense_change, expense_change_str = calc_change(p1_expenses, p2_expenses)
    _, cost_change_str = calc_change(p1_cost, p2_cost)
    changes = (rev_change_str, profit_change_str, expense_change_str, order_change_str, cost_change_str)
    change_note = "N/A indicates a zero baseline." if "N/A" in changes else ""
    
    html = f"""
<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <title>Period Comparison Report</title>
    <style>{report_layout.STYLES}</style>
</head>
<body>
    {report_layout.header("Period Comparison", settings.business_name, f"{period1_label} vs {period2_label}")}
    
    {report_layout.TABLE}
        <thead>
            <tr>
                <th>Metric</th>
                <th class="text-right">{escape(period1_label)}<br>{report_layout.period(period1_start, period1_end)}</th>
                <th class="text-right">{escape(period2_label)}<br>{report_layout.period(period2_start, period2_end)}</th>
                <th class="text-right">Change</th>
            </tr>
        </thead>
        <tbody>
            <tr>
                <td>Revenue</td>
                <td class="text-right">{_format_currency(p1_revenue)}</td>
                <td class="text-right">{_format_currency(p2_revenue)}</td>
                <td class="text-right {'positive' if rev_change > 0 else 'negative' if rev_change < 0 else ''}">{rev_change_str}</td>
            </tr>
            <tr>
                <td>Cost of Goods</td>
                <td class="text-right">{_format_currency(p1_cost)}</td>
                <td class="text-right">{_format_currency(p2_cost)}</td>
                <td class="text-right">{cost_change_str}</td>
            </tr>
            <tr>
                <td>Gross Profit</td>
                <td class="text-right">{_format_currency(p1_profit)}</td>
                <td class="text-right">{_format_currency(p2_profit)}</td>
                <td class="text-right {'positive' if profit_change > 0 else 'negative' if profit_change < 0 else ''}">{profit_change_str}</td>
            </tr>
            <tr>
                <td>Expenses</td>
                <td class="text-right">{_format_currency(p1_expenses)}</td>
                <td class="text-right">{_format_currency(p2_expenses)}</td>
                <td class="text-right {'negative' if expense_change > 0 else 'positive' if expense_change < 0 else ''}">{expense_change_str}</td>
            </tr>
            <tr>
                <td>Order Count</td>
                <td class="text-right">{p1_orders}</td>
                <td class="text-right">{p2_orders}</td>
                <td class="text-right {'positive' if order_change > 0 else 'negative' if order_change < 0 else ''}">{order_change_str}</td>
            </tr>
            <tr>
                <td>Avg Order Value</td>
                <td class="text-right">{_format_currency(p1_revenue / p1_orders if p1_orders > 0 else 0)}</td>
                <td class="text-right">{_format_currency(p2_revenue / p2_orders if p2_orders > 0 else 0)}</td>
                <td class="text-right">-</td>
            </tr>
        </tbody>
    </table>
    
    {report_layout.footer(change_note)}
</body>
</html>
"""
    
    return html
