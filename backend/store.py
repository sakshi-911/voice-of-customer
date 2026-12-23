"""SQLite storage: the current dataset, plus caches so the AI is not called twice for the same input."""
import hashlib
import json
import sqlite3
from contextlib import contextmanager
from pathlib import Path

from stats import normalise

DB_PATH = Path(__file__).with_name("voc.db")

SCHEMA = """
CREATE TABLE IF NOT EXISTS dataset (id INTEGER PRIMARY KEY CHECK (id = 1), data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS labels (comment TEXT PRIMARY KEY, sentiment TEXT NOT NULL, theme TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS themes (key TEXT PRIMARY KEY, data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS summaries (key TEXT PRIMARY KEY, data TEXT NOT NULL);
"""


@contextmanager
def _db():
    """A new connection per call, so it is safe to use from FastAPI's worker threads."""
    conn = sqlite3.connect(DB_PATH)
    try:
        conn.executescript(SCHEMA)
        with conn:  # commit on success, roll back on error
            yield conn
    finally:
        conn.close()


def _hash(value):
    text = json.dumps(value, sort_keys=True, ensure_ascii=False)
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def _get(table, key):
    with _db() as conn:
        found = conn.execute(f"SELECT data FROM {table} WHERE key = ?", (key,)).fetchone()
    return json.loads(found[0]) if found else None


def _save(table, key, value):
    with _db() as conn:
        conn.execute(f"INSERT OR REPLACE INTO {table} VALUES (?, ?)", (key, json.dumps(value, ensure_ascii=False)))


# ---- Current dataset (one at a time; a new upload replaces it) ----

def save_dataset(rows, info, file, analysed_at=None):
    data = {"rows": rows, "info": info, "file": file, "analysed_at": analysed_at}
    with _db() as conn:
        conn.execute("INSERT OR REPLACE INTO dataset VALUES (1, ?)", (json.dumps(data, ensure_ascii=False),))


def load_dataset():
    """Return {rows, info, file, analysed_at}, or None if nothing was uploaded yet."""
    with _db() as conn:
        found = conn.execute("SELECT data FROM dataset WHERE id = 1").fetchone()
    return json.loads(found[0]) if found else None


# ---- Label cache: normalised comment -> sentiment and theme ----

def get_labels(comments, themes=None):
    """Return {normalised comment: {sentiment, theme}} for cached comments only.

    Pass the current theme names to skip old labels whose theme is not in the list.
    """
    labels = {}
    with _db() as conn:
        for key in {normalise(c) for c in comments}:
            found = conn.execute("SELECT sentiment, theme FROM labels WHERE comment = ?", (key,)).fetchone()
            if found and (themes is None or found[1] in themes):
                labels[key] = {"sentiment": found[0], "theme": found[1]}
    return labels


def save_labels(labels):
    """labels: {comment: {sentiment, theme}}"""
    with _db() as conn:
        conn.executemany(
            "INSERT OR REPLACE INTO labels VALUES (?, ?, ?)",
            [(normalise(c), v["sentiment"], v["theme"]) for c, v in labels.items()],
        )


# ---- Theme cache: set of comments -> discovered themes ----

def _comments_key(comments):
    return _hash(sorted({normalise(c) for c in comments}))


def get_themes(comments):
    return _get("themes", _comments_key(comments))


def save_themes(comments, themes):
    _save("themes", _comments_key(comments), themes)


# ---- Summary cache: facts -> finished summary ----

def get_summary(facts):
    """Return the saved summary for exactly these facts, or None."""
    return _get("summaries", _hash(facts))


def save_summary(facts, summary):
    _save("summaries", _hash(facts), summary)
