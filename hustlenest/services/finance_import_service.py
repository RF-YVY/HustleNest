"""Read purchase and loss files using the same rows for preview and import."""
from __future__ import annotations

import csv
import re
from difflib import SequenceMatcher
from functools import lru_cache
from io import StringIO
from pathlib import Path
from sqlite3 import IntegrityError

from ..data import expense_repository, loss_repository
from ..data.vendor_repository import vendor_name_key
from ..models.order_models import Expense, LossRecord
from . import bookkeeping_service, import_service


FIELDS = {
    "date": {"label": "Date", "type": "date", "required": True},
    "amount": {"label": "Amount", "type": "number", "required": True},
    "category": {"label": "Category"},
    "description": {"label": "Description"},
    "reference": {"label": "Receipt / Reference Number"},
    "notes": {"label": "Notes"},
}
EXPENSE_FIELDS = {
    **FIELDS,
    "vendor": {"label": "Vendor"},
    "payment_method": {"label": "Payment Method"},
}
ALIASES = {
    "date": ("date", "expense date", "loss date", "purchase date", "sale date", "order date", "transaction date"),
    "amount": ("order total", "total paid", "grand total", "total amount", "amount", "expense amount", "loss amount", "total", "price", "cost", "line amount"),
    "category": ("category", "expense category", "loss category", "classification"),
    "description": ("description", "item", "items", "memo", "product", "reason"),
    "reference": ("receipt / reference number", "receipt number", "receipt #", "reference number", "reference", "order number", "order #", "invoice number", "invoice #"),
    "notes": ("notes", "details"),
    "vendor": ("vendor", "vendor name", "merchant", "supplier", "payee"),
    "payment_method": ("payment method", "payment type", "paid via"),
}


def _mapping(headers, fields):
    names = [re.sub(r"\s*\([^)]*\)\s*$", "", name).strip().casefold().replace("_", " ") for name in headers]
    names = [name.split(":", 1)[0] for name in names]
    return {
        field: names.index(alias)
        for field in fields
        if (alias := next((alias for alias in ALIASES[field] if alias in names), None))
    }


def read_file(path: Path, fields):
    if path.suffix == ".csv":
        raw = path.read_bytes()
        try:
            content, source = raw.decode("utf-8-sig"), "utf-8-sig"
        except UnicodeDecodeError:
            content, source = raw.decode("cp1252"), "cp1252"
        rows = list(csv.reader(StringIO(content, newline="")))
    else:
        from openpyxl import load_workbook
        workbook = load_workbook(path, read_only=True, data_only=True)
        try:
            sheet = workbook.active
            source = sheet.title
            rows = [[str(cell) if cell is not None else "" for cell in row] for row in sheet.values]
        finally:
            workbook.close()

    first = next((index for index, row in enumerate(rows) if any(cell.strip() for cell in row)), None)
    if first is None:
        raise ValueError("The file is empty.")
    header_index = first
    if sum(bool(cell.strip()) for cell in rows[first]) <= 1:
        header_index = next(
            (index for index in range(first + 1, min(first + 40, len(rows)))
             if {"date", "amount"} <= _mapping(rows[index], fields).keys()),
            first,
        )
    headers = rows[header_index]
    mappings = _mapping(headers, fields)
    data = []
    for line, row in enumerate(rows[header_index + 1:], start=header_index + 2):
        if not any(cell.strip() for cell in row):
            continue
        # Report footers have a summary label and no receipt reference.
        label = next(cell.strip().casefold() for cell in row if cell.strip())
        reference_index = mappings.get("reference", len(row))
        if label in {"total", "grand total", "subtotal"} and (
            reference_index >= len(row) or not row[reference_index].strip()
        ):
            continue
        data.append((line, row))

    category = "Materials & Supplies" if any(
        header.casefold().startswith("items: dtf gang sheet") for header in headers
    ) and "vendor" in fields else "Uncategorized"
    columns = [
        import_service.ImportColumn(index, header.strip() or f"Column {index + 1}",
                                    [row[index] if index < len(row) else "" for _, row in data[:5]])
        for index, header in enumerate(headers)
    ]
    return columns, data, source, mappings, category


def _normalize(value):
    return " ".join(value.casefold().split())



def _identity(record, kind):
    day = record.expense_date if kind == "expenses" else record.loss_date
    return day, round(record.amount * 100), _normalize(record.category), _normalize(record.description)


def resolve_rows(kind, rows, mappings, default_category, vendor_choices, default_vendor=None,
                 vendor_groups=None, category_groups=None, vendor_categories=None, row_categories=None):
    is_expense = kind == "expenses"
    vendors = {}
    for vendor in vendor_choices:
        key = _normalize(vendor.name)
        vendors[key] = vendor.id if key not in vendors else None
    similar_names = [(vendor_name_key(vendor.name), vendor.id) for vendor in vendor_choices]

    @lru_cache(maxsize=2048)
    def match_vendor(key):
        if key in vendors:
            return vendors[key], "exact" if vendors[key] is not None else "ambiguous"
        name = vendor_name_key(key)
        if not name:
            return None, "unmatched"
        matches = [vendor_id for candidate, vendor_id in similar_names if name == candidate]
        if len(matches) == 1:
            return matches[0], "similar"
        if matches:
            return None, "ambiguous"
        if len(name) >= 10:
            scores = sorted(
                (SequenceMatcher(None, name, candidate, autojunk=False).ratio(), vendor_id)
                for candidate, vendor_id in similar_names
            )
            if scores and scores[-1][0] >= .92:
                if len(scores) == 1 or scores[-1][0] - scores[-2][0] >= .06:
                    return scores[-1][1], "similar"
                return None, "ambiguous"
        return None, "unmatched"

    vendor_groups = vendor_groups or {}
    category_groups = category_groups or {}
    vendor_categories = vendor_categories or {}
    row_categories = row_categories or {}
    lookup = {mapping.target_field: mapping.source_column for mapping in mappings}
    for line, row in rows:
        def value(field):
            index = lookup.get(field, len(row))
            return row[index].strip() if index < len(row) else ""

        vendor, source_category = value("vendor"), value("category")
        vendor_key = _normalize(vendor)
        category = (row_categories.get(str(line)) or category_groups.get(_normalize(source_category), source_category)
                    or vendor_categories.get(vendor_key) or default_category)
        if vendor_key in vendor_groups:
            vendor_id, vendor_match = vendor_groups[vendor_key], "manual"
        elif vendor:
            vendor_id, vendor_match = match_vendor(vendor_key)
        else:
            vendor_id, vendor_match = default_vendor, "default"
        reference = value("reference")
        description = " · ".join(filter(None, (
            f"Ref #{reference}" if reference else "", vendor if not vendor_id else "", value("description"),
        )))
        preview = dict(line=line, source_vendor=vendor, source_category=source_category,
                       vendor_key=_normalize(vendor), category_key=_normalize(source_category),
                       vendor_id=vendor_id, vendor_match=vendor_match, category=category, description=description,
                       date=value("date"), amount=value("amount"), error="")
        try:
            raw_date = value("date")
            day = import_service._parse_date(raw_date)
            if day is None:
                raise ValueError("Enter a valid date.")
            raw_amount = value("amount").removeprefix("$").strip()
            if not re.fullmatch(r"(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?", raw_amount):
                raise ValueError("Enter a positive amount with up to two decimal places.")
            cents = bookkeeping_service.cents(raw_amount.replace(",", ""))
            if cents <= 0:
                raise ValueError("Amount must be greater than zero.")
            if len(category) > 120:
                raise ValueError("Category must be 120 characters or fewer.")
            preview.update(date=day.isoformat(), amount=f"{cents / 100:.2f}")
            if is_expense:
                record = Expense(None, category, cents / 100, day, description,
                                 payment_method=value("payment_method"), vendor_id=vendor_id, notes=value("notes"))
            else:
                record = LossRecord(None, cents / 100, day, category, description, details=value("notes"))
        except (ValueError, OverflowError) as exc:
            preview["error"] = str(exc)
            record = None
        yield preview, record


def import_rows(kind, resolved, skip_duplicates):
    is_expense = kind == "expenses"
    existing = expense_repository.list_expenses() if is_expense else loss_repository.fetch_losses()
    seen = {(*_identity(record, kind), getattr(record, "vendor_id", None)) for record in existing}
    save = expense_repository.save_expense if is_expense else loss_repository.create_loss
    imported = skipped = 0
    errors, warnings = [], []
    for preview, record in resolved:
        line = preview["line"]
        if record is None:
            errors.append(f"Row {line}: {preview['error']}")
            continue
        try:
            identity = (*_identity(record, kind), preview["vendor_id"])
            if skip_duplicates and identity in seen:
                skipped += 1
                warnings.append(f"Row {line}: Matching {'expense' if is_expense else 'loss'} already exists.")
                continue
            save(record)
            seen.add(identity)
            imported += 1
        except (ValueError, OverflowError, IntegrityError) as exc:
            errors.append(f"Row {line}: {exc}")
    return import_service.ImportResult(not errors, imported, skipped, len(errors), errors, warnings)
