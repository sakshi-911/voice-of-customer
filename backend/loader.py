"""Reads a feedback CSV and returns clean rows. Mirrors frontend/src/lib/csv.js."""
import csv
import io
import re

COLUMN_SYNONYMS = {
    "id": ["feedback_id", "id", "review_id", "comment_id"],
    "date": ["date", "created_at", "timestamp", "feedback_date"],
    "city": ["city", "location", "town"],
    "channel": ["channel", "source", "platform"],
    "rating": ["rating", "stars", "score"],
    "comment": ["comment", "comments", "feedback", "review", "text", "feedback_text"],
}
REQUIRED = ["date", "city", "channel", "rating", "comment"]
EMPTY_VALUES = {"", "na", "n/a", "null", "none", "nan", "-"}


def _month(date):
    m = re.match(r"(\d{4})-(\d{1,2})", date)
    return f"{m[1]}-{int(m[2]):02d}" if m else "Unknown"


def _rating(text):
    try:
        value = float(text)
    except ValueError:
        return None
    return int(value) if value in (1, 2, 3, 4, 5) else None


def load_csv(text):
    """Return (rows, info). Raises ValueError with a readable message if the file is bad."""
    reader = csv.DictReader(io.StringIO(text.lstrip("\ufeff"), newline=""))
    reader.fieldnames = [h.strip().lower() for h in reader.fieldnames or []]

    columns = {}
    for key, names in COLUMN_SYNONYMS.items():
        found = next((n for n in names if n in reader.fieldnames), None)
        if found:
            columns[key] = found

    missing = [k for k in REQUIRED if k not in columns]
    if missing:
        raise ValueError(
            f"Missing columns: {', '.join(missing)}. "
            "Expected: feedback_id, date, city, channel, rating, comment."
        )

    rows = []
    for raw in reader:
        def get(key):
            return (raw.get(columns.get(key)) or "").strip()

        if not any(get(key) for key in columns):
            continue  # skip blank lines
        comment = " ".join(get("comment").split())
        rows.append({
            "id": get("id") or f"ROW{len(rows) + 1:03d}",
            "date": get("date"),
            "month": _month(get("date")),
            "city": get("city") or "Unknown",
            "channel": get("channel") or "Unknown",
            "rating": _rating(get("rating")),
            "comment": comment,
            "is_empty": comment.lower() in EMPTY_VALUES,
            "sentiment": None,
            "theme": None,
            "mismatch": False,
        })
    if not rows:
        raise ValueError("The file has a header row but no data rows.")

    empty = sum(r["is_empty"] for r in rows)
    bad_ratings = sum(r["rating"] is None for r in rows)
    warnings = []
    if bad_ratings:
        warnings.append(f'{bad_ratings} rating(s) missing or not between 1 and 5 (shown as "No rating").')

    info = {
        "total_rows": len(rows),
        "empty_comments": empty,
        "analysable_comments": len(rows) - empty,
        "columns": columns,
        "warnings": warnings,
    }
    return rows, info