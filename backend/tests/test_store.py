from pathlib import Path

import pytest

import store
from loader import load_csv
from stats import is_mismatch, normalise, summary_facts

SAMPLE = Path(__file__).parents[2] / "data" / "customer_feedback.csv"


@pytest.fixture(autouse=True)
def temp_db(tmp_path, monkeypatch):
    """Tests never touch the real voc.db."""
    monkeypatch.setattr(store, "DB_PATH", tmp_path / "test.db")


def test_dataset_is_saved_and_replaced():
    assert store.load_dataset() is None
    rows, info = load_csv(SAMPLE.read_text(encoding="utf-8"))
    store.save_dataset(rows, info, {"name": "a.csv"})
    assert store.load_dataset() == {"rows": rows, "info": info, "file": {"name": "a.csv"}, "analysed_at": None}

    store.save_dataset(rows[:1], info, {"name": "b.csv"}, "2026-09-01T10:00:00Z")
    saved = store.load_dataset()
    assert len(saved["rows"]) == 1
    assert saved["file"]["name"] == "b.csv"


def test_label_cache_ignores_case_and_spaces():
    store.save_labels({"Khana  MAST tha": {"sentiment": "positive", "theme": "Food Quality"}})
    labels = store.get_labels(["khana mast tha", "never seen"])
    assert labels == {"khana mast tha": {"sentiment": "positive", "theme": "Food Quality"}}


def test_labels_with_outdated_theme_are_skipped():
    store.save_labels({"late": {"sentiment": "negative", "theme": "Delivery"}})
    assert store.get_labels(["late"], themes=["Shipping"]) == {}
    assert "late" in store.get_labels(["late"], themes=["Delivery"])


def test_new_label_replaces_old_one():
    store.save_labels({"ok": {"sentiment": "neutral", "theme": "Other"}})
    store.save_labels({"ok": {"sentiment": "positive", "theme": "Other"}})
    assert store.get_labels(["ok"])["ok"]["sentiment"] == "positive"


def test_theme_cache():
    themes = [{"name": "Delivery", "description": "Speed"}]
    store.save_themes(["Late", "Cold"], themes)
    assert store.get_themes(["cold", "late"]) == themes  # order and case do not matter
    assert store.get_themes(["late"]) is None


def test_summary_cache_hit_and_miss():
    facts = {"analysed": 195, "avg_rating": 3.0}
    assert store.get_summary(facts) is None
    store.save_summary(facts, {"markdown": "# Report ★"})
    assert store.get_summary(dict(reversed(facts.items()))) == {"markdown": "# Report ★"}
    assert store.get_summary({**facts, "analysed": 194}) is None


def test_full_flow_from_csv_to_cached_summary():
    """CSV -> labels (fake AI) -> facts -> summary cache, reading everything back from the database."""
    rows, info = load_csv(SAMPLE.read_text(encoding="utf-8"))
    comments = [r["comment"] for r in rows if not r["is_empty"]]
    assert len({normalise(c) for c in comments}) == 32
    store.save_labels({c: {"sentiment": "negative", "theme": "Delivery"} for c in comments})

    labels = store.get_labels(comments)
    for r in rows:
        if not r["is_empty"]:
            r.update(labels[normalise(r["comment"])])
            r["mismatch"] = is_mismatch(r)
    store.save_dataset(rows, info, {"name": "sample.csv"}, "now")

    facts = summary_facts(rows)
    assert facts["analysed"] == 195
    store.save_summary(facts, {"headline": "Delivery"})
    assert store.get_summary(summary_facts(store.load_dataset()["rows"])) == {"headline": "Delivery"}
