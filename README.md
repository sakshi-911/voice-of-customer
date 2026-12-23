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

## API modes

Set `VITE_API_MODE` in `frontend/.env.local`, then restart `npm run dev`.

| Mode | Behaviour |
| --- | --- |
| `hybrid` (default) | Screens 1–2 use the real backend. Screens 3–5 use the in-browser mock, fed with the real AI labels from `GET /api/rows`. |
| `live` | Every screen uses the backend. |
| `mock` | No backend needed. |

## Data

Upload a CSV on **Upload & Analyse**. Its columns are `feedback_id, date, city, channel, rating, comment`.

Results and the AI cache are stored in `data/voc.db`, a SQLite file. They survive refreshes and restarts. If you run the analysis again, it reuses the cache: 0 AI calls.

## Production build

```bash
cd frontend
npm run build
```
