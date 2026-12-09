# Veritas: Agentic AI Text Authenticity Investigator

**Course:** Agentic AI & Autonomous Intelligence, Final Project
**Live application:** {{FRONTEND_URL}}
**Source code:** {{REPO_URL}}

| Name | Roll number | Contribution |
| --- | --- | --- |
| _Your name_ | _Roll no._ | _Contribution_ |

---

## 1. Problem statement

Generative AI has made it easy to produce essays, assignments, reviews and articles in seconds. Teachers, editors and recruiters now regularly need to judge whether a piece of writing was really written by the person who submitted it.

Existing AI detectors mostly return a single percentage with no explanation. They are easy to over-trust, they give no hint about *which part* of a text looks generated, and they ignore context a human reviewer would use, such as how the same person usually writes or whether the text was simply copied from the web. A wrong accusation based on one opaque number can be unfair to a student.

**Goal:** build an autonomous agent that investigates a text the way a careful human analyst would. It should collect several independent pieces of evidence, cross-check them, and produce an explained, calibrated verdict that a person can review.

## 2. Objectives

1. Accept pasted text, a URL, and optionally a known writing sample of the author.
2. Let an LLM agent decide on its own which analysis tools to run, in which order, and when to stop.
3. Combine local statistical analysis, a second independent model, live web search and author-style comparison.
4. Show the agent's reasoning and every tool call live, so its behaviour is transparent.
5. Produce a structured verdict: AI likelihood, confidence, key signals for and against, caveats, a recommendation, and a per-paragraph heat map.
6. Deploy the application publicly without exposing any API key.

## 3. Solution overview

Veritas is a full-stack web application:

- **Frontend (React + Vite + Tailwind):** input panel, live agent trace, verdict card, paragraph heat map and history.
- **Backend (FastAPI):** validates input, runs the agent and streams every step to the browser using Server-Sent Events.
- **Agent (LangGraph):** a state graph with a planning node, a tool-calling agent node, a tool execution node and a judge node.
- **Models (Google Gemini):** Gemini 2.5 Flash for the agent, the judge and grounded web search; Gemini 2.5 Flash-Lite as an independent second opinion.

## 4. Agent architecture

![Architecture](architecture.svg)

The agent is a LangGraph `StateGraph` with four nodes:

| Node | Role |
| --- | --- |
| `plan` | Counts words and paragraphs, notes which inputs exist, writes the investigation brief and the system prompt. |
| `agent` | The LLM reasoning step. It sees the brief, the conversation so far and the tools available for this input, explains its next move and emits tool calls, or stops when it has enough evidence. |
| `tools` | Executes every tool call from the last agent message, adds results to the conversation and to the `evidence` list, and updates the document text if a URL was fetched. |
| `judge` | A separate LLM call that receives the document, the agent's notes and all raw evidence, weighs it with explicit rules and returns a strict JSON verdict. It also computes the paragraph heat map. |

**Edges:** `START → plan → agent`. A conditional edge after `agent` goes to `tools` if the model asked for tools and fewer than 8 steps were used, otherwise to `judge`. `tools → agent` closes the ReAct loop, and `judge → END`.

### Shared state

```python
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
```

`messages` and `evidence` use an `operator.add` reducer, so every node appends to them instead of overwriting them.

### Why a separate judge?

The investigating agent is optimised for *gathering* evidence. Letting the same model grade its own work tends to confirm its first impression. A separate judge prompt with explicit weighting rules (for example: stylometry is weak on its own, a mismatch with the author's own writing is strong, short texts lower confidence) gives a more calibrated, explainable result, and the JSON output is normalised in code before it reaches the UI.

## 5. Tools

| Tool | Type | What it does |
| --- | --- | --- |
| `fetch_url` | Web | Downloads a page, blocks private and loopback addresses, and extracts article text from `p`, `h1`–`h3`, `li` and `blockquote` tags. The extracted text becomes the document for every other tool. Only offered when the user gave a URL and no text. |
| `stylometry_scan` | Local Python | Computes sentence-length coefficient of variation (burstiness), moving-average type–token ratio, average word length, contractions, first-person usage, transitions, em-dashes and punctuation, then combines 7 weighted sub-signals into a 0–100 heuristic score. |
| `phrase_scan` | Local Python | Counts about 90 words and phrases that LLMs overuse ("delve", "tapestry", "plays a crucial role", "it is important to note"…) and sentence-opening transitions, per 1000 words. |
| `segment_scan` | Local Python | Scores each paragraph on its own and reports the spread, which reveals partly AI-written text. |
| `second_opinion` | LLM | Asks Gemini 2.5 Flash-Lite, a different model from the agent, for an independent probability with reasons. |
| `web_source_check` | LLM + Google Search | The agent chooses one distinctive sentence. Gemini with Google Search grounding checks whether it appears in a published page and returns sources. |
| `compare_with_reference` | Local Python | Builds a 10-feature style fingerprint for the document and for the author's reference sample, measures the scaled gap per feature and returns a similarity percentage and the largest differences. Only offered when a reference sample was provided. |

Tools are described to the model with JSON schemas (OpenAI function-calling format). The list of tools offered changes with the input, which is part of the agent's environment design.

## 6. Workflow

1. The user pastes text (or a URL) and, optionally, an earlier writing sample of the author, then clicks **Run investigation**.
2. The frontend sends `POST /api/investigate`. FastAPI validates the input (at least 40 words, at most 15,000 characters) and opens an SSE stream.
3. **plan** builds the brief: word count, paragraph count, whether a reference exists.
4. **agent** reasons and picks tools. A typical run:
   - "I'll start with cheap statistical checks" → `stylometry_scan`, `phrase_scan`
   - "Signals are strong but I should check whether only part is AI" → `segment_scan`
   - "Let me cross-check with an independent model" → `second_opinion`
   - "A reference sample is available, which is the strongest evidence" → `compare_with_reference`
   - "I have enough evidence" → plain-text summary, no tool call
5. **tools** runs each call and appends the result to the evidence. Steps 4–5 repeat up to 8 times.
6. **judge** weighs the evidence and returns the verdict JSON. Paragraph scores are attached.
7. Every node update is converted into an event (`plan`, `thought`, `tool_call`, `tool_result`, `verdict`) and streamed to the UI, which renders the trace live and then the verdict card and heat map.
8. The finished run is saved to browser history.

## 7. Decision-making

The agent's behaviour is guided by its system prompt but not hard-coded. It decides:

- **What to run first:** cheap local tools before LLM and web calls.
- **Whether to go deeper:** `segment_scan` only when the text has several paragraphs or the signals disagree.
- **Whether to search the web:** only when the text reads like published or encyclopedic content, and it picks the sentence to search.
- **Whether to use the reference:** always when it exists, because a mismatch with a person's own writing is the strongest evidence.
- **When to stop:** when the evidence is sufficient, with a hard limit of 8 steps to bound cost and latency.
- **What to do on failure:** if a tool returns an error (for example a page that cannot be read), the error is passed back to the model, which explains it and continues or stops.

Before each tool call, the agent writes a one- or two-sentence justification, which the UI shows as "Agent reasoning". This makes the decision process visible during the demo.

## 8. Frameworks, models and libraries

| Component | Choice | Why |
| --- | --- | --- |
| Agent orchestration | LangGraph 1.3 | Explicit, inspectable state graph; conditional edges; built-in streaming of node updates |
| LLM API | OpenAI Python SDK against Gemini's OpenAI-compatible endpoint | One client for tool calling and JSON output; easy to switch provider (Vercel AI Gateway is also supported) |
| Agent / judge model | `gemini-2.5-flash` | Fast, reliable function calling, free tier |
| Second-opinion model | `gemini-2.5-flash-lite` | Different, independent model for cross-checking |
| Web search | Gemini `google_search` grounding tool | Live web evidence with sources |
| API | FastAPI + StreamingResponse | Simple typed endpoints, SSE streaming |
| Frontend | React 19, Vite 8, Tailwind CSS 4, lucide-react | Fast development, responsive UI |
| Hosting | Vercel | Static frontend and Python Function backend, secrets in environment variables |

## 9. Results

The four built-in samples were run through the deployed agent:

{{RESULTS_TABLE}}

The agent picked a different set of tools depending on the input. It used `compare_with_reference` only when a reference was given and leaned on `segment_scan` for the mixed text, whose paragraph heat map clearly separates the human paragraphs from the AI-written ones.

## 10. Security and configuration

- No API key is stored in the repository. Keys are read from environment variables (`backend/.env` locally, Vercel environment variables in production), and `.env` files are git-ignored. `.env.example` documents every variable.
- `fetch_url` resolves the hostname and refuses private, loopback, link-local and reserved IP addresses to prevent server-side request forgery.
- Input size is capped (15,000 characters) and the agent is limited to 8 steps per investigation.

## 11. Limitations

- Detection is probabilistic. Formal human writing (legal, scientific) can look uniform, and AI text edited by a person can look human.
- Short texts (under about 150 words) give weak evidence.
- The heuristic thresholds were tuned by hand on sample texts, not trained on a large labelled dataset.
- The free Gemini tier has rate limits.

## 12. Future scope

- Train a lightweight classifier on a labelled corpus (for example HC3 or RAID) and add it as another tool.
- Token-level perplexity scoring with an open-source model.
- File upload (PDF / DOCX) and batch checking of a whole class's submissions.
- Long-term memory of each author's writing fingerprint.
- Multi-language support.

## 13. Conclusion

Veritas shows how an agentic design improves on a single-score AI detector. The LangGraph agent plans its own investigation, uses local statistics, a second model, the live web and the author's own writing as independent evidence, and a separate judge turns that evidence into a transparent, explained verdict. The live trace makes the agent's decisions visible, so a teacher or editor can see why the system reached its conclusion and decide for themselves.

## 14. References

- LangGraph documentation: https://langchain-ai.github.io/langgraph/
- Gemini API, OpenAI compatibility: https://ai.google.dev/gemini-api/docs/openai
- Gemini API, grounding with Google Search: https://ai.google.dev/gemini-api/docs/google-search
- FastAPI documentation: https://fastapi.tiangolo.com/
- Covington & McFall (2010), "Cutting the Gordian Knot: The Moving-Average Type–Token Ratio (MATTR)"
- Gehrmann et al. (2019), "GLTR: Statistical Detection and Visualization of Generated Text"
