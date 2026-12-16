"""Find possible duplicates and remember reviewed pairs."""
from collections import defaultdict
import hashlib
from itertools import combinations
import json

from ..data.database import create_connection


QUERIES = {
    "order": """
        SELECT *, order_date AS date, total_amount AS amount, order_number AS label,
               customer_name AS description, status AS detail
        FROM orders WHERE deleted_at IS NULL ORDER BY id
    """,
    "expense": """
        SELECT e.*, expense_date AS date, amount, category AS label,
               COALESCE(v.name, '') AS detail
        FROM expenses e LEFT JOIN vendors v ON v.id = e.vendor_id ORDER BY e.id
    """,
    "loss": """
        SELECT *, loss_date AS date, amount, category AS label, details AS detail
        FROM losses ORDER BY id
    """,
}


def _normalize(value):
    return " ".join((value or "").casefold().split())


def candidates(kind):
    with create_connection() as connection:
        approved = {row[0] for row in connection.execute("SELECT fingerprint FROM duplicate_reviews")}
        rows = [dict(row) for row in connection.execute(QUERIES[kind])]

    groups = defaultdict(list)
    for row in rows:
        amount = round(row["amount"] or 0, 2)
        if kind == "order":
            number = "".join(char for char in _normalize(row["label"]) if char.isalnum())
            if number:
                groups[("Similar order number", number)].append(row)
            customer = _normalize(row["description"])
            if customer:
                groups[("Same customer, date and total", customer, row["date"], amount)].append(row)
        else:
            groups[("Same date and amount", row["date"], amount)].append(row)

    emitted = set()
    for (reason, *_), members in groups.items():
        for first, second in combinations(members, 2):
            pair = first["id"], second["id"]
            if pair in emitted:
                continue
            emitted.add(pair)
            encoded = json.dumps([kind, first, second], sort_keys=True).encode()
            fingerprint = hashlib.sha256(encoded).hexdigest()
            if fingerprint not in approved:
                yield {
                    "fingerprint": fingerprint,
                    "reason": reason,
                    "records": [
                        {field: row[field] for field in ("id", "date", "amount", "label", "description", "detail")}
                        for row in (first, second)
                    ],
                }


def approve(fingerprint):
    with create_connection() as connection:
        connection.execute("INSERT OR IGNORE INTO duplicate_reviews (fingerprint) VALUES (?)", (fingerprint,))
