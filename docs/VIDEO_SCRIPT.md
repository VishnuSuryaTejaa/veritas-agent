# Demo video script (about 7 minutes)

Record the screen with your voice (QuickTime → File → New Screen Recording on Mac, or OBS). Keep the live app open in one tab, the GitHub repo in another and VS Code with the project open.

| Time | Show on screen | Say (in your own words) |
| --- | --- | --- |
| 0:00–0:30 | Live app home page | Project title, your name and roll number. "Veritas is an agentic AI that investigates whether a text was written by a human or by AI." |
| 0:30–1:15 | README top / problem section | The problem: teachers and editors need to check authorship, but current detectors give one unexplained number. Our idea: an agent that investigates like an analyst and explains its verdict. |
| 1:15–2:15 | `docs/architecture.svg` | Walk through the architecture: React UI → FastAPI → LangGraph graph. Explain the four nodes `plan`, `agent`, `tools`, `judge`, the loop between agent and tools, the 8-step limit, and why the judge is a separate model. |
| 2:15–3:00 | VS Code: `backend/agent/graph.py`, then `tools.py` | Show `build_graph()` with its edges, the `route` function (the decision point), the tool JSON schemas, and that the tool list changes with the input (`tool_specs`). |
| 3:00–4:15 | App: click **AI essay** → Run | While it runs, read the purple "Agent reasoning" lines aloud. Point out that the agent chose the tools and the order itself. Open one "Show raw output". When the verdict appears, explain the gauge, confidence, key signals and caveats. |
| 4:15–5:00 | App: **Half AI, half human** → Run | Show that the agent calls `segment_scan`, and that the heat map shows the first paragraphs green and the last ones red: mixed authorship. |
| 5:00–5:45 | App: **Student vs past work** → Run | Explain the use case: a teacher pastes the student's older assignment. The agent decides to call `compare_with_reference`, and the low style similarity becomes strong evidence. |
| 5:45–6:15 | App: **From a URL** tab, paste a blog or news link | The agent first calls `fetch_url`, then analyses the extracted article. Mention the web source check, which searches DuckDuckGo and Wikipedia for a copied sentence. |
| 6:15–6:45 | Vercel env vars page or `.env.example` | Deployment on Vercel: frontend as a static site, backend as a Python function, and the API key is only in environment variables, never in GitHub. |
| 6:45–7:00 | App home page | Limitations (probabilistic, short texts, rate limits), future scope, thank you. |

Tips

- Each run takes about 60–75 seconds. The free Gemini key allows only a limited number of requests per day per model, so don't run the samples many times before recording. The app falls back to other models automatically, but plan for about 10–15 runs a day.
- The "Recent investigations" list replays old runs without calling the AI again. Use it to show a result a second time.
- Speak about *why* the agent chose each tool. That is what the evaluators want to hear for "decision-making process".
