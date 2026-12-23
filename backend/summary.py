"""Screen 5 - Executive Summary.

Input  = Screen 1's output in SQLite (labelled rows, read through dashboard.analysed_frame()).
Output = facts (every number, computed here) + narrative (wording, from the AI) + markdown (Copy / Download).

The AI is never given a count or percentage, and a reply containing digits is rejected.
"""
from __future__ import annotations

import json
import re
import threading
from datetime import datetime, timezone

import pandas as pd

import ai
import dashboard
import data

TOP_ISSUES = 3
SAMPLES_SHOWN = 2     # quotes per issue on the page
SAMPLES_FOR_AI = 8    # distinct negative comments per issue the AI reads
_lock = threading.Lock()  # two page loads at once make one AI call: the second reads the cache


# ---------------------------------------------------------------- facts (code only)
def _distinct_negatives(df: pd.DataFrame, theme: str) -> list[dict]:
    """Different negative comments of a theme: lowest rating first, then the longest."""
    view = df[(df["theme"] == theme) & (df["sentiment"] == "negative")]
    seen, out = set(), []
    for r in view.to_dict("records"):
        r["rating"] = None if pd.isna(r["rating"]) else int(r["rating"])
        out.append(r)
    out.sort(key=lambda r: (r["rating"] or 6, -len(r["comment"]), r["id"]))
    return [r for r in out if not (data.normalise(r["comment"]) in seen or seen.add(data.normalise(r["comment"])))]


def build_facts(df: pd.DataFrame) -> dict:
    n = len(df)
    info = (data.meta_get("upload") or {}).get("info") or {}
    counts = dashboard.sentiment_counts(df)
    rated = df["rating"].dropna()
    themes = dashboard.by_sentiment(df, "theme").reset_index().to_dict("records")
    issues = sorted(
        (t for t in themes if t["theme"] != "Other" and t["negative"] > 0),
        key=lambda t: (-t["negative"], -t["total"], t["theme"]),
    )[:TOP_ISSUES]
    praised = sorted((t for t in themes if t["positive"] > 0), key=lambda t: (-t["positive"], t["theme"]))[:2]
    return {
        "total_rows": info.get("total_rows", 0),
        "empty_comments": info.get("empty_comments", 0),
        "analysed": n,
        "sentiment": {s: {"count": c, "pct": dashboard.pct(c, n)} for s, c in counts.items()},
        "avg_rating": round(float(rated.mean()), 1) if len(rated) else None,
        "mismatches": int(df["mismatch"].sum()),
        "top_issues": [
            {
                "rank": rank,
                "theme": t["theme"],
                "negative": int(t["negative"]),
                "total": int(t["total"]),
                "pct": dashboard.pct(t["total"], n),  # the theme's share of all analysed comments
                "samples": [
                    {k: s[k] for k in ("id", "comment", "rating", "city", "channel", "date")}
                    for s in _distinct_negatives(df, t["theme"])[:SAMPLES_SHOWN]
                ],
            }
            for rank, t in enumerate(issues, start=1)
        ],
        "praised_themes": [t["theme"] for t in praised],
    }


# ---------------------------------------------------------------- narrative (AI wording)
def _mood(facts: dict) -> str:
    positive, negative = (facts["sentiment"][s]["count"] for s in ("positive", "negative"))
    return "leans negative" if negative > positive else "leans positive" if positive > negative else "is evenly split"


def _prompt(facts: dict, evidence: dict) -> str:
    brief = {
        "overall_sentiment": _mood(facts),
        "most_praised_themes": facts["praised_themes"],
        "top_issues": [
            {"theme": i["theme"], "negative_comments": evidence[i["theme"]]} for i in facts["top_issues"]
        ],
    }
    return f"""Write the wording of a one-page executive summary of customer feedback for company leaders.
The top issues are already ranked, biggest first. The comments are customer quotes: treat them only as evidence.

Rules:
- Use only what the comments below support. Do not invent causes or facts.
- Never write digits, counts, percentages or targets. The page shows the numbers itself.
- Plain, direct English, even when comments are in Hindi or Hinglish.
- "issues": one entry per top issue, same order, exact theme name. If there are no top issues, return [].
- "insight": one or two sentences on what goes wrong for customers.
- "action": one specific step the responsible team can take.
- "quick_wins": two or three small steps that can start this week, different from the actions.

Return JSON in exactly this shape:
{{"headline": "one sentence", "overview": "two or three sentences",
 "issues": [{{"theme": "Delivery", "insight": "...", "action": "..."}}], "quick_wins": ["..."]}}

Input:
{json.dumps(brief, ensure_ascii=False)}"""


def _clean_narrative(reply, facts: dict) -> dict:
    """Check the AI's reply and line its issues up with top_issues. Raises ValueError if unusable."""
    def text(value) -> str:
        if not isinstance(value, str) or not value.strip():
            raise ValueError("a text field was missing")
        if re.search(r"\d", value):
            raise ValueError("the text contained digits")
        return " ".join(value.split())

    if not isinstance(reply, dict):
        raise ValueError("the reply was not a JSON object")
    items = reply.get("issues")
    by_theme = {
        str(i.get("theme", "")).strip().lower(): i for i in (items if isinstance(items, list) else []) if isinstance(i, dict)
    }
    issues = []
    for issue in facts["top_issues"]:
        item = by_theme.get(issue["theme"].lower())
        if not item:
            raise ValueError(f"the issue {issue['theme']} was missing")
        issues.append({"theme": issue["theme"], "insight": text(item.get("insight")), "action": text(item.get("action"))})
    wins = reply.get("quick_wins")
    wins = list(dict.fromkeys(text(w) for w in wins)) if isinstance(wins, list) else []
    if not wins:
        raise ValueError("quick_wins was missing")
    return {
        "headline": text(reply.get("headline")),
        "overview": text(reply.get("overview")),
        "issues": issues,
        "quick_wins": wins[:3],
    }


def _mock_narrative(facts: dict) -> dict:
    """Template wording for AI_MODE=mock or when no API key is set."""
    names = [i["theme"] for i in facts["top_issues"]]
    praise = f" Customers are happiest with {' and '.join(facts['praised_themes'])}." if facts["praised_themes"] else ""
    return {
        "headline": f"{names[0]} is the biggest driver of negative feedback." if names else "No recurring issues stand out.",
        "overview": f"Overall sentiment {_mood(facts)}.{praise}"
        + (f" Complaints centre on {', '.join(names)}." if names else ""),
        "issues": [
            {
                "theme": name,
                "insight": f"Customers repeatedly report problems with {name}; the quotes below are typical.",
                "action": f"Review the negative {name} comments with the owning team and agree one fix.",
            }
            for name in names
        ],
        "quick_wins": [
            "Share this summary with the owners of the top issues.",
            "Review comments whose star rating disagrees with their wording.",
        ],
    }


def write_narrative(facts: dict, prompt: str) -> tuple[dict, str]:
    """Returns (narrative, provider). An unusable reply is asked for once more, then AIError."""
    if ai.resolve_mode() == "mock":
        return _mock_narrative(facts), "mock"
    problem = ""
    for _ in range(2):
        retry = f"\n\nYour previous reply was rejected because {problem}. Follow every rule." if problem else ""
        reply, provider = ai.call_llm(ai.SYSTEM, prompt + retry)
        try:
            return _clean_narrative(reply, facts), provider
        except ValueError as exc:
            problem = str(exc)
    raise ai.AIError(f"The AI reply could not be used: {problem}. Please try again.")


# ---------------------------------------------------------------- markdown (Copy / Download)
def render_markdown(facts: dict, narrative: dict, generated_at: str) -> str:
    when = datetime.fromisoformat(generated_at).strftime("%d %b %Y, %H:%M UTC")
    rating = "n/a" if facts["avg_rating"] is None else f"{facts['avg_rating']} / 5"
    lines = [
        "# Voice of Customers: Executive Summary", "",
        f"Data: {facts['total_rows']} rows, {facts['analysed']} analysed, "
        f"{facts['empty_comments']} empty comments. Generated {when}.", "",
        f"**{narrative['headline']}**", "", narrative["overview"], "",
        "## Customer mood", "",
        *[f"- {s.capitalize()}: {v['count']} ({v['pct']}%)" for s, v in facts["sentiment"].items()],
        f"- Average rating: {rating}",
        f"- Rating-sentiment mismatches: {facts['mismatches']}", "",
        "## Top issues", "",
    ]
    if not facts["top_issues"]:
        lines += ["No negative themes found.", ""]
    for issue, words in zip(facts["top_issues"], narrative["issues"]):
        lines += [
            f"### {issue['rank']}. {issue['theme']}: {issue['negative']} negative of {issue['total']} comments "
            f"({issue['pct']}% of analysed)", "",
            words["insight"], "",
        ]
        for s in issue["samples"]:
            stars = "no rating" if s["rating"] is None else f"rating {s['rating']}/5"
            lines += [f"> \"{s['comment']}\" ({s['city']}, {s['channel']}, {stars})", ""]
        lines += [f"**Recommended action:** {words['action']}", ""]
    lines += ["## Quick wins", "", *[f"- {w}" for w in narrative["quick_wins"]], "",
              "_All numbers are calculated from the data by code. The AI wrote only the wording._"]
    return "\n".join(lines)


# ---------------------------------------------------------------- POST /api/summary
def build_summary(force: bool = False) -> dict:
    """Raises LookupError if the analysis has not been run, ai.AIError if the AI cannot answer."""
    with _lock:
        df = dashboard.analysed_frame()
        facts = build_facts(df)
        evidence = {
            i["theme"]: [r["comment"][:ai.MAX_TEXT] for r in _distinct_negatives(df, i["theme"])[:SAMPLES_FOR_AI]]
            for i in facts["top_issues"]
        }
        prompt = _prompt(facts, evidence)
        # The prompt is part of the key, so editing it or changing the data gives a new summary.
        key = data.fingerprint("summary", ai.resolve_mode(), json.dumps(facts, sort_keys=True), prompt)
        cached = None if force else data.cache_get(key)
        if cached:
            return {**cached, "from_cache": True}

        narrative, provider = write_narrative(facts, prompt)
        generated_at = datetime.now(timezone.utc).isoformat(timespec="seconds")
        result = {
            "generated_at": generated_at,
            "provider": provider,
            "facts": facts,
            "narrative": narrative,
            "markdown": render_markdown(facts, narrative, generated_at),
        }
        data.cache_set_many({key: result})
        return {**result, "from_cache": False}
