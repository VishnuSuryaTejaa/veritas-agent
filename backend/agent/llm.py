import json
import os
import re

import httpx
from openai import OpenAI

GEMINI_KEY = os.getenv("GEMINI_API_KEY", "")
GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta"

if GEMINI_KEY:
    BASE_URL = f"{GEMINI_URL}/openai/"
    DEFAULTS = ("gemini-2.5-flash", "gemini-2.5-flash", "gemini-2.5-flash-lite", "gemini-2.5-flash")
else:
    BASE_URL = os.getenv("LLM_BASE_URL", "https://ai-gateway.vercel.sh/v1")
    DEFAULTS = ("anthropic/claude-haiku-5.5", "google/gemini-3-flash", "openai/gpt-4.1-mini", "perplexity/sonar")

AGENT_MODEL = os.getenv("AGENT_MODEL", DEFAULTS[0])
JUDGE_MODEL = os.getenv("JUDGE_MODEL", DEFAULTS[1])
SECOND_MODEL = os.getenv("SECOND_OPINION_MODEL", DEFAULTS[2])
SEARCH_MODEL = os.getenv("SEARCH_MODEL", DEFAULTS[3])


def resolve_key(oidc_token=None):
    return GEMINI_KEY or os.getenv("AI_GATEWAY_API_KEY") or oidc_token or os.getenv("VERCEL_OIDC_TOKEN")


def models():
    return {"agent": AGENT_MODEL, "judge": JUDGE_MODEL, "second_opinion": SECOND_MODEL, "search": SEARCH_MODEL}


def chat(key, model, messages, tools=None, temperature=0.2):
    client = OpenAI(api_key=key, base_url=BASE_URL, timeout=90, max_retries=2)
    kwargs = {"model": model, "messages": messages, "temperature": temperature}
    if tools:
        kwargs["tools"] = tools
    res = client.chat.completions.create(**kwargs)
    return res.choices[0].message


def parse_json(text):
    text = (text or "").strip()
    text = re.sub(r"^```(?:json)?|```$", "", text, flags=re.M).strip()
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        match = re.search(r"\{.*\}", text, re.S)
        if match:
            try:
                return json.loads(match.group(0))
            except json.JSONDecodeError:
                pass
    return {}


def chat_json(key, model, messages):
    msg = chat(key, model, messages, temperature=0)
    return parse_json(msg.content)


def web_search(key, prompt):
    if not GEMINI_KEY:
        return chat(key, SEARCH_MODEL, [{"role": "user", "content": prompt}]).content, []
    res = httpx.post(
        f"{GEMINI_URL}/models/{SEARCH_MODEL}:generateContent",
        headers={"x-goog-api-key": key},
        json={"contents": [{"parts": [{"text": prompt}]}], "tools": [{"google_search": {}}]},
        timeout=60,
    )
    res.raise_for_status()
    cand = res.json()["candidates"][0]
    text = "".join(p.get("text", "") for p in cand.get("content", {}).get("parts", []))
    chunks = cand.get("groundingMetadata", {}).get("groundingChunks", [])
    sources = [{"title": c["web"].get("title", ""), "url": c["web"].get("uri", "")} for c in chunks if "web" in c]
    return text, sources
