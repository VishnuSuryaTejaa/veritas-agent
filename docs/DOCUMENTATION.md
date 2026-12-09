# Veritas: Agentic AI Text Authenticity Investigator

| Item | Details |
| --- | --- |
| Course | CDS405 Agentic AI & Autonomous Intelligence, Final Project |
| Student | Vishnu Surya Teja V (Roll No. 230200046) |
| Live application | <https://veritas-ai-agent.vercel.app> |
| Source code | <https://github.com/VishnuSuryaTejaa/veritas-agent> |
| Backend API (health check) | <https://veritas-agent-api.vercel.app/api/health> |
| Demo video | `Veritas_Demo_Final.mp4`, included in the submission ZIP |

| Name | Roll number | Contribution |
| --- | --- | --- |
| Vishnu Surya Teja V | 230200046 | Individual project: idea, agent design (LangGraph), detection tools, FastAPI backend, React frontend, deployment and documentation |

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
- **Models (Google):** Gemini 3.5 Flash-Lite for the agent, Gemini 3.5 Flash for the judge and Gemma 4 31B as an independent second opinion, with an automatic fallback chain when a model's free quota runs out.
- **Web search:** DuckDuckGo, with the Wikipedia search API as fallback (neither needs a key).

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
| `second_opinion` | LLM | Asks Gemma 4 31B, a different model family from the agent, for an independent probability with reasons. |
| `web_source_check` | Web search | The agent chooses one distinctive sentence. The tool runs an exact-phrase search on DuckDuckGo (falling back to the Wikipedia search API), then compares 4-word shingles of the sentence with each result snippet. An overlap of 40% or more counts as a published copy, and the matching sources are returned. |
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
| Agent model | `gemini-3.5-flash-lite` | Fast, reliable function calling, larger free quota |
| Judge model | `gemini-3.5-flash` | Stronger reasoning for the one call that decides the verdict |
| Second-opinion model | `gemma-4-31b-it` | Different model family, so its opinion is independent |
| Fallback chain | `gemini-flash-lite-latest`, `gemini-3.1-flash-lite`, `gemma-4-31b-it`, `gemma-4-26b-a4b-it` | Each model has its own free quota; a rate-limited call moves to the next one |
| Web search | DuckDuckGo HTML search + Wikipedia API | Live web evidence without an API key |
| API | FastAPI + StreamingResponse | Simple typed endpoints, SSE streaming |
| Frontend | React 19, Vite 8, Tailwind CSS 4, lucide-react | Fast development, responsive UI |
| Hosting | Vercel | Static frontend and Python Function backend, secrets in environment variables |

## 9. Course concepts applied (CDS405)

I planned Veritas around the five units of CDS405, so every main idea from the course is used somewhere in the code. This table is also my map for the viva.

| Unit | Concept from the course | Where it is in Veritas |
| --- | --- | --- |
| 1 | Agent architecture: planner, reasoning engine, memory, environment | `plan` node = planner, `agent` node on Gemini = reasoning engine, LangGraph `State` = memory, the text, URL and web = environment (`graph.py`) |
| 1 | Goal-based agent | The goal is a verdict on authorship. The agent keeps picking tools until it has enough evidence for that goal, then stops |
| 1 | Agent lifecycle: perceive, plan, act, observe, decide | `plan` reads the input, `agent` picks tools, `tools` runs them, results go back to `agent`, `judge` decides |
| 1 | Prompt engineering: system prompt, role prompting, prompt chaining | `AGENT_PROMPT` gives the role of a forensic analyst and `JUDGE_PROMPT` the role of a judge; plan → agent → judge is a prompt chain (`prompts.py`) |
| 1 | LLM limitations: hallucination, context window, latency | The judge decides only from tool evidence with numbers (grounding); input capped at 15,000 characters; 30 s timeout per model with a fallback chain (`llm.py`) |
| 2 | LLM families | Gemini 3.5 Flash-Lite as the agent, Gemini 3.5 Flash as the judge, Gemma 4 (an open model from a different family) as the second opinion |
| 2 | Similarity measures | `compare_with_reference` turns both texts into a style vector (sentence variation, vocabulary, contractions, first person, transitions) and converts the scaled distance into a similarity score |
| 2 | Retrieval and grounding (RAG idea) | `web_source_check` retrieves search results (DuckDuckGo, Wikipedia as fallback) and compares 4-word shingles, so "copied" is grounded in real sources |
| 2 | Short-term vs long-term memory, context management | Short-term: `messages` and `evidence` in the graph state with an `operator.add` reducer (buffer memory). Long-term: past investigations kept in the browser. Context: the judge gets a compact brief and the evidence, not raw HTML |
| 3 | Function calling and tool integration | Seven tools described with JSON schemas (`tool_specs`); the model can call several in one turn (`tools.py`) |
| 3 | LangGraph stateful workflow | `StateGraph` with a conditional edge (`route`) and an agent ⇄ tools loop |
| 3 | ReAct and Plan-and-Execute | The agent writes a reason, calls tools (act), reads the results (observe) and repeats; the plan node runs before the loop |
| 3 | API integration: REST, FastAPI, JSON | `POST /api/investigate` and `GET /api/health`, with Server-Sent Events for live steps (`main.py`) |
| 4 | Chain-of-thought | The agent must explain why before each tool call; this shows as "Agent reasoning" in the trace |
| 4 | Reflection and feedback loop | The judge is a separate model that re-checks the investigator's evidence, weighs signals and lists caveats |
| 4 | Task decomposition | The document is split into paragraphs and each one is scored (`segment_scan`), which is how mixed authorship is found |
| 4 | Multi-agent collaboration (hierarchical, debate, blackboard) | Three model roles: investigator, second opinion and judge. They share evidence through the graph state like a blackboard, and the judge settles disagreements |
| 4 | Orchestration and scheduling | LangGraph controls the order; `MAX_STEPS = 8` and a recursion limit stop endless loops |
| 5 | Prompt injection and AI security | The document is wrapped in `<<< >>>` and both prompts say to ignore instructions inside it; `fetch_url` blocks private and local addresses (SSRF) |
| 5 | Guardrails and validation | At least 40 words, at most 15,000 characters; the judge's JSON is parsed and normalised (`normalize()`), with probability clamped to 0–100 and only allowed verdict labels |
| 5 | Agent monitoring and observability | Every thought, tool call and result is streamed and shown in the Agent trace panel, with the raw tool output |
| 5 | Evaluation metrics | Four labelled test samples with expected vs actual verdicts (section 10) |
| 5 | Explainable AI | Key signals with numbers, a paragraph heat map, caveats and a recommendation |
| 5 | Responsible AI | Results are framed as evidence, not proof; the recommendation is to talk to the student, not to punish |

## 10. Results

The four built-in samples were run through the deployed agent:

| Sample | Tools the agent chose | Verdict | AI likelihood | Confidence | Paragraph scores |
| --- | --- | --- | --- | --- | --- |
| Human blog post | stylometry, phrases, segments, second opinion | likely human | 8% | high | 15, 15, 0 |
| AI essay | stylometry, phrases, segments, second opinion | likely AI | 98% | high | 65, 86, 79, 79 |
| Half AI, half human | stylometry, phrases, segments, second opinion | mixed | 75% | high | **23, 23**, 86, 79 |
| AI essay + student's past work as reference | stylometry, phrases, **compare_with_reference**, segments, second opinion | likely AI | 98% | high | 65, 86, 79, 79 |

Each run took about 55–75 seconds on the free tier. All four verdicts were correct.

### Screenshots

![Agent trace](screenshots/agent-trace.jpg)

*The live agent trace: the agent explains its plan, then calls stylometry, phrase and paragraph scans in one step.*

![Verdict](screenshots/verdict.jpg)

*The verdict for the mixed sample: AI likelihood, confidence, evidence tiles, key signals, a recommendation and caveats.*

![Heat map](screenshots/heatmap.jpg)

*The paragraph heat map separates the two human paragraphs (green) from the two AI-written ones (red).*

The agent picked a different set of tools depending on the input. It used `compare_with_reference` only when a reference was given and leaned on `segment_scan` for the mixed text, whose paragraph heat map clearly separates the human paragraphs from the AI-written ones.

## 11. Security and configuration

- No API key is stored in the repository. Keys are read from environment variables (`backend/.env` locally, Vercel environment variables in production), and `.env` files are git-ignored. `.env.example` documents every variable.
- `fetch_url` resolves the hostname and refuses private, loopback, link-local and reserved IP addresses to prevent server-side request forgery.
- Input size is capped (15,000 characters) and the agent is limited to 8 steps per investigation.

## 12. Limitations

- Detection is probabilistic. Formal human writing (legal, scientific) can look uniform, and AI text edited by a person can look human.
- Short texts (under about 150 words) give weak evidence.
- The heuristic thresholds were tuned by hand on sample texts, not trained on a large labelled dataset.
- The free Gemini tier has small daily limits per model (20 requests a day for `gemini-3.5-flash`). The fallback chain keeps the app working, but heavy use can still exhaust every model for the day.
- DuckDuckGo sometimes throttles automated searches; the tool then searches Wikipedia only.

## 13. Future scope

- Train a lightweight classifier on a labelled corpus (for example HC3 or RAID) and add it as another tool.
- Token-level perplexity scoring with an open-source model.
- File upload (PDF / DOCX) and batch checking of a whole class's submissions.
- Long-term memory of each author's writing fingerprint.
- Multi-language support.

## 14. Conclusion

Veritas shows how an agentic design improves on a single-score AI detector. The LangGraph agent plans its own investigation, uses local statistics, a second model, the live web and the author's own writing as independent evidence, and a separate judge turns that evidence into a transparent, explained verdict. The live trace makes the agent's decisions visible, so a teacher or editor can see why the system reached its conclusion and decide for themselves.

## 15. References

- LangGraph documentation: https://langchain-ai.github.io/langgraph/
- Gemini API, OpenAI compatibility: https://ai.google.dev/gemini-api/docs/openai
- Gemini API rate limits: https://ai.google.dev/gemini-api/docs/rate-limits
- MediaWiki search API: https://www.mediawiki.org/wiki/API:Search
- FastAPI documentation: https://fastapi.tiangolo.com/
- Covington & McFall (2010), "Cutting the Gordian Knot: The Moving-Average Type–Token Ratio (MATTR)"
- Gehrmann et al. (2019), "GLTR: Statistical Detection and Visualization of Generated Text"
