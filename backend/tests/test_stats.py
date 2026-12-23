import pytest

from stats import apply_filters, dashboard_stats, is_mismatch, pct, round1, summary_facts, theme_stats


def row(id, rating, sentiment, theme, comment="some comment", city="Pune"):
    r = {
        "id": id, "date": "2026-09-01", "month": "2026-09", "city": city, "channel": "Email",
        "rating": rating, "comment": comment, "is_empty": comment == "",
        "sentiment": sentiment, "theme": theme, "mismatch": False,
    }
    r["mismatch"] = is_mismatch(r)
    return r


@pytest.fixture
def rows():
    return [
        row("F1", 1, "negative", "Delivery", "Very late"),
        row("F2", 1, "negative", "Delivery", "very LATE"),  # same text as F1
        row("F3", 5, "negative", "Delivery", "Cold food", city="Delhi"),  # mismatch
        row("F4", 5, "positive", "Food Quality", "Tasty"),
        row("F5", None, "negative", "Other", "Hmm"),
        row("F6", 4, None, None, ""),  # empty comment
    ]


def test_rounding():
    assert round1(0.25) == 0.3
    assert pct(1, 3) == 33.3
    assert pct(0, 0) == 0


@pytest.mark.parametrize("rating, sentiment, expected", [
    (4, "negative", True), (2, "positive", True), (3, "negative", False),
    (5, "positive", False), (None, "negative", False),
])
def test_mismatch(rating, sentiment, expected):
    assert is_mismatch({"rating": rating, "sentiment": sentiment}) is expected


@pytest.mark.parametrize("filters, ids", [
    ({"city": "Delhi"}, ["F3"]),
    ({"rating": "1"}, ["F1", "F2"]),
    ({"theme": "Food Quality"}, ["F4"]),
    ({"mismatch": "1"}, ["F3"]),
    ({"search": "TASTY"}, ["F4"]),
    ({"theme": "Delivery", "rating": 5}, ["F3"]),
])
def test_filters(rows, filters, ids):
    assert [r["id"] for r in apply_filters(rows, filters)] == ids


def test_theme_counts_add_up(rows):
    themes = theme_stats(rows)
    assert sum(t["count"] for t in themes) == 5
    assert themes[-1]["name"] == "Other"


def test_dashboard(rows):
    kpis = dashboard_stats(rows, {"city": "Pune"})["kpis"]
    assert (kpis["total_rows"], kpis["analysed"], kpis["in_view"]) == (6, 5, 4)
    assert kpis["avg_rating"] == 2.3  # the missing rating is skipped


def test_summary_facts(rows):
    facts = summary_facts(rows)
    assert facts["empty_comments"] == 1
    assert facts["mismatches"] == 1
    assert [i["theme"] for i in facts["top_issues"]] == ["Delivery"]  # never "Other"
    assert [s["id"] for s in facts["top_issues"][0]["samples"]] == ["F1", "F3"]  # no repeats
    assert facts["praised_themes"] == ["Food Quality"]


def test_no_analysed_rows():
    facts = summary_facts([row("F1", 4, None, None, "")])
    assert facts["analysed"] == 0
    assert facts["avg_rating"] is None
    assert facts["top_issues"] == []
