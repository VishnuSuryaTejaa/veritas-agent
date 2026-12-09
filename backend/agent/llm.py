import json
import os
import re

from openai import (
    APIConnectionError, APITimeoutError, BadRequestError, InternalServerError, NotFoundError, OpenAI, RateLimitError,
)

GEMINI_KEY = os.getenv("GEMINI_API_KEY", "")
GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta"

if GEMINI_KEY:
    BASE_URL = f"{GEMINI_URL}/openai/"
    DEFAULTS = ("gemini-3.5-flash-lite", "gemini-3.5-flash", "gemma-4-31b-it")
    FALLBACKS = "gemini-flash-lite-latest,gemini-3.1-flash-lite,gemma-4-31b-it,gemma-4-26b-a4b-it"
else:
    BASE_URL = os.getenv("LLM_BASE_URL", "https://ai-gateway.vercel.sh/v1")
    DEFAULTS = ("google/gemini-3.5-flash", "google/gemini-3-flash", "openai/gpt-4.1-mini")
    FALLBACKS = ""

AGENT_MODEL = os.getenv("AGENT_MODEL", DEFAULTS[0])
JUDGE_MODEL = os.getenv("JUDGE_MODEL", DEFAULTS[1])
SECOND_MODEL = os.getenv("SECOND_OPINION_MODEL", DEFAULTS[2])
FALLBACK_MODELS = [m.strip() for m in os.getenv("FALLBACK_MODELS", FALLBACKS).split(",") if m.strip()]
RETRYABLE = (RateLimitError, InternalServerError, NotFoundError, APITimeoutError, APIConnectionError, BadRequestError)


def resolve_key(oidc_token=None):
    return GEMINI_KEY or os.getenv("AI_GATEWAY_API_KEY") or oidc_token or os.getenv("VERCEL_OIDC_TOKEN")


def models():
    return {"agent": AGENT_MODEL, "judge": JUDGE_MODEL, "second_opinion": SECOND_MODEL}


def chat(key, model, messages, tools=None, temperature=0.2):
    client = OpenAI(api_key=key, base_url=BASE_URL, max_retries=0)
    error = None
    for name in [model] + [m for m in FALLBACK_MODELS if m != model]:
        kwargs = {"model": name, "messages": messages, "temperature": temperature, "timeout": 75 if name.startswith("gemma") else 30}
        if tools:
            kwargs["tools"] = tools
        try:
            msg = client.chat.completions.create(**kwargs).choices[0].message
        except RETRYABLE as e:
            error = e
            continue
        msg.content = re.sub(r"<thought>.*?</thought>", "", msg.content or "", flags=re.S).strip()
        return msg
    raise error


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
