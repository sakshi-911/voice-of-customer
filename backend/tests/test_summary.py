from pathlib import Path

import pytest
from fastapi.testclient import TestClient

import ai
import data
import main

SAMPLE = Path(__file__).parents[2] / "data" / "customer_feedback.csv"


@pytest.fixture
def client(tmp_path, monkeypatch):
    """The real app on a temporary database, in mock mode. No network, no real voc.db or .env."""
    monkeypatch.setattr(data, "DB_PATH", tmp_path / "test.db")
    monkeypatch.setattr(main, "load_dotenv", lambda *a, **k: None)
    monkeypatch.setenv("AI_MODE", "mock")
    monkeypatch.setattr(ai.time, "sleep", lambda _: None)
    main.JOB.clear()
    main.JOB.update(main.idle_job())
    with TestClient(main.app) as c:
        yield c


@pytest.fixture
def analysed(client):
    client.post("/api/upload", files={"file": ("f.csv", SAMPLE.read_bytes(), "text/csv")}).raise_for_status()
    main.run_analysis(False)
    return client


def good_reply(facts, word="late"):
    return {
        "headline": "Headline", "overview": "Overview", "quick_wins": ["Win"],
        "issues": [{"theme": i["theme"], "insight": word, "action": "Act"} for i in reversed(facts["top_issues"])],
    }


@pytest.fixture
def live(analysed, monkeypatch):
    """Live mode with a fake AI. Set live.reply; live.prompts records the calls."""
    facts = analysed.post("/api/summary").json()["facts"]

    class Fake:
        replies = [good_reply(facts)]
        prompts = []

    fake = Fake()
    fake.facts, fake.client, fake.prompts = facts, analysed, []

    def call(_system, prompt):
        fake.prompts.append(prompt)
        reply = fake.replies[min(len(fake.prompts), len(fake.replies)) - 1]
        if isinstance(reply, Exception):
            raise reply
        return reply, "groq"

    monkeypatch.setenv("AI_MODE", "live")
    monkeypatch.setattr(ai, "call_llm", call)
    return fake


def test_needs_analysis_first(client):
    assert client.post("/api/summary", json={"force": False}).status_code == 409


def test_shape_and_numbers_match_dashboard(analysed):
    body = analysed.post("/api/summary", json={"force": False}).json()
    kpis = analysed.get("/api/dashboard").json()["kpis"]
    facts = body["facts"]
    assert set(body) == {"generated_at", "provider", "from_cache", "facts", "narrative", "markdown"}
    for key in ("total_rows", "empty_comments", "analysed", "avg_rating", "mismatches"):
        assert facts[key] == kpis[key]
    for s in ("positive", "mixed", "negative"):
        assert facts["sentiment"][s] == {"count": kpis[s], "pct": kpis[f"{s}_pct"]}
    assert len(facts["top_issues"]) == 3
    negatives = [i["negative"] for i in facts["top_issues"]]
    assert negatives == sorted(negatives, reverse=True)
    for issue, words in zip(facts["top_issues"], body["narrative"]["issues"]):
        view = analysed.get("/api/dashboard", params={"theme": issue["theme"]}).json()["kpis"]
        assert (issue["negative"], issue["total"]) == (view["negative"], view["in_view"])
        assert words["theme"] == issue["theme"]
        assert len({data.normalise(s["comment"]) for s in issue["samples"]}) == len(issue["samples"])
        assert issue["theme"] in body["markdown"]


def test_cache_and_force(live):
    first = live.client.post("/api/summary", json={"force": False}).json()
    again = live.client.post("/api/summary", json={"force": False}).json()
    assert (first["from_cache"], again["from_cache"], len(live.prompts)) == (False, True, 1)
    assert again["narrative"] == first["narrative"]
    assert live.client.post("/api/summary", json={"force": True}).json()["from_cache"] is False
    assert len(live.prompts) == 2


def test_ai_issues_are_put_in_rank_order(live):
    body = live.client.post("/api/summary").json()  # the fake AI answers in reverse order
    assert [i["theme"] for i in body["narrative"]["issues"]] == [i["theme"] for i in live.facts["top_issues"]]
    assert body["provider"] == "groq"


def test_reply_with_digits_is_asked_again(live):
    live.replies = [good_reply(live.facts, "Up 40%"), good_reply(live.facts)]
    assert live.client.post("/api/summary").status_code == 200
    assert "digits" in live.prompts[1]


@pytest.mark.parametrize("reply", [{}, [], {"headline": "x", "issues": None}, ai.AIError("Groq: HTTP 401")])
def test_ai_failure_is_502_and_not_cached(live, reply):
    live.replies = [reply]
    response = live.client.post("/api/summary")
    assert response.status_code == 502
    assert response.json()["detail"]
    live.replies = [good_reply(live.facts)]
    assert live.client.post("/api/summary").json()["from_cache"] is False


def test_no_negative_comments_and_missing_ratings(client):
    csv = b"date,city,channel,rating,comment\n2026-09-01,Pune,Email,,great food\n"
    client.post("/api/upload", files={"file": ("f.csv", csv, "text/csv")}).raise_for_status()
    main.run_analysis(False)
    body = client.post("/api/summary").json()
    assert body["facts"]["top_issues"] == []
    assert body["facts"]["avg_rating"] is None
    assert "No negative themes found." in body["markdown"]
