import { useEffect, useRef, useState } from 'react'
import { History, ShieldCheck, Trash2 } from 'lucide-react'
import InputPanel from './components/InputPanel'
import AgentTrace from './components/AgentTrace'
import VerdictCard from './components/VerdictCard'
import SegmentMap from './components/SegmentMap'
import { getHealth, investigate } from './lib/api'
import { clearHistory, loadHistory, saveRun } from './lib/history'

const STAGES = ['Plan', 'Choose tools', 'Gather evidence', 'Cross-check', 'Judge']

export default function App() {
  const [events, setEvents] = useState([])
  const [running, setRunning] = useState(false)
  const [error, setError] = useState('')
  const [health, setHealth] = useState(null)
  const [history, setHistory] = useState(loadHistory)
  const controller = useRef(null)

  useEffect(() => {
    getHealth().then(setHealth).catch(() => setHealth({ status: 'offline' }))
  }, [])

  const verdictEvent = events.find((e) => e.type === 'verdict')
  const evidence = events.filter((e) => e.type === 'tool_result')

  async function run(payload) {
    controller.current?.abort()
    controller.current = new AbortController()
    setEvents([])
    setError('')
    setRunning(true)
    const collected = []
    try {
      await investigate(
        payload,
        (event) => {
          collected.push(event)
          setEvents((prev) => [...prev, event])
        },
        controller.current.signal,
      )
      const verdict = collected.find((e) => e.type === 'verdict')
      if (verdict && !verdict.verdict.error) {
        const preview = (payload.text || payload.url).slice(0, 90)
        setHistory(saveRun({ id: Date.now(), at: new Date().toISOString(), preview, events: collected }))
      }
    } catch (e) {
      if (e.name !== 'AbortError') setError(e.message)
    } finally {
      setRunning(false)
    }
  }

  function stop() {
    controller.current?.abort()
    setRunning(false)
  }

  return (
    <div className="min-h-screen">
      <header className="border-b border-slate-200 bg-white/80 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-3.5">
          <div className="flex items-center gap-3">
            <span className="grid size-9 place-items-center rounded-xl bg-indigo-600 text-white">
              <ShieldCheck className="size-5" />
            </span>
            <div>
              <h1 className="text-[17px] leading-tight font-bold text-slate-900">Veritas</h1>
              <p className="text-xs text-slate-500">Agentic AI text authenticity investigator</p>
            </div>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <span className={`size-2 rounded-full ${health?.status === 'ok' ? 'bg-emerald-500' : health ? 'bg-rose-500' : 'bg-slate-300'}`} />
            <span className="hidden text-slate-500 sm:inline">
              {health?.status === 'ok' ? `Agent: ${health.models.agent} · Judge: ${health.models.judge}` : health ? 'API offline' : 'Connecting…'}
            </span>
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-7xl gap-6 px-5 py-6 lg:grid-cols-[minmax(0,1fr)_400px]">
        <div className="min-w-0 space-y-6">
          <section>
            <h2 className="text-2xl font-bold tracking-tight text-slate-900">Was this written by a person or by AI?</h2>
            <p className="mt-1.5 max-w-2xl text-[15px] text-slate-600">
              Veritas does not stop at one score. It plans an investigation, picks its own tools, gathers
              independent evidence and lets a separate judge model explain the verdict.
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
              {STAGES.map((s, i) => (
                <span key={s} className="flex items-center gap-1.5">
                  <span className="rounded-full bg-white px-2.5 py-1 font-medium ring-1 ring-slate-200">
                    {i + 1}. {s}
                  </span>
                  {i < STAGES.length - 1 && <span className="text-slate-300">→</span>}
                </span>
              ))}
            </div>
          </section>

          <InputPanel running={running} onRun={run} onStop={stop} />

          {error && <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>}

          {verdictEvent && (
            <>
              <VerdictCard verdict={verdictEvent.verdict} evidence={evidence} />
              <SegmentMap segments={verdictEvent.segments} />
            </>
          )}

          {history.length > 0 && (
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <History className="size-4 text-slate-400" /> Recent investigations
                </h3>
                <button type="button" onClick={() => setHistory(clearHistory())} className="flex items-center gap-1 text-xs text-slate-400 hover:text-rose-600">
                  <Trash2 className="size-3.5" /> Clear
                </button>
              </div>
              <ul className="mt-3 divide-y divide-slate-100">
                {history.map((h) => {
                  const v = h.events.find((e) => e.type === 'verdict')?.verdict
                  return (
                    <li key={h.id}>
                      <button
                        type="button"
                        disabled={running}
                        onClick={() => setEvents(h.events)}
                        className="flex w-full items-center justify-between gap-4 py-2.5 text-left text-sm hover:text-indigo-700"
                      >
                        <span className="truncate text-slate-600">{h.preview}…</span>
                        <span className="shrink-0 text-xs text-slate-400">
                          {v?.ai_probability}% AI · {new Date(h.at).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            </section>
          )}
        </div>

        <aside className="lg:sticky lg:top-6 lg:self-start">
          <AgentTrace events={events} running={running} />
        </aside>
      </main>

      <footer className="mx-auto max-w-7xl px-5 pb-8 text-xs text-slate-400">
        Veritas · LangGraph agent with FastAPI and React · results are probabilistic and should be reviewed by a person.
      </footer>
    </div>
  )
}
