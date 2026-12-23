"""All the numbers in the app. Mirrors frontend/src/mock/mockApi.js. No AI here."""
import math

SENTIMENTS = ["positive", "neutral", "negative"]
MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]


# ---- Small helpers ----

def round1(n):
    """Round half up to 1 decimal, like the frontend (Python's round() differs on halves)."""
    return math.floor(n * 10 + 0.5) / 10


def pct(part, whole):
    return round1(part / whole * 100) if whole else 0


def normalise(text):
    return " ".join(str(text or "").lower().split())


def is_mismatch(row):
    rating, sentiment = row["rating"], row["sentiment"]
    if rating is None:
        return False
    return (rating >= 4 and sentiment == "negative") or (rating <= 2 and sentiment == "positive")


def analysed_rows(rows):
    """Only rows with a comment and a sentiment label."""
    return [r for r in rows if not r["is_empty"] and r["sentiment"]]


def count_sentiment(rows):
    return {s: sum(r["sentiment"] == s for r in rows) for s in SENTIMENTS}


def avg_rating(rows):
    ratings = [r["rating"] for r in rows if r["rating"] is not None]
    return round1(sum(ratings) / len(ratings)) if ratings else None


def group_by(rows, key):
    groups = {}
    for r in rows:
        groups.setdefault(r[key] or "Unknown", []).append(r)
    return groups


def month_label(month):
    if month == "Unknown":
        return month
    year, number = month.split("-")
    return f"{MONTHS[int(number) - 1]} {year}"


# ---- Filters ----

def apply_filters(rows, filters=None):
    f = filters or {}
    search = str(f.get("search") or "").strip().lower()
    only_mismatch = str(f.get("mismatch") or "").lower() in ("true", "1")

    def keep(r):
        for key in ("city", "channel", "sentiment", "theme", "month", "rating"):
            if f.get(key) and str(r[key]) != str(f[key]):
                return False
        if only_mismatch and not r["mismatch"]:
            return False
        fields = ("comment", "id", "city", "channel", "theme")
        return not search or any(search in str(r[k] or "").lower() for k in fields)

    return [r for r in rows if keep(r)]


# ---- Themes page ----

def _dominant(counts, total):
    for s in ("negative", "positive", "neutral"):
        if total and counts[s] / total >= 0.6:
            return s
    return "mixed"


def theme_stats(rows, descriptions=None):
    rows = analysed_rows(rows)
    themes = []
    for name, group in group_by(rows, "theme").items():
        counts = count_sentiment(group)
        themes.append({
            "name": name,
            "description": (descriptions or {}).get(name, ""),
            "count": len(group),
            "pct": pct(len(group), len(rows)),
            **counts,
            "dominant": _dominant(counts, len(group)),
        })
    return sorted(themes, key=lambda t: (t["name"] == "Other", -t["count"]))


# ---- Dashboard page ----

def _breakdown(rows, key):
    items = [
        {"name": name, "total": len(g), "pct": pct(len(g), len(rows)), **count_sentiment(g)}
        for name, g in group_by(rows, key).items()
    ]
    return sorted(items, key=lambda i: (-i["total"], i["name"]))


def dashboard_stats(rows, filters=None):
    analysed = analysed_rows(rows)
    view = apply_filters(analysed, filters)
    n = len(view)
    counts = count_sentiment(view)
    rated = sum(r["rating"] is not None for r in view)

    ratings = [
        {"rating": k, "label": f"{k}★", "count": sum(r["rating"] == k for r in view)}
        for k in range(1, 6)
    ]
    if rated < n:
        ratings.append({"rating": None, "label": "No rating", "count": n - rated})

    return {
        "kpis": {
            "total_rows": len(rows),
            "empty_comments": sum(r["is_empty"] for r in rows),
            "analysed": len(analysed),
            "in_view": n,
            **counts,
            **{f"{s}_pct": pct(counts[s], n) for s in SENTIMENTS},
            "avg_rating": avg_rating(view),
            "rated": rated,
            "mismatches": sum(r["mismatch"] for r in view),
        },
        "sentiment": [{"label": s, "count": counts[s], "pct": pct(counts[s], n)} for s in SENTIMENTS],
        "ratings": ratings,
        "monthly": [
            {"month": m, "label": month_label(m), **count_sentiment(g), "total": len(g)}
            for m, g in sorted(group_by(view, "month").items())
        ],
        "by_city": _breakdown(view, "city"),
        "by_channel": _breakdown(view, "channel"),
    }


# ---- Executive summary page ----

def _pick_samples(rows, theme):
    """Two different negative comments: lowest rating first, then the longest."""
    negative = [r for r in rows if r["theme"] == theme and r["sentiment"] == "negative"]
    negative.sort(key=lambda r: (r["rating"] or 6, -len(r["comment"]), r["id"]))
    seen, samples = set(), []
    for r in negative:
        key = normalise(r["comment"])
        if key not in seen:
            seen.add(key)
            samples.append({k: r[k] for k in ("id", "comment", "rating", "city", "channel", "date")})
    return samples[:2]


def summary_facts(rows):
    analysed = analysed_rows(rows)
    counts = count_sentiment(analysed)
    themes = theme_stats(rows)

    issues = [t for t in themes if t["name"] != "Other" and t["negative"] > 0]
    issues.sort(key=lambda t: (-t["negative"], -t["count"]))
    praised = sorted((t for t in themes if t["positive"] > 0), key=lambda t: -t["positive"])

    return {
        "total_rows": len(rows),
        "empty_comments": sum(r["is_empty"] for r in rows),
        "analysed": len(analysed),
        "sentiment": {s: {"count": counts[s], "pct": pct(counts[s], len(analysed))} for s in SENTIMENTS},
        "avg_rating": avg_rating(analysed),
        "mismatches": sum(r["mismatch"] for r in analysed),
        "top_issues": [
            {
                "rank": i,
                "theme": t["name"],
                "negative": t["negative"],
                "total": t["count"],
                "pct": t["pct"],
                "samples": _pick_samples(analysed, t["name"]),
            }
            for i, t in enumerate(issues[:3], start=1)
        ],
        "praised_themes": [t["name"] for t in praised[:2]],
    }
