import html
import ipaddress
import re
import socket
from html.parser import HTMLParser
from statistics import mean
from urllib.parse import parse_qs, unquote, urlparse

import httpx

from .llm import SECOND_MODEL, chat_json
from .text_utils import (
    ai_likeness, clamp, fingerprint, phrase_hits, segment_scores, transition_hits, words,
)


def spec(name, description, properties=None, required=None):
    return {
        "type": "function",
        "function": {
            "name": name,
            "description": description,
            "parameters": {"type": "object", "properties": properties or {}, "required": required or []},
        },
    }


FETCH_URL = spec(
    "fetch_url",
    "Download the web page the user gave and extract its readable article text. It becomes the document for every other tool.",
    {"url": {"type": "string"}},
    ["url"],
)
STYLOMETRY = spec(
    "stylometry_scan",
    "Measure writing-style statistics of the whole document: sentence-length variation (burstiness), lexical diversity, contractions, punctuation and voice. Returns a heuristic AI-likeness score from 0 to 100.",
)
PHRASES = spec(
    "phrase_scan",
    "Find vocabulary and stock transitions that large language models overuse, with counts and density per 1000 words.",
)
SEGMENTS = spec(
    "segment_scan",
    "Score every paragraph on its own to locate which parts look machine-written. Use when the text is long or might be partly AI and partly human.",
)
SECOND_OPINION = spec(
    "second_opinion",
    "Ask an independent language model from a different provider whether the document is AI-generated. Use it to cross-check the statistical signals.",
)
WEB_CHECK = spec(
    "web_source_check",
    "Search the web (DuckDuckGo, with Wikipedia as fallback) for one distinctive sentence from the document to find out if it was copied from a published source.",
    {"sentence": {"type": "string", "description": "One distinctive sentence copied exactly from the document"}},
    ["sentence"],
)
REFERENCE = spec(
    "compare_with_reference",
    "Compare the style fingerprint of the document with a known writing sample of the claimed author.",
)


def tool_specs(state):
    tools = []
    if state.get("url") and not state.get("text"):
        tools.append(FETCH_URL)
    tools += [STYLOMETRY, PHRASES, SEGMENTS, SECOND_OPINION, WEB_CHECK]
    if state.get("reference"):
        tools.append(REFERENCE)
    return tools


class ArticleParser(HTMLParser):
    SKIP = {"script", "style", "nav", "footer", "header", "aside", "form", "noscript", "svg"}
    KEEP = {"p", "h1", "h2", "h3", "li", "blockquote"}

    def __init__(self):
        super().__init__()
        self.blocks = []
        self.title = ""
        self.skip = 0
        self.buf = None
        self.in_title = False

    def handle_starttag(self, tag, attrs):
        if tag in self.SKIP:
            self.skip += 1
        elif tag == "title":
            self.in_title = True
        elif tag in self.KEEP and not self.skip:
            self.buf = []

    def handle_endtag(self, tag):
        if tag in self.SKIP and self.skip:
            self.skip -= 1
        elif tag == "title":
            self.in_title = False
        elif tag in self.KEEP and self.buf is not None:
            line = " ".join("".join(self.buf).split())
            if len(line.split()) >= 6:
                self.blocks.append(line)
            self.buf = None

    def handle_data(self, data):
        if self.in_title:
            self.title += data.strip()
        elif self.buf is not None and not self.skip:
            self.buf.append(data)


def is_public(host):
    try:
        for info in socket.getaddrinfo(host, None):
            ip = ipaddress.ip_address(info[4][0])
            if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved:
                return False
        return True
    except (socket.gaierror, ValueError):
        return False


def fetch_url(url):
    if not url.startswith(("http://", "https://")):
        url = "https://" + url
    host = urlparse(url).hostname or ""
    if not is_public(host):
        return {"error": "URL is not reachable or points to a private address"}, {}
    res = httpx.get(url, timeout=12, follow_redirects=True, headers={"User-Agent": "Mozilla/5.0 (VeritasAgent/1.0)"})
    res.raise_for_status()
    parser = ArticleParser()
    parser.feed(res.text)
    text = "\n\n".join(parser.blocks)[:15000]
    if len(words(text)) < 40:
        return {"error": "Could not extract enough article text from this page", "title": parser.title}, {}
    return {
        "url": str(res.url),
        "title": parser.title[:150],
        "words": len(words(text)),
        "preview": text[:280],
    }, {"text": text}


def stylometry_scan(text):
    fp = fingerprint(text)
    score, parts = ai_likeness(fp)
    return {"heuristic_ai_score": score, "signal_strengths": parts, "fingerprint": fp}


def phrase_scan(text):
    hits = phrase_hits(text)
    trans = transition_hits(text)
    n = max(len(words(text)), 1)
    return {
        "ai_vocabulary": dict(sorted(hits.items(), key=lambda x: -x[1])[:15]),
        "ai_vocabulary_per_1000_words": round(sum(hits.values()) * 1000 / n, 2),
        "sentence_opening_transitions": trans,
        "transitions_per_1000_words": round(sum(trans.values()) * 1000 / n, 2),
    }


def segment_scan(text):
    segs = segment_scores(text)
    scores = [s["score"] for s in segs]
    return {
        "paragraphs": [{"index": s["index"], "words": s["words"], "score": s["score"], "starts_with": s["text"][:70]} for s in segs],
        "spread": max(scores) - min(scores) if scores else 0,
        "mean_score": round(mean(scores)) if scores else 0,
    }


def second_opinion(text, key):
    system = (
        "You are an expert at telling AI-generated writing from human writing. "
        "Judge the text the user sends. Reply only with JSON: "
        '{"ai_probability": <0-100>, "verdict": "human" | "mixed" | "ai", "reasons": [<up to 4 short strings>]}'
    )
    data = chat_json(key, SECOND_MODEL, [{"role": "system", "content": system}, {"role": "user", "content": text[:9000]}])
    return {"model": SECOND_MODEL, **data}


UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Safari/537.36"


def strip_tags(s):
    return html.unescape(re.sub(r"<.*?>", "", s)).strip()


def search_web(query):
    res = httpx.post("https://html.duckduckgo.com/html/", data={"q": query}, headers={"User-Agent": UA}, timeout=15, follow_redirects=True)
    if res.status_code != 200:
        return []
    links = re.findall(r'<a[^>]+class="result__a"[^>]+href="([^"]+)"[^>]*>(.*?)</a>', res.text, re.S)
    snippets = re.findall(r'<a[^>]+class="result__snippet"[^>]*>(.*?)</a>', res.text, re.S)
    results = []
    for (href, title), snippet in zip(links, snippets):
        if "uddg=" in href:
            href = unquote(parse_qs(urlparse(href).query)["uddg"][0])
        results.append({"title": strip_tags(title), "url": href, "snippet": strip_tags(snippet)})
    return results


def search_wikipedia(query):
    res = httpx.get(
        "https://en.wikipedia.org/w/api.php",
        params={"action": "query", "list": "search", "srsearch": query, "srlimit": 5, "format": "json"},
        headers={"User-Agent": "VeritasAgent/1.0 (student project)"},
        timeout=15,
    )
    res.raise_for_status()
    return [
        {"title": r["title"], "url": "https://en.wikipedia.org/wiki/" + r["title"].replace(" ", "_"), "snippet": strip_tags(r["snippet"])}
        for r in res.json().get("query", {}).get("search", [])
    ]


def shingles(text, n=4):
    ws = words(text)
    return {tuple(ws[i:i + n]) for i in range(len(ws) - n + 1)}


def web_source_check(sentence):
    sentence = sentence.strip()[:300]
    engine = "duckduckgo"
    try:
        results = search_web(f'"{sentence}"') or search_web(sentence)
    except httpx.HTTPError:
        results = []
    if not results:
        engine = "wikipedia"
        results = search_wikipedia(f'"{sentence}"') or search_wikipedia(sentence)
    target = shingles(sentence)
    matches = []
    for r in results[:8]:
        overlap = len(target & shingles(r["snippet"])) / max(len(target), 1)
        if overlap >= 0.4:
            matches.append({"title": r["title"], "url": r["url"], "overlap": round(overlap, 2)})
    return {"query": sentence, "engine": engine, "found": bool(matches), "sources": matches[:3], "results_checked": len(results)}


FEATURE_SCALE = {
    "avg_sentence_len": 10,
    "sentence_len_cv": 0.25,
    "lexical_diversity": 0.1,
    "avg_word_len": 0.6,
    "contractions_per_k": 8,
    "first_person_per_k": 15,
    "ai_phrases_per_k": 6,
    "transitions_per_k": 5,
    "em_dash_per_k": 4,
    "comma_per_sentence": 0.8,
}


def compare_with_reference(text, reference):
    doc, ref = fingerprint(text), fingerprint(reference)
    if ref["words"] < 60:
        return {"error": "Reference sample is too short (needs at least 60 words)"}
    diffs = []
    for feature, scale in FEATURE_SCALE.items():
        gap = min(abs(doc[feature] - ref[feature]) / scale, 2)
        diffs.append({"feature": feature, "document": doc[feature], "reference": ref[feature], "gap": round(gap, 2)})
    distance = mean(d["gap"] for d in diffs)
    similarity = round(clamp(1 - distance / 1.2) * 100)
    return {
        "style_similarity": similarity,
        "reference_words": ref["words"],
        "largest_differences": sorted(diffs, key=lambda d: -d["gap"])[:4],
        "reading": "consistent with the author" if similarity >= 65 else "partly consistent" if similarity >= 45 else "inconsistent with the author",
    }


def run_tool(name, args, state, key):
    text = state.get("text", "")
    if name == "fetch_url":
        return fetch_url(args.get("url") or state.get("url", ""))
    if not text:
        return {"error": "No document text available yet"}, {}
    if name == "stylometry_scan":
        return stylometry_scan(text), {}
    if name == "phrase_scan":
        return phrase_scan(text), {}
    if name == "segment_scan":
        return segment_scan(text), {}
    if name == "second_opinion":
        return second_opinion(text, key), {}
    if name == "web_source_check":
        return web_source_check(args.get("sentence") or text[:200]), {}
    if name == "compare_with_reference":
        return compare_with_reference(text, state.get("reference", "")), {}
    return {"error": f"Unknown tool {name}"}, {}
