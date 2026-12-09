import json
import os
import queue
import threading

from dotenv import load_dotenv

load_dotenv()
load_dotenv(".env.local")

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

from agent.graph import build_graph
from agent.llm import models, resolve_key
from agent.text_utils import clean, words

MAX_CHARS = 15000
MIN_WORDS = 40

app = FastAPI(title="Veritas Agent API")
app.add_middleware(
    CORSMiddleware,
    allow_origins=os.getenv("ALLOWED_ORIGINS", "*").split(","),
    allow_methods=["*"],
    allow_headers=["*"],
)
graph = build_graph()


class InvestigateRequest(BaseModel):
    text: str = ""
    url: str = ""
    reference: str = ""


def sse(event):
    return f"data: {json.dumps(event)}\n\n"


def to_events(node, data):
    if node == "plan":
        yield {"type": "plan", "meta": data.get("meta", {})}
    elif node == "agent":
        msg = data["messages"][0]
        if msg.get("content"):
            yield {"type": "thought", "step": data.get("steps"), "text": msg["content"]}
        for call in msg.get("tool_calls", []):
            try:
                args = json.loads(call["function"].get("arguments") or "{}")
            except json.JSONDecodeError:
                args = {}
            yield {"type": "tool_call", "id": call["id"], "name": call["function"]["name"], "args": args}
    elif node == "tools":
        for item in data.get("evidence", []):
            yield {"type": "tool_result", "name": item["tool"], "args": item["args"], "result": item["result"]}
        if data.get("text"):
            yield {"type": "document", "text": data["text"]}
    elif node == "judge":
        yield {"type": "verdict", "verdict": data.get("verdict", {}), "segments": data.get("segments", [])}


def error_text(e):
    body = getattr(e, "body", None)
    if isinstance(body, list) and body:
        body = body[0]
    if isinstance(body, dict):
        body = body.get("error", body)
    if isinstance(body, dict) and body.get("message"):
        return f"{type(e).__name__}: {body['message'][:300]}"
    return f"{type(e).__name__}: {e}"


def stream(state, key):
    yield sse({"type": "start", "models": models()})
    config = {"configurable": {"api_key": key}, "recursion_limit": 40}
    events = queue.Queue()

    def work():
        try:
            for update in graph.stream(state, config=config, stream_mode="updates"):
                for node, data in update.items():
                    for event in to_events(node, data or {}):
                        events.put(event)
        except Exception as e:
            events.put({"type": "error", "message": error_text(e)})
        events.put(None)

    threading.Thread(target=work, daemon=True).start()
    while True:
        try:
            event = events.get(timeout=5)
        except queue.Empty:
            yield ": ping\n\n"
            continue
        if event is None:
            break
        yield sse(event)
    yield sse({"type": "done"})


@app.get("/api/health")
def health():
    return {"status": "ok", "models": models()}


@app.post("/api/investigate")
def investigate(body: InvestigateRequest, request: Request):
    text = clean(body.text)[:MAX_CHARS]
    url = body.url.strip()
    reference = clean(body.reference)[:MAX_CHARS]
    if not text and not url:
        raise HTTPException(400, "Paste some text or give a URL to investigate.")
    if text and len(words(text)) < MIN_WORDS:
        raise HTTPException(400, f"Paste at least {MIN_WORDS} words so the agent has enough to work with.")
    key = resolve_key(request.headers.get("x-vercel-oidc-token"))
    if not key:
        raise HTTPException(500, "No LLM key configured. Set GEMINI_API_KEY in backend/.env")
    state = {"text": text, "url": "" if text else url, "reference": reference}
    return StreamingResponse(
        stream(state, key),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )
