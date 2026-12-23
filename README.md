# Voice of Customers – Voice of Customer Analytics

AI-powered platform that analyses customer feedback and generates actionable insights.

## Tech Stack
- Frontend: React + Vite, Tailwind CSS, Recharts
- Backend: FastAPI + Python
- Data Processing: Pandas
- AI: Groq (primary), Google Gemini (fallback)
- Database: SQLite (analysis results + AI response cache)

## Team Members

| Name | GitHub Username | Module Owned |
|---|---|---|
| Sakshi | [@sakshi-911](https://github.com/sakshi-911) | Upload & Analyse, Insights Dashboard |
| Harsh Srivastava | [@HarshSrivastava-alt](https://github.com/HarshSrivastava-alt) | Themes |
| Anirudh | [@Anirudh10102003](https://github.com/Anirudh10102003) | Comment Explorer |
| Swati Gupta | [@swati99gup](https://github.com/swati99gup) | Executive Summary |

## LLM Details
- Provider: Groq, with Google Gemini as automatic fallback
- Model: `openai/gpt-oss-120b` (Groq), `gemini-3.5-flash-lite` (Gemini)
- Features: Sentiment analysis (positive / negative / mixed, including Hinglish), theme classification and executive summary generation.
- The LLM only labels comments and writes text. Every number is calculated in Python/Pandas.
- Comments are sent in batches, and every answer is cached in SQLite. Re-running the analysis makes 0 AI calls.

## Setup & Run

Requirements: Python 3.9+, Node.js 20.19+

**Backend**
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --reload
```

**Frontend**
```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:5173. The dev server forwards `/api` to the backend on port 8000.

Create a `.env` file in `backend/` from `.env.example`. Add the required API keys:

| Key | Purpose |
|---|---|
| `GROQ_API_KEY` | Primary AI provider (key starts with `gsk_`) |
| `GEMINI_API_KEY` | Fallback when Groq fails |
| `GROQ_MODEL`, `GEMINI_MODEL` | Optional model overrides |
| `AI_MODE` | `auto` (default; live when a key is set) or `mock` (keyword labels, no AI) |

Upload a CSV on the **Upload & Analyse** screen. Its columns must be `feedback_id, date, city, channel, rating, comment`.

## Project Status

**Completed:**
- Frontend for all 5 screens
- Upload & Analyse (`GET /api/status`, `POST /api/upload`, `POST /api/analyse`):
  - CSV upload with total / valid / empty counts (empty comments are skipped by the AI)
  - Batched Groq → Gemini classification into sentiment and one consistent theme
  - Cache, so a comment is never analysed twice
  - Live progress, error handling, and results that persist across refreshes
- Insights Dashboard (`GET /api/filters`, `GET /api/dashboard`):
  - Sentiment, rating, monthly, city and channel breakdowns, calculated with Pandas
  - Filters for city, channel, sentiment, theme, rating and month
  - Rating-vs-sentiment mismatches highlighted
- Executive Summary (`POST /api/summary`):
  - One-page summary with overall sentiment, average rating, rating mismatches, the top 3 issues with real customer quotes, recommended actions and quick wins
  - Every number is calculated in Python and matches the dashboard; the AI writes only the wording, and replies containing digits are rejected
  - Summaries are cached, so reopening the page makes no AI call; **Regenerate** asks the AI again
  - Copy and Download as Markdown, with clear errors if the analysis has not been run or the AI fails
- `GET /api/rows` returns every analysed row, for building the remaining screens

**Not Completed:**
- Backend endpoints for Themes (`GET /api/themes`) and Comment Explorer (`GET /api/comments`)
- Until those exist, these two screens show "endpoint not available"
