"""Voice of Customers API: Screens 1 (Upload & Analyse), 2 (Insights Dashboard) and 5 (Executive Summary).

Endpoints (response shapes match frontend/src/api.js):
  GET  /api/health    server up? which AI mode and providers are active
  GET  /api/status    file, counts, preview, cache count and analysis progress (polled by Screen 1)
  POST /api/upload    upload a CSV (multipart field "file")
  POST /api/analyse   start the AI analysis in the background; body {"force": false}
  GET  /api/rows      Screen 1 -> 2 handoff: every row with its AI label
  GET  /api/filters   dropdown values for the dashboard and explorer
  GET  /api/dashboard ?city&channel&theme&sentiment&rating&month -> KPIs + chart data (pandas, see dashboard.py)
  POST /api/summary   executive summary: numbers + AI wording + markdown; body {"force": false} (see summary.py)

Run:  cd backend && .venv/bin/uvicorn main:app --reload --port 8000
"""
from __future__ import annotations

import logging
import threading
import time
from collections import Counter
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Optional

from dotenv import load_dotenv
from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

import ai
import dashboard
import data
import summary

ENV_PATH = Path(__file__).resolve().parent / ".env"
load_dotenv(ENV_PATH)
MAX_BYTES = 5 * 1024 * 1024
log = logging.getLogger("voc")


# ---------------------------------------------------------------- analysis job state
def now_ms() -> int:
    return int(time.time() * 1000)


def idle_job() -> dict:
    return {
        "status": "idle",      # idle | running | done | error
        "processed": 0,        # valid comments labelled so far (out of total)
        "total": 0,            # valid (non-empty) comments
        "from_cache": 0,       # comments whose answer was already cached when the run started
        "llm_calls": 0,        # AI requests made in this run
        "provider": None,      # groq | gemini | mock
        "message": "",
        "started_at": None,    # epoch milliseconds
        "finished_at": None,
        "error": None,
    }


_job_lock = threading.Lock()
JOB = idle_job()  # lives in memory while running; saved to SQLite when a run ends


def update_job(**changes) -> None:
    with _job_lock:
        JOB.update(changes)


def add_to_job(**amounts) -> None:
    with _job_lock:
        for key, amount in amounts.items():
            JOB[key] += amount


def finish_job(**changes) -> None:
    with _job_lock:
        JOB.update(changes, finished_at=now_ms())
        final = dict(JOB)
    data.meta_set("job", final)  # persisted, so a refresh or restart still shows the result


# ---------------------------------------------------------------- cache keys
def themes_key(texts, mode: str) -> str:
    return data.fingerprint("themes", ai.PROMPT_VERSION, mode, *sorted(texts))


def themes_fingerprint(themes: list[dict]) -> str:
    return data.fingerprint(*[t["name"] for t in themes])


def label_key(text: str, themes_fp: str, mode: str) -> str:
    return data.fingerprint("label", ai.PROMPT_VERSION, mode, themes_fp, text)


# ---------------------------------------------------------------- app
@asynccontextmanager
async def lifespan(_app):
    data.init_db()
    saved = data.meta_get("job")
    if saved:
        JOB.update(saved)
    yield


app = FastAPI(title="Voice of Customers API", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware, allow_origins=["http://localhost:5173"], allow_methods=["*"], allow_headers=["*"]
)


def count_cached(valid_rows: list[dict]) -> int:
    """How many valid comments already have a cached AI answer (shown as 'Already in cache')."""
    mode = ai.resolve_mode()
    texts = {data.normalise(r["comment"]) for r in valid_rows}
    themes = (data.cache_get(themes_key(texts, mode)) or {}).get("themes") if texts else None
    if not themes:
        return 0
    fp = themes_fingerprint(themes)
    keys = {t: label_key(t, fp, mode) for t in texts}
    hits = data.cache_get_many(list(keys.values()))
    return sum(1 for r in valid_rows if keys[data.normalise(r["comment"])] in hits)


def snapshot() -> dict:
    """Everything Screen 1 shows, read back from SQLite (so it survives refreshes and restarts)."""
    upload = data.meta_get("upload") or {}
    rows = data.load_rows()
    valid = [r for r in rows if not r["is_empty"]]
    with _job_lock:
        job = dict(JOB)
    return {
        "file": upload.get("file"),
        "info": upload.get("info"),
        "analysed": bool(valid) and all(r["sentiment"] for r in valid),
        "analysed_at": job["finished_at"] if job["status"] == "done" else None,
        "cached_comments": count_cached(valid),
        "themes": data.meta_get("themes") or [],
        "preview": [{k: r[k] for k in data.ROW_FIELDS} for r in rows[:5]],
        "job": job,
    }


@app.get("/api/health")
def health():
    return {
        "status": "ok",
        "ai_mode": ai.resolve_mode(),
        "providers": [p["name"] for p in ai.available_providers()],
    }


@app.get("/api/status")
def status():
    return snapshot()


@app.get("/api/rows")
def analysed_rows():
    """The Screen 1 -> Screens 2-5 handoff: all rows with their AI labels, the theme list and the counts."""
    rows = data.load_rows()
    valid = [r for r in rows if not r["is_empty"]]
    if not valid or not all(r["sentiment"] for r in valid):
        raise HTTPException(409, "Run the analysis on Screen 1 first.")
    with _job_lock:
        finished_at = JOB["finished_at"]
    return {
        "analysed_at": finished_at,
        "info": (data.meta_get("upload") or {}).get("info"),
        "themes": data.meta_get("themes") or [],
        "rows": [{k: r[k] for k in data.ROW_FIELDS} for r in rows],
    }


@app.get("/api/filters")
def filters():
    return dashboard.filter_options()


@app.get("/api/dashboard")
def get_dashboard(
    city: Optional[str] = None,
    channel: Optional[str] = None,
    theme: Optional[str] = None,
    sentiment: Optional[str] = None,
    rating: Optional[int] = None,
    month: Optional[str] = None,
):
    try:
        return dashboard.build_dashboard(
            {"city": city, "channel": channel, "theme": theme, "sentiment": sentiment, "rating": rating, "month": month}
        )
    except LookupError as exc:
        raise HTTPException(409, str(exc))


class SummaryRequest(BaseModel):
    force: bool = False  # True = ignore the cached summary and ask the AI again


@app.post("/api/summary")
def get_summary(req: Optional[SummaryRequest] = None):
    load_dotenv(ENV_PATH, override=True)  # pick up API keys added after the server started
    try:
        return summary.build_summary(force=bool(req and req.force))
    except LookupError as exc:
        raise HTTPException(409, str(exc))
    except ai.AIError as exc:
        raise HTTPException(502, str(exc))


@app.post("/api/upload")
async def upload(file: UploadFile = File(...)):
    """Validate and store a new CSV. Replaces the current dataset; the AI cache is kept."""
    if JOB["status"] == "running":
        raise HTTPException(409, "Wait for the current analysis to finish before uploading.")
    name = file.filename or "upload.csv"
    if not name.lower().endswith(".csv"):
        raise HTTPException(400, "Only .csv files are supported.")
    content = await file.read()
    if len(content) > MAX_BYTES:
        raise HTTPException(400, "The file is larger than 5 MB.")
    try:
        rows, info = data.load_csv(content)
    except ValueError as exc:
        raise HTTPException(400, str(exc))

    data.save_dataset(rows, {"name": name, "size": len(content), "is_sample": False}, info)
    with _job_lock:
        JOB.clear()
        JOB.update(idle_job())
    return snapshot()


class AnalyseRequest(BaseModel):
    force: bool = False  # True = ignore the cache and ask the AI again


@app.post("/api/analyse", status_code=202)
def analyse(req: Optional[AnalyseRequest] = None):
    """Start the analysis in a background thread and return straight away."""
    load_dotenv(ENV_PATH, override=True)  # pick up API keys added after the server started
    rows = data.load_rows()
    if not rows:
        raise HTTPException(409, "Upload a CSV file first.")
    valid = [r for r in rows if not r["is_empty"]]
    if not valid:
        raise HTTPException(409, "There are no comments to analyse.")
    with _job_lock:
        if JOB["status"] == "running":
            raise HTTPException(409, "Analysis is already running.")
        JOB.clear()
        JOB.update(idle_job(), status="running", total=len(valid), message="Starting…", started_at=now_ms())
    force = bool(req and req.force)
    threading.Thread(target=run_analysis, args=(force,), daemon=True).start()
    return {"status": "running", "total": len(valid)}


def run_analysis(force: bool) -> None:
    """The background job: themes once, then labels in batches, then save. Errors stop it cleanly."""
    try:
        mode = ai.resolve_mode()
        rows = data.load_rows()
        valid = [r for r in rows if not r["is_empty"]]

        # Group repeated comments: the AI sees each distinct text once.
        original = {}  # normalised text -> first original wording
        for r in valid:
            original.setdefault(data.normalise(r["comment"]), r["comment"])
        texts = list(original)
        rows_per_text = Counter(data.normalise(r["comment"]) for r in valid)

        # Step 1: themes (one AI call, cached per dataset)
        update_job(message="Finding themes…", provider="mock" if mode == "mock" else None)
        t_key = themes_key(texts, mode)
        cached_themes = None if force else data.cache_get(t_key)
        if cached_themes:
            themes = cached_themes["themes"]
        else:
            themes, provider = ai.discover_themes([original[t] for t in texts])
            data.cache_set_many({t_key: {"themes": themes}})
            add_to_job(llm_calls=1)
            update_job(provider=provider)
        data.meta_set("themes", themes)

        # Step 2: labels; cached comments skip the AI entirely
        fp = themes_fingerprint(themes)
        keys = {t: label_key(t, fp, mode) for t in texts}
        known = {} if force else data.cache_get_many(list(keys.values()))
        labels = {t: known[keys[t]] for t in texts if keys[t] in known}
        reused = sum(rows_per_text[t] for t in labels)
        update_job(processed=reused, from_cache=reused)

        todo = [t for t in texts if t not in labels]
        batches = [todo[i:i + ai.BATCH_SIZE] for i in range(0, len(todo), ai.BATCH_SIZE)]
        for number, batch in enumerate(batches, start=1):
            update_job(message=f"Labelling batch {number} of {len(batches)} ({len(batch)} distinct comments)")
            results, provider, calls = ai.classify_batch([original[t] for t in batch], themes)
            to_cache = {}
            for text, result in zip(batch, results):
                labels[text] = {"sentiment": result["sentiment"], "theme": result["theme"]}
                if not result["fallback"]:
                    to_cache[keys[text]] = labels[text]
            data.cache_set_many(to_cache)  # saved per batch, so a failure later keeps this work
            add_to_job(processed=sum(rows_per_text[t] for t in batch), llm_calls=calls)
            update_job(provider=provider)

        # Step 3: write every row's label (persisted for refreshes and for the next screens)
        data.save_labels({r["position"]: labels[data.normalise(r["comment"])] for r in valid})
        finish_job(status="done", message="Analysis complete")
    except ai.AIError as exc:
        finish_job(status="error", error=str(exc), message="Analysis stopped")
    except Exception as exc:  # unexpected bug: report it instead of hanging the progress bar
        log.exception("analysis failed")
        finish_job(status="error", error=f"Unexpected error: {exc}", message="Analysis stopped")
