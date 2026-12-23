# Voice of Customers

Upload a feedback CSV, label each comment with a sentiment and theme using AI, then show dashboards and an executive summary.

## Main rule

Code calculates every number. The AI only labels comments and writes wording. Never ask the AI for counts or percentages.

## Layout

- `frontend/`: React + Vite + Tailwind. Pages get data only through `src/api.js`.
- `frontend/src/mock/`: mock API. Its response shapes are the reference for the backend.
- `backend/loader.py`: `load_csv(text)` returns `(rows, info)`; raises `ValueError` for bad files.
- `backend/stats.py`: `apply_filters`, `theme_stats`, `dashboard_stats`, `summary_facts`.
- `backend/store.py`: SQLite dataset storage, plus label, theme and summary caches.
- `data/customer_feedback.csv`: sample data (200 rows, 5 with empty comments).

Planned: `main.py`, `pipeline.py`, `schemas.py`, `CONTRACTS.md` (M2); `llm_client.py`, `prompts.py`, `classifier.py`, `summary.py` (M3).

## Owners

M1 frontend, M2 API routes, M3 AI, M4 data, storage, tests and integration. Agree with the owner before changing a shared function or field name.

## Data rules

- Sentiment is exactly `positive`, `neutral` or `negative`. Every non-empty comment gets one theme; use `Other` if none fits.
- Empty comments are never sent to the AI and are left out of percentages.
- After labelling a row, set `row["mismatch"] = is_mismatch(row)`.
- Match comments to cached labels with `stats.normalise(comment)`.

## Commands

Run from the repo root (Windows):

- Backend tests: `backend\.venv\Scripts\python -m pytest backend`
- Frontend: `cd frontend`, then `npm run dev`

Never commit `.env` or `*.db`.
