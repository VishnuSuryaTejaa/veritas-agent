# Final Project Submission

**Project title:** Veritas: Agentic AI Text Authenticity Investigator

**Course:** Agentic AI & Autonomous Intelligence

**Submitted by:** Vishnu Surya Teja V, Roll No. 230200046 (individual project)

| Name | Roll number | Contribution |
| --- | --- | --- |
| Vishnu Surya Teja V | 230200046 | Individual project: idea, agent design (LangGraph), detection tools, FastAPI backend, React frontend, deployment and documentation |

## Links

| Item | Link |
| --- | --- |
| Live application | https://veritas-ai-agent.vercel.app |
| Backend API (health check) | https://veritas-agent-api.vercel.app/api/health |
| GitHub repository | https://github.com/VishnuSuryaTejaa/veritas-agent |
| Project documentation | [docs/Veritas_Project_Documentation.pdf](docs/Veritas_Project_Documentation.pdf) |
| Video demonstration | _add your video link_ |

## Contents of this submission

- `backend/` FastAPI + LangGraph agent (Python)
- `frontend/` React + Vite + Tailwind user interface
- `docs/` documentation (PDF and Markdown), architecture diagram, screenshots, video script
- `README.md` setup, configuration and run instructions

## Run locally

See `README.md`. In short:

1. `cd backend && python3 -m venv .venv && source .venv/bin/activate && pip install -r requirements.txt`
2. `cp .env.example .env` and set `GEMINI_API_KEY` (free key from https://aistudio.google.com/apikey)
3. `uvicorn main:app --port 8000`
4. In another terminal: `cd frontend && npm install && npm run dev`, then open http://localhost:5173

No API keys or credentials are included in this submission.
