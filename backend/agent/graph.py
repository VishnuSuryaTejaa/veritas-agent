import json
import operator
from typing import Annotated, TypedDict

from langgraph.graph import END, START, StateGraph

from .llm import AGENT_MODEL, JUDGE_MODEL, chat, chat_json
from .prompts import AGENT_PROMPT, JUDGE_PROMPT, build_brief
from .text_utils import paragraphs, segment_scores, words
from .tools import run_tool, tool_specs

MAX_STEPS = 8


class State(TypedDict, total=False):
    text: str
    url: str
    reference: str
    meta: dict
    messages: Annotated[list, operator.add]
    evidence: Annotated[list, operator.add]
    steps: int
    verdict: dict
    segments: list


def api_key(config):
    return config.get("configurable", {}).get("api_key")


def plan(state):
    text = state.get("text", "")
    meta = {
        "words": len(words(text)),
        "paragraphs": len(paragraphs(text)) if text else 0,
        "has_url": bool(state.get("url")),
        "has_reference": bool(state.get("reference")),
    }
    brief = build_brief(text, state.get("url", ""), state.get("reference"), meta["words"], meta["paragraphs"])
    return {
        "meta": meta,
        "steps": 0,
        "messages": [{"role": "system", "content": AGENT_PROMPT}, {"role": "user", "content": brief}],
    }


def agent(state, config):
    msg = chat(api_key(config), AGENT_MODEL, state["messages"], tools=tool_specs(state))
    out = {"role": "assistant", "content": msg.content or ""}
    if msg.tool_calls:
        out["tool_calls"] = [tc.model_dump(exclude_none=True) for tc in msg.tool_calls]
    return {"messages": [out], "steps": state.get("steps", 0) + 1}


def tools(state, config):
    current = dict(state)
    replies, evidence, patch = [], [], {}
    for call in state["messages"][-1].get("tool_calls", []):
        name = call["function"]["name"]
        try:
            args = json.loads(call["function"].get("arguments") or "{}")
        except json.JSONDecodeError:
            args = {}
        try:
            result, update = run_tool(name, args, current, api_key(config))
        except Exception as e:
            result, update = {"error": f"{type(e).__name__}: {e}"}, {}
        current.update(update)
        patch.update(update)
        replies.append({"role": "tool", "tool_call_id": call["id"], "content": json.dumps(result)[:6000]})
        evidence.append({"tool": name, "args": args, "result": result})
    return {"messages": replies, "evidence": evidence, **patch}


def route(state):
    last = state["messages"][-1]
    if last.get("tool_calls") and state.get("steps", 0) < MAX_STEPS:
        return "tools"
    return "judge"


def judge(state, config):
    text = state.get("text", "")
    if not text:
        return {"verdict": {"error": "There was no text to analyse. The page could not be read."}, "segments": []}
    notes = next((m["content"] for m in reversed(state["messages"]) if m["role"] == "assistant" and m.get("content")), "")
    payload = {
        "document": text[:6000],
        "word_count": state.get("meta", {}).get("words") or len(words(text)),
        "investigator_notes": notes,
        "evidence": state.get("evidence", []),
    }
    raw = chat_json(api_key(config), JUDGE_MODEL, [
        {"role": "system", "content": JUDGE_PROMPT},
        {"role": "user", "content": json.dumps(payload)[:30000]},
    ])
    return {"verdict": normalize(raw), "segments": segment_scores(text)}


def normalize(raw):
    verdict = raw.get("verdict") if raw.get("verdict") in {"likely_human", "mixed", "likely_ai"} else "mixed"
    try:
        prob = max(0, min(100, int(round(float(raw.get("ai_probability", 50))))))
    except (TypeError, ValueError):
        prob = 50
    return {
        "verdict": verdict,
        "ai_probability": prob,
        "confidence": raw.get("confidence") if raw.get("confidence") in {"low", "medium", "high"} else "low",
        "summary": raw.get("summary", ""),
        "key_signals": raw.get("key_signals", [])[:6],
        "copied_from_web": bool(raw.get("copied_from_web")),
        "caveats": raw.get("caveats", [])[:4],
        "recommendation": raw.get("recommendation", ""),
    }


def build_graph():
    g = StateGraph(State)
    g.add_node("plan", plan)
    g.add_node("agent", agent)
    g.add_node("tools", tools)
    g.add_node("judge", judge)
    g.add_edge(START, "plan")
    g.add_edge("plan", "agent")
    g.add_conditional_edges("agent", route, {"tools": "tools", "judge": "judge"})
    g.add_edge("tools", "agent")
    g.add_edge("judge", END)
    return g.compile()
