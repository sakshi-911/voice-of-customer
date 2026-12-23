# Voice of Customers

AI-powered customer feedback analytics.

## Requirements

- Node.js 20.19+ (or 22+)
- Python 3.9+

## 1. Run the backend (FastAPI, port 8000)

```bash
cd backend
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
cp .env.example .env        # then paste your keys into .env
.venv/bin/uvicorn main:app --port 8000 --reload
```

`.env` keys:

| Key | What it does |
| --- | --- |
| `GROQ_API_KEY` | Main AI provider. Groq keys start with `gsk_`. |
| `GEMINI_API_KEY` | Fallback provider, used when Groq fails. |
| `GROQ_MODEL`, `GEMINI_MODEL` | Optional. Defaults: `openai/gpt-oss-120b`, `gemini-3.5-flash-lite`. |
| `AI_MODE` | `auto` (default): live when a key is set. `mock`: keyword labels, no AI. |

`.env` is re-read on every **Analyse**, so you don't need to restart after editing it.

Check it: http://localhost:8000/api/health

## 2. Run the frontend

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:5173. The Vite dev server forwards `/api` to port 8000.

## Screens and endpoints

The frontend has no mock data. Every screen calls the backend.

| Screen | Endpoint | Status |
| --- | --- | --- |
| 1 Upload & Analyse | `GET /api/status`, `POST /api/upload`, `POST /api/analyse` | done |
| 2 Insights Dashboard | `GET /api/filters`, `GET /api/dashboard` | done |
| 3 Themes | `GET /api/themes` | to do |
| 4 Comment Explorer | `GET /api/comments` | to do |
| 5 Executive Summary | `POST /api/summary` | to do |

`GET /api/rows` returns every analysed row (the Screen 1 output) for building the remaining endpoints.

## Data

Upload a CSV on **Upload & Analyse**. Its columns are `feedback_id, date, city, channel, rating, comment`.

Results and the AI cache are stored in `data/voc.db`, a SQLite file. They survive refreshes and restarts. If you run the analysis again, it reuses the cache: 0 AI calls.

## Backend setup and tests

The data layer (CSV loading, statistics, storage and caching) is in `backend/`. The API server is not added yet.

Requires Python 3.10+. On Windows, from the repo root:

```powershell
python -m venv backend\.venv
backend\.venv\Scripts\python -m pip install pytest
backend\.venv\Scripts\python -m pytest backend
```

The app stores its data in `backend/voc.db`, which is created automatically. Delete that file to clear the saved data and caches.

## Production build

```bash
cd frontend
npm run build
```
