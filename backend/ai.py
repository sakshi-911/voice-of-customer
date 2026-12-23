"""AI layer: Groq first, Gemini as backup.

discover_themes()  ONE call: reads the distinct comments, returns 5-8 topic themes + "Other".
classify_batch()   ONE call per batch: sentiment (positive / negative / mixed) + exactly one theme each.
call_llm()         sends a prompt, retries once, falls back to the next provider, returns parsed JSON.

With no API key (AI_MODE=auto) or AI_MODE=mock, keyword rules stand in for the AI so the app
still works end to end. The rating is never sent to the AI, so rating-sentiment mismatches stay visible.
"""
from __future__ import annotations

import json
import os
import re
import time

import httpx

PROMPT_VERSION = "v2"  # bump when a prompt changes: old cache entries are then ignored
BATCH_SIZE = 25        # distinct comments per AI call
MAX_TEXT = 500         # characters of each comment sent to the AI
SENTIMENTS = ("positive", "negative", "mixed")

# Both providers accept the same OpenAI-style request, so one small function calls either.
PROVIDERS = [
    {
        "name": "groq",
        "url": "https://api.groq.com/openai/v1/chat/completions",
        "key_env": "GROQ_API_KEY",
        "model_env": "GROQ_MODEL",
        "default_model": "openai/gpt-oss-120b",
        "json_mode": True,
    },
    {
        "name": "gemini",
        "url": "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
        "key_env": "GEMINI_API_KEY",
        "model_env": "GEMINI_MODEL",
        "default_model": "gemini-3.5-flash-lite",
        "json_mode": False,  # Gemini follows "reply with JSON only"; we parse defensively anyway
    },
]

FALLBACK_THEMES = [
    {"name": "Delivery", "description": "Delivery speed, delays, ETA accuracy, riders and packaging."},
    {"name": "Food Quality", "description": "Taste, freshness, temperature and portion size."},
    {"name": "Order Accuracy", "description": "Missing, wrong or incomplete items."},
    {"name": "Payments & Refunds", "description": "Double charges, failed payments and refund speed."},
    {"name": "Customer Support", "description": "Ticket replies, chatbot experience and complaint resolution."},
    {"name": "App Experience", "description": "App speed, crashes, login and tracking."},
    {"name": "Pricing & Offers", "description": "Fees, menu prices and coupons."},
]
OTHER = {"name": "Other", "description": "Feedback that fits none of the themes above."}

SYSTEM = (
    "You analyse customer feedback for a consumer business. Comments may be written in English, Hindi, "
    "or Hinglish (Hindi typed in English letters). Always reply with valid JSON only."
)


class AIError(Exception):
    """Raised when no AI provider could answer. Its message is shown on Screen 1."""


# ---------------------------------------------------------------- mode + providers
def _keys() -> dict:
    """API key per provider. Groq keys start with "gsk_": if the two were pasted into each
    other's slots in .env we swap them back instead of failing."""
    groq = os.getenv("GROQ_API_KEY", "").strip()
    gemini = os.getenv("GEMINI_API_KEY", "").strip()
    if gemini.startswith("gsk_") and not groq.startswith("gsk_"):
        groq, gemini = gemini, groq
    return {"groq": groq, "gemini": gemini}


def available_providers() -> list[dict]:
    keys = _keys()
    return [p for p in PROVIDERS if keys[p["name"]]]


def resolve_mode() -> str:
    """'live' or 'mock'. AI_MODE=auto (default) means live when any API key is set."""
    mode = os.getenv("AI_MODE", "auto").strip().lower()
    if mode in ("live", "mock"):
        return mode
    return "live" if available_providers() else "mock"


def call_llm(system: str, user: str) -> tuple[dict, str]:
    """Ask the AI. Tries each provider twice (Groq first). Returns (parsed JSON, provider name)."""
    providers = available_providers()
    if not providers:
        raise AIError("No AI key found. Add GROQ_API_KEY or GEMINI_API_KEY to backend/.env, then click Retry.")
    errors = []
    for provider in providers:
        for attempt in (1, 2):
            try:
                return _request(provider, system, user), provider["name"]
            except Exception as exc:  # network error, HTTP error, bad JSON: retried once
                error = str(exc)
                if attempt == 2 or any(code in error for code in ("HTTP 400", "HTTP 401", "HTTP 403", "HTTP 404")):
                    errors.append(f"{provider['name'].capitalize()}: {error}")
                    break  # a bad key or model will not fix itself: move to the next provider
                time.sleep(4 if "429" in error else 1.5)
    names = " and ".join(p["name"].capitalize() for p in providers)
    raise AIError(f"{names} could not answer. " + " | ".join(errors))


def _request(provider: dict, system: str, user: str) -> dict:
    model = os.getenv(provider["model_env"], "").strip() or provider["default_model"]
    body = {
        "model": model,
        "temperature": 0,
        "messages": [{"role": "system", "content": system}, {"role": "user", "content": user}],
    }
    if provider["json_mode"]:
        body["response_format"] = {"type": "json_object"}
    if "gpt-oss" in model:
        body["reasoning_effort"] = "low"  # labelling needs little thinking: much faster
    key = _keys()[provider["name"]]
    resp = httpx.post(provider["url"], json=body, headers={"Authorization": f"Bearer {key}"}, timeout=60)
    if resp.status_code != 200:
        detail = " ".join(resp.text.split())[:200]
        raise RuntimeError(f"HTTP {resp.status_code} {detail}")
    content = resp.json()["choices"][0]["message"].get("content") or ""
    return _parse_json(content)


def _parse_json(text: str) -> dict:
    cleaned = re.sub(r"^```(?:json)?\s*|\s*```$", "", text.strip())
    try:
        return json.loads(cleaned)
    except json.JSONDecodeError:
        match = re.search(r"\{.*\}", cleaned, re.S)
        if not match:
            raise RuntimeError("the AI reply was not JSON")
        return json.loads(match.group(0))


# ---------------------------------------------------------------- prompts
def _themes_prompt(texts: list[str]) -> str:
    lines = "\n".join(f"- {t[:MAX_TEXT]}" for t in texts)
    return f"""Below are distinct customer comments, one per line.
Find 5 to 8 recurring themes that together cover almost every comment.

Rules:
- Theme names: 1 to 3 words, Title Case, specific (for example "Delivery", "Refunds", "App Performance"), never vague like "Issues".
- A theme is a TOPIC, not a feeling: praise and complaints about the same topic belong to the same theme.
- Themes must not overlap.
- Do not include "Other"; it is added automatically.
- Each description is one short sentence saying what belongs in the theme.

Return JSON in exactly this shape:
{{"themes": [{{"name": "Delivery", "description": "Delivery speed, delays and rider behaviour."}}]}}

Comments:
{lines}"""


def _classify_prompt(items: list[dict], themes: list[dict]) -> str:
    theme_lines = "\n".join(f"- {t['name']}: {t['description']}" for t in themes)
    return f"""Label each customer comment below.

For each comment return:
- "sentiment": exactly one of "positive", "negative", "mixed".
    positive = only praise or satisfaction.
    negative = only complaints or problems. Two complaints are still negative
               (for example "Order came late and food was cold").
    mixed = at least one real praise AND at least one complaint
            (for example "Food was great but delivery was late"), or no clear feeling.
- "theme": exactly one name from the allowed list, the single best fit. Use "Other" only if nothing fits.

Judge the meaning, including Hindi and Hinglish. Examples:
"delivery bahut late thi" means "the delivery was very late" (negative).
"khana accha tha par bahut mehenga" means "the food was good but very expensive" (mixed).
Read sarcasm by its meaning.

Allowed themes:
{theme_lines}

Return one result for every id, with the same ids, and nothing else:
{{"results": [{{"id": 1, "sentiment": "negative", "theme": "{themes[0]['name']}"}}]}}

Comments:
{json.dumps(items, ensure_ascii=False)}"""


# ---------------------------------------------------------------- public functions
def discover_themes(texts: list[str]) -> tuple[list[dict], str]:
    """One AI call over the distinct comments. Returns (themes ending with "Other", provider)."""
    if resolve_mode() == "mock":
        time.sleep(0.4)
        return FALLBACK_THEMES + [OTHER], "mock"

    data, provider = call_llm(SYSTEM, _themes_prompt(texts))
    themes, seen = [], set()
    for item in data.get("themes", []) if isinstance(data, dict) else []:
        name = str(item.get("name", "")).strip() if isinstance(item, dict) else ""
        if not name or name.lower() == "other" or name.lower() in seen:
            continue
        seen.add(name.lower())
        themes.append({"name": name[:40], "description": str(item.get("description", "")).strip()[:200]})
    if len(themes) < 3:  # unusable answer: fall back to a sensible fixed list
        themes = list(FALLBACK_THEMES)
    return themes[:8] + [OTHER], provider


def classify_batch(texts: list[str], themes: list[dict]) -> tuple[list[dict], str, int]:
    """Label a batch of distinct comments.

    Returns (labels in the same order as texts, provider, AI calls made).
    Each label is {"sentiment", "theme", "fallback"}; fallback=True means the AI skipped it twice,
    so the caller does not cache it and a later run asks again.
    """
    if resolve_mode() == "mock":
        time.sleep(0.4)
        return [_mock_label(t, themes) for t in texts], "mock", 1

    allowed = {t["name"].lower(): t["name"] for t in themes}
    labels: dict = {}
    pending = list(range(len(texts)))
    provider, calls = None, 0
    for _ in range(2):  # the second pass re-asks only for comments the AI skipped
        items = [{"id": i + 1, "text": texts[i][:MAX_TEXT]} for i in pending]
        data, provider = call_llm(SYSTEM, _classify_prompt(items, themes))
        calls += 1
        for result in data.get("results", []) if isinstance(data, dict) else []:
            try:
                idx = int(result.get("id")) - 1
            except (TypeError, ValueError, AttributeError):
                continue
            if idx in pending and idx not in labels:
                labels[idx] = {
                    "sentiment": _clean_sentiment(result.get("sentiment")),
                    "theme": allowed.get(str(result.get("theme", "")).strip().lower(), "Other"),
                    "fallback": False,
                }
        pending = [i for i in pending if i not in labels]
        if not pending:
            break
    for i in pending:
        labels[i] = {"sentiment": "mixed", "theme": "Other", "fallback": True}
    return [labels[i] for i in range(len(texts))], provider, calls


def _clean_sentiment(value) -> str:
    s = str(value or "").strip().lower()
    return s if s in SENTIMENTS else "mixed"  # e.g. "neutral" becomes "mixed"


# ---------------------------------------------------------------- mock mode
_MOCK_THEME_RULES = [
    ("Payments & Refunds", r"refund|payment|debited|paisa|money"),
    ("Customer Support", r"support|ticket|agent|complaint|chat"),
    ("App Experience", r"crash|login|otp|update|slow|\bapp is\b"),
    ("Pricing & Offers", r"fee|price|coupon|discount|expensive|mehenga"),
    ("Order Accuracy", r"missing|wrong|instead|received only"),
    ("Delivery", r"deliver|late|rider|eta|on[- ]time|ghanta|packag|time pe"),
    ("Food Quality", r"food|stale|soggy|cold|taste|quantity|biryani|pizza|fries|khana"),
]
_POSITIVE = r"\b(great|love|loved|good|fast|quick|quickly|polite|smooth|accurate|impressed|thanks|excellent|amazing|best|tasty|mast|accha|perfect)\b"
_NEGATIVE = r"\b(late|cold|thanda|stale|soggy|missing|never|crash|crashes|slow|twice|wrong|high|expensive|not|nahi|fail|less|bad|poor|no|without)\b"


def _mock_label(text: str, themes: list[dict]) -> dict:
    t = text.lower()
    names = {th["name"] for th in themes}
    theme = next((name for name, pattern in _MOCK_THEME_RULES if name in names and re.search(pattern, t)), "Other")
    pos, neg = len(re.findall(_POSITIVE, t)), len(re.findall(_NEGATIVE, t))
    if pos and not neg:
        sentiment = "positive"
    elif neg and not pos:
        sentiment = "negative"
    else:
        sentiment = "mixed"
    return {"sentiment": sentiment, "theme": theme, "fallback": False}
