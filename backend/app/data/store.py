import sqlite3
from pathlib import Path


DB_PATH = (
    Path(__file__).resolve().parents[3]
    / "data"
    / "voc.db"
)


def get_comments():
    conn = sqlite3.connect(
        DB_PATH.as_uri() + "?mode=ro",
        uri=True
    )

    conn.row_factory = sqlite3.Row

    try:
        rows = conn.execute("""
            SELECT
                feedback_id,
                date,
                city,
                channel,
                rating,
                comment,
                sentiment,
                theme
            FROM rows
            WHERE sentiment IS NOT NULL
              AND theme IS NOT NULL
              AND TRIM(comment) != ''
            ORDER BY date DESC, feedback_id ASC
        """).fetchall()

        return [dict(row) for row in rows]

    finally:
        conn.close()