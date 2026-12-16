"""Shared print layout for reports rendered by Qt's rich-text engine."""
from datetime import date, datetime
from html import escape


STYLES = """
    body { font-family: 'Segoe UI', sans-serif; font-size: 10pt; color: #203237; }
    h1 { font-size: 25pt; font-weight: 700; color: #153b40; margin: 2px 0 8px; }
    h2 { font-size: 14pt; font-weight: 700; color: #153b40; margin: 18px 0 7px; }
    p { margin: 6px 0 9px; }
    .business { color: #245f63; font-size: 11pt; font-weight: 700; margin-bottom: 2px; }
    .period { color: #486065; font-size: 10pt; margin-bottom: 13px; }
    table { border-collapse: collapse; font-size: 9pt; }
    th { background-color: #24565c; color: #ffffff; font-weight: 700; text-align: left; }
    td { border-bottom: 1px solid #d6e0e0; vertical-align: top; }
    .text-right, .currency { text-align: right; white-space: nowrap; }
    .metric { background-color: #e9f3f1; border: 1px solid #d2e4e1; vertical-align: middle; }
    .metric-label { color: #39595d; font-weight: 600; font-size: 9pt; }
    .metric-value { color: #153b40; font-weight: 700; font-size: 15pt; white-space: nowrap; }
    .positive, .paid { color: #17604a; }
    .negative, .low-stock { color: #9c3432; }
    .unpaid, .alert { color: #794810; }
    .low-stock, .alert { font-weight: 700; }
    .total { background-color: #e9f3f1; font-weight: 700; }
    .grand-total { background-color: #d6ebe7; font-size: 12pt; font-weight: 700; }
    .empty, .note, .footer { color: #486065; font-size: 9pt; }
    .footer { margin-top: 18px; }
"""

TABLE = '<table width="100%" cellspacing="0" cellpadding="7">'


def period(start: date, end: date) -> str:
    return f"{start:%b %d, %Y} to {end:%b %d, %Y}"


def header(title: str, business: str, context: str) -> str:
    return (
        f'<p class="business">{escape(business.strip() or "HustleNest")}</p>'
        f'<h1>{escape(title)}</h1><p class="period">{escape(context)}</p>'
    )


def metrics(entries, columns: int = 3) -> str:
    cells = [
        f'<td class="metric" width="{100 // columns}%"><span class="metric-label">{escape(label)}</span>'
        f'<br><span class="metric-value {tone}">{escape(value)}</span></td>'
        for label, value, tone in entries
    ]
    rows = "".join(f"<tr>{''.join(cells[i:i + columns])}</tr>" for i in range(0, len(cells), columns))
    return f'<table width="100%" cellspacing="0" cellpadding="10">{rows}</table>'


def footer(note: str = "") -> str:
    note_html = f'<p class="note">{escape(note)}</p>' if note else ""
    return f'{note_html}<p class="footer">Generated {datetime.now():%b %d, %Y at %I:%M %p}</p>'
