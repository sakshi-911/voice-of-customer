"""Screen 2 - Insights Dashboard. Every number is computed here with pandas, never by the LLM.

Input  = Screen 1's output in SQLite (data.load_rows(): rows with sentiment + theme).
Output = the exact JSON the dashboard page draws.
"""
from __future__ import annotations

import pandas as pd

import data

SENTIMENTS = ["positive", "mixed", "negative"]
FILTERS = ("city", "channel", "sentiment", "theme", "rating", "month")
MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]


# ---------------------------------------------------------------- shared helpers
def analysed_frame(required: bool = True) -> pd.DataFrame:
    """The labelled, non-empty comments from Screen 1 as a DataFrame (one row per comment)."""
    rows = [r for r in data.load_rows() if not r["is_empty"]]
    if not rows or not all(r["sentiment"] for r in rows):
        if required:
            raise LookupError("Run the analysis on Screen 1 first.")
        return pd.DataFrame(columns=list(data.ROW_FIELDS) + ["mismatch"])
    df = pd.DataFrame(rows)
    df["rating"] = pd.to_numeric(df["rating"], errors="coerce")  # None -> NaN
    # Rating says one thing, the words say another: 4-5 stars but negative, or 1-2 stars but positive.
    df["mismatch"] = ((df["rating"] >= 4) & (df["sentiment"] == "negative")) | (
        (df["rating"] <= 2) & (df["sentiment"] == "positive")
    )
    return df


def apply_filters(df: pd.DataFrame, filters: dict) -> pd.DataFrame:
    """Keep rows matching every filter that is set. One function, so every chart sees the same rows."""
    for key in FILTERS:
        value = filters.get(key)
        if value in (None, ""):
            continue
        df = df[df["rating"] == float(value)] if key == "rating" else df[df[key] == value]
    return df


def pct(part, whole) -> float:
    return round(float(part) / whole * 100, 1) if whole else 0.0


def month_label(month: str) -> str:
    try:
        year, m = month.split("-")
        return f"{MONTHS[int(m) - 1]} {year}"
    except (ValueError, IndexError):
        return month


def sentiment_counts(df: pd.DataFrame) -> dict:
    counts = df["sentiment"].value_counts()
    return {s: int(counts.get(s, 0)) for s in SENTIMENTS}


def by_sentiment(df: pd.DataFrame, key: str) -> pd.DataFrame:
    """Rows = values of `key`, columns = positive / mixed / negative / total."""
    table = pd.crosstab(df[key], df["sentiment"]).reindex(columns=SENTIMENTS, fill_value=0)
    table["total"] = table.sum(axis=1)
    return table


# ---------------------------------------------------------------- GET /api/filters
def filter_options() -> dict:
    df = analysed_frame(required=False)
    uniq = lambda col: sorted(v for v in df[col].dropna().unique() if v)  # noqa: E731
    theme_counts = df["theme"].value_counts()
    themes = sorted(theme_counts.index, key=lambda t: (t == "Other", -theme_counts[t]))  # biggest first, Other last
    return {
        "cities": uniq("city"),
        "channels": uniq("channel"),
        "themes": list(themes),
        "sentiments": SENTIMENTS,
        "ratings": [1, 2, 3, 4, 5],
        "months": [{"value": m, "label": month_label(m)} for m in uniq("month")],
    }


# ---------------------------------------------------------------- GET /api/dashboard
def build_dashboard(filters: dict) -> dict:
    everything = analysed_frame()
    view = apply_filters(everything, filters)
    n = len(view)
    info = (data.meta_get("upload") or {}).get("info") or {}
    s = sentiment_counts(view)
    rated = view["rating"].dropna()

    return {
        "kpis": {
            "total_rows": info.get("total_rows", 0),          # whole dataset, ignores filters
            "empty_comments": info.get("empty_comments", 0),
            "analysed": len(everything),
            "in_view": n,                                      # within filters
            **s,
            **{f"{k}_pct": pct(v, n) for k, v in s.items()},
            "avg_rating": round(float(rated.mean()), 1) if len(rated) else None,
            "rated": int(len(rated)),
            "mismatches": int(view["mismatch"].sum()),
        },
        "sentiment": [{"label": k, "count": s[k], "pct": pct(s[k], n)} for k in SENTIMENTS],
        "ratings": rating_distribution(view),
        "monthly": monthly_trend(view),
        "by_city": breakdown(view, "city"),
        "by_channel": breakdown(view, "channel"),
    }


def rating_distribution(view: pd.DataFrame) -> list:
    """Comments per star, and how many of them are mismatches (the words disagree with the stars)."""
    rated = view.dropna(subset=["rating"])
    counts = rated["rating"].astype(int).value_counts()
    mismatches = rated.loc[rated["mismatch"], "rating"].astype(int).value_counts()
    out = [
        {"rating": k, "label": f"{k}★", "count": int(counts.get(k, 0)), "mismatches": int(mismatches.get(k, 0))}
        for k in range(1, 6)
    ]
    missing = int(view["rating"].isna().sum())
    if missing:
        out.append({"rating": None, "label": "No rating", "count": missing, "mismatches": 0})
    return out


def monthly_trend(view: pd.DataFrame) -> list:
    if view.empty:
        return []
    table = by_sentiment(view, "month").sort_index()  # YYYY-MM sorts chronologically
    return [
        {"month": m, "label": month_label(m), **{k: int(row[k]) for k in SENTIMENTS}, "total": int(row["total"])}
        for m, row in table.iterrows()
    ]


def breakdown(view: pd.DataFrame, key: str) -> list:
    if view.empty:
        return []
    table = by_sentiment(view, key).reset_index().sort_values(["total", key], ascending=[False, True])
    return [
        {"name": row[key], "total": int(row["total"]), "pct": pct(row["total"], len(view)),
         **{k: int(row[k]) for k in SENTIMENTS}}
        for _, row in table.iterrows()
    ]
