from pathlib import Path

import pytest

from loader import load_csv

SAMPLE = Path(__file__).parents[2] / "data" / "customer_feedback.csv"
HEADER = "feedback_id,date,city,channel,rating,comment\n"


def test_sample_file():
    rows, info = load_csv(SAMPLE.read_text(encoding="utf-8"))
    assert info["total_rows"] == 200
    assert info["empty_comments"] == 5
    assert info["analysable_comments"] == 195
    assert rows[0]["id"] == "FB017"
    assert rows[0]["month"] == "2026-09"


def test_missing_column():
    with pytest.raises(ValueError, match="rating"):
        load_csv("date,city,channel,comment\n2026-09-01,Pune,Email,Good\n")


def test_no_data_rows():
    with pytest.raises(ValueError, match="no data rows"):
        load_csv(HEADER)


@pytest.mark.parametrize("bad", ["", "9", "abc", "4.5"])
def test_bad_rating_becomes_none(bad):
    rows, info = load_csv(HEADER + f"F1,2026-09-01,Pune,Email,{bad},Good\n")
    assert rows[0]["rating"] is None
    assert info["warnings"]


@pytest.mark.parametrize("comment", ["", "NA", "null", "-"])
def test_empty_comments(comment):
    rows, _ = load_csv(HEADER + f"F1,2026-09-01,Pune,Email,4,{comment}\n")
    assert rows[0]["is_empty"] is True


def test_other_column_names():
    rows, _ = load_csv("created_at,location,source,stars,review\n2026-09-01,Pune,Email,4,Good\n")
    assert rows[0]["city"] == "Pune"
    assert rows[0]["id"] == "ROW001"