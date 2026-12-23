"""Data layer: read the CSV, and keep everything in one SQLite file (data/voc.db).

Tables
  rows       the current dataset: one row per CSV line, plus its AI labels (sentiment, theme)
  llm_cache  every AI answer, keyed by a fingerprint of its input, so nothing is analysed twice
  meta       small JSON values: upload info, the theme list, the last analysis job
"""
from __future__ import annotations

import hashlib
import io
import json
import re
import sqlite3
import threading
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path

import pandas as pd

DB_PATH = Path(__file__).resolve().parent.parent / "data" / "voc.db"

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

# Fields every row carries. This is what later screens read (see load_rows).
ROW_FIELDS = ("id", "date", "month", "city", "channel", "rating", "comment", "is_empty", "sentiment", "theme")

_write_lock = threading.Lock()


# ---------------------------------------------------------------- helpers
def normalise(text: str) -> str:
    """Lower-case and collapse spaces, so 'Late  order ' and 'late order' share one cache entry."""
    return re.sub(r"\s+", " ", str(text or "")).strip().lower()


def fingerprint(*parts: str) -> str:
    """Stable SHA-256 key built from several strings (used as cache keys)."""
    return hashlib.sha256("\x1f".join(parts).encode("utf-8")).hexdigest()


def _month(date: str) -> str:
    m = re.match(r"^(\d{4})-(\d{1,2})", date)
    if m:
        return f"{m.group(1)}-{int(m.group(2)):02d}"
    parsed = pd.to_datetime(date, errors="coerce", dayfirst=True)
    return "Unknown" if pd.isna(parsed) else parsed.strftime("%Y-%m")


def _rating(raw: str):
    try:
        num = float(raw)
    except ValueError:
        return None
    return int(num) if num.is_integer() and 1 <= num <= 5 else None


# ---------------------------------------------------------------- CSV
def load_csv(content: bytes) -> tuple[list[dict], dict]:
    """Turn uploaded CSV bytes into clean rows plus counts. Raises ValueError with a readable message."""
    try:
        text = content.decode("utf-8-sig")
    except UnicodeDecodeError:
        text = content.decode("latin-1")

    try:
        df = pd.read_csv(io.StringIO(text), dtype=str, keep_default_na=False, skip_blank_lines=True)
    except Exception as exc:  # pandas raises several parser error types
        raise ValueError(f"Could not read the CSV: {exc}") from exc

    df.columns = [str(c).strip().lower() for c in df.columns]
    columns = {}
    for key, names in COLUMN_SYNONYMS.items():
        found = next((n for n in names if n in df.columns), None)
        if found:
            columns[key] = found

    missing = [k for k in REQUIRED if k not in columns]
    if missing:
        raise ValueError(
            f"Missing column(s): {', '.join(missing)}. Expected: feedback_id, date, city, channel, rating, comment."
        )
    if df.empty:
        raise ValueError("The file has a header row but no data rows.")

    rows, bad_ratings = [], 0
    for position, record in enumerate(df.to_dict("records")):
        def get(key: str) -> str:
            return str(record.get(columns.get(key, ""), "") or "").strip()

        comment = re.sub(r"\s+", " ", get("comment"))
        rating = _rating(get("rating"))
        if rating is None:
            bad_ratings += 1
        date = get("date")
        rows.append({
            "position": position,
            "id": get("id") or f"ROW{position + 1:03d}",
            "date": date,
            "month": _month(date),
            "city": get("city") or "Unknown",
            "channel": get("channel") or "Unknown",
            "rating": rating,
            "comment": comment,
            "is_empty": comment.lower() in EMPTY_VALUES,
        })

    empty = sum(1 for r in rows if r["is_empty"])
    warnings = []
    if bad_ratings:
        warnings.append(f'{bad_ratings} rating(s) were missing or not between 1 and 5 (shown as "No rating").')

    info = {
        "total_rows": len(rows),
        "empty_comments": empty,
        "valid_comments": len(rows) - empty,
        "analysable_comments": len(rows) - empty,  # same number; name the frontend already uses
        "columns": columns,
        "warnings": warnings,
    }
    return rows, info


# ---------------------------------------------------------------- SQLite
@contextmanager
def _db():
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(DB_PATH, timeout=10)
    conn.row_factory = sqlite3.Row
    try:
        yield conn
        conn.commit()
    finally:
        conn.close()


def init_db() -> None:
    """Create the three tables if they do not exist yet."""
    with _write_lock, _db() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS rows (
                position  INTEGER PRIMARY KEY,   -- order in the CSV
                id        TEXT,
                date      TEXT,
                month     TEXT,                  -- YYYY-MM, for monthly trends
                city      TEXT,
                channel   TEXT,
                rating    INTEGER,               -- 1-5, or NULL if invalid
                comment   TEXT,
                is_empty  INTEGER NOT NULL,      -- 1 = empty comment, never sent to the AI
                sentiment TEXT,                  -- positive | negative | mixed (NULL until analysed)
                theme     TEXT                   -- one theme name (NULL until analysed)
            );
            CREATE TABLE IF NOT EXISTS llm_cache (
                key        TEXT PRIMARY KEY,
                value      TEXT NOT NULL,
                created_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS meta (
                name  TEXT PRIMARY KEY,
                value TEXT NOT NULL
            );
            """
        )


def save_dataset(rows: list[dict], file_info: dict, info: dict) -> None:
    """Replace the current dataset with a new upload. The AI cache is kept on purpose."""
    with _write_lock, _db() as conn:
        conn.execute("DELETE FROM rows")
        conn.executemany(
            "INSERT INTO rows (position, id, date, month, city, channel, rating, comment, is_empty) "
            "VALUES (:position, :id, :date, :month, :city, :channel, :rating, :comment, :is_empty)",
            rows,
        )
        conn.execute("DELETE FROM meta WHERE name IN ('job', 'themes')")
        _meta_write(conn, "upload", {"file": file_info, "info": info})


def load_rows() -> list[dict]:
    """All rows of the current dataset, in CSV order, with their labels."""
    with _db() as conn:
        result = []
        for r in conn.execute("SELECT * FROM rows ORDER BY position"):
            row = dict(r)
            row["is_empty"] = bool(row["is_empty"])
            result.append(row)
        return result


def save_labels(labels: dict) -> None:
    """labels = {position: {"sentiment": ..., "theme": ...}} for every analysed row."""
    with _write_lock, _db() as conn:
        conn.executemany(
            "UPDATE rows SET sentiment = ?, theme = ? WHERE position = ?",
            [(v["sentiment"], v["theme"], pos) for pos, v in labels.items()],
        )


def cache_get(key: str):
    return cache_get_many([key]).get(key)


def cache_get_many(keys: list[str]) -> dict:
    """Look up many cache keys at once. Returns {key: stored value} for the ones found."""
    found = {}
    with _db() as conn:
        for i in range(0, len(keys), 500):
            chunk = keys[i:i + 500]
            marks = ",".join("?" * len(chunk))
            for r in conn.execute(f"SELECT key, value FROM llm_cache WHERE key IN ({marks})", chunk):
                found[r["key"]] = json.loads(r["value"])
    return found


def cache_set_many(items: dict) -> None:
    """Store AI answers: {key: value}. Existing keys are overwritten."""
    if not items:
        return
    stamp = datetime.now(timezone.utc).isoformat()
    with _write_lock, _db() as conn:
        conn.executemany(
            "INSERT OR REPLACE INTO llm_cache (key, value, created_at) VALUES (?, ?, ?)",
            [(k, json.dumps(v, ensure_ascii=False), stamp) for k, v in items.items()],
        )


def _meta_write(conn, name: str, value) -> None:
    conn.execute(
        "INSERT OR REPLACE INTO meta (name, value) VALUES (?, ?)", (name, json.dumps(value, ensure_ascii=False))
    )


def meta_get(name: str):
    with _db() as conn:
        r = conn.execute("SELECT value FROM meta WHERE name = ?", (name,)).fetchone()
        return json.loads(r["value"]) if r else None


def meta_set(name: str, value) -> None:
    with _write_lock, _db() as conn:
        _meta_write(conn, name, value)
