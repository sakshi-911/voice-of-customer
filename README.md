# Voice of Customers

AI-powered customer feedback analytics.

## Requirements

- Node.js 20.19+ (or 22+)

## Run the frontend

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:5173

## Data

On start, the app loads `data/customer_feedback.csv`. To use another file, upload it on the **Upload & Analyse** screen.

The CSV needs these columns: `feedback_id, date, city, channel, rating, comment`.

## Mock API vs real backend

By default, the frontend uses a built-in mock API, so no backend is needed.

To use the FastAPI backend on port 8000:

1. Create `frontend/.env.local` containing `VITE_USE_MOCK=false`
2. Restart `npm run dev`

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
