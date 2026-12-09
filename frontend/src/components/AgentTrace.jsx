import { useEffect, useRef, useState } from 'react'
import {
  AlertTriangle, BarChart3, Brain, ClipboardList, Gavel, Globe, Layers, Link2, Loader2, MessagesSquare,
  Fingerprint, SpellCheck, Wrench,
} from 'lucide-react'

const TOOL_META = {
  fetch_url: { label: 'Fetch web page', icon: Link2 },
  stylometry_scan: { label: 'Stylometry scan', icon: BarChart3 },
  phrase_scan: { label: 'AI phrase scan', icon: SpellCheck },
  segment_scan: { label: 'Paragraph scan', icon: Layers },
  second_opinion: { label: 'Second-opinion model', icon: MessagesSquare },
  web_source_check: { label: 'Web source check', icon: Globe },
  compare_with_reference: { label: 'Compare with author', icon: Fingerprint },
}

export function summarize(name, r) {
  if (!r) return ''
  if (r.error) return r.error
  switch (name) {
    case 'fetch_url':
      return `Fetched “${r.title || r.url}” · ${r.words} words`
    case 'stylometry_scan':
      return `Heuristic AI score ${r.heuristic_ai_score}/100 · sentence variation ${r.fingerprint?.sentence_len_cv}`
    case 'phrase_scan':
      return `${Object.keys(r.ai_vocabulary || {}).length} AI-typical words · ${r.ai_vocabulary_per_1000_words} per 1k words`
    case 'segment_scan':
      return `${r.paragraphs?.length} paragraphs · scores ${Math.min(...r.paragraphs.map((p) => p.score))}–${Math.max(...r.paragraphs.map((p) => p.score))}`
    case 'second_opinion':
      return `${r.model} estimates ${r.ai_probability ?? '?'}% AI (${r.verdict ?? 'n/a'})`
    case 'web_source_check':
      return r.found ? `Match found online · ${r.sources?.length || 0} source(s)` : `No published copy found (${r.engine || 'web'})`
    case 'compare_with_reference':
      return `Style similarity ${r.style_similarity}% · ${r.reading}`
    default:
      return ''
  }
}

export default function AgentTrace({ events, running }) {
  const bottom = useRef(null)
  useEffect(() => {
    if (running) bottom.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }, [events.length, running])

  const items = buildItems(events)

  return (
    <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Agent trace</h2>
          <p className="text-xs text-slate-400">Every decision and tool call, live</p>
        </div>
        {running && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-700">
            <span className="size-1.5 animate-pulse rounded-full bg-indigo-500" /> working
          </span>
        )}
      </div>
      <div className="max-h-[calc(100vh-11rem)] overflow-y-auto px-5 py-4">
        {!items.length && !running && (
          <div className="py-10 text-center text-sm text-slate-400">
            <ClipboardList className="mx-auto mb-2 size-6" />
            Run an investigation to watch the agent plan, call tools and reach a verdict.
          </div>
        )}
        <ol className="relative space-y-4 before:absolute before:left-[15px] before:top-2 before:bottom-2 before:w-px before:bg-slate-200">
          {items.map((item, i) => (
            <TraceItem key={i} item={item} />
          ))}
          {running && (
            <li className="relative flex items-center gap-3 pl-0 text-sm text-slate-400">
              <span className="z-10 grid size-8 place-items-center rounded-full border border-slate-200 bg-white">
                <Loader2 className="size-4 animate-spin" />
              </span>
              thinking…
            </li>
          )}
        </ol>
        <div ref={bottom} />
      </div>
    </div>
  )
}

function buildItems(events) {
  const items = []
  const pending = []
  for (const e of events) {
    if (e.type === 'tool_call') {
      const item = { kind: 'tool', name: e.name, args: e.args }
      pending.push(item)
      items.push(item)
    } else if (e.type === 'tool_result') {
      const match = pending.find((p) => p.name === e.name && !p.result)
      if (match) match.result = e.result
      else items.push({ kind: 'tool', name: e.name, args: e.args, result: e.result })
    } else if (['plan', 'thought', 'verdict', 'error'].includes(e.type)) {
      items.push({ kind: e.type, ...e })
    }
  }
  return items
}

function Dot({ icon: Icon, tone }) {
  return (
    <span className={`z-10 grid size-8 shrink-0 place-items-center rounded-full border bg-white ${tone}`}>
      <Icon className="size-4" />
    </span>
  )
}

function TraceItem({ item }) {
  const [open, setOpen] = useState(false)

  if (item.kind === 'plan') {
    const m = item.meta || {}
    return (
      <li className="trace-enter relative flex gap-3">
        <Dot icon={ClipboardList} tone="border-slate-200 text-slate-500" />
        <div className="pt-1 text-sm">
          <p className="font-medium text-slate-800">Brief prepared</p>
          <p className="text-xs text-slate-500">
            {m.words ? `${m.words} words · ${m.paragraphs} paragraphs` : 'URL only, text must be fetched'} · reference sample: {m.has_reference ? 'yes' : 'no'}
          </p>
        </div>
      </li>
    )
  }

  if (item.kind === 'thought') {
    return (
      <li className="trace-enter relative flex gap-3">
        <Dot icon={Brain} tone="border-violet-200 text-violet-600" />
        <div className="min-w-0 rounded-xl bg-violet-50/70 px-3.5 py-2.5 text-sm leading-relaxed text-slate-700">
          <p className="mb-0.5 text-[11px] font-semibold tracking-wide text-violet-600 uppercase">Agent reasoning · step {item.step}</p>
          <p className="whitespace-pre-wrap">{item.text.replace(/\*\*/g, "")}</p>
        </div>
      </li>
    )
  }

  if (item.kind === 'tool') {
    const meta = TOOL_META[item.name] || { label: item.name, icon: Wrench }
    const done = Boolean(item.result)
    const failed = item.result?.error
    return (
      <li className="trace-enter relative flex gap-3">
        <Dot icon={meta.icon} tone={failed ? 'border-rose-200 text-rose-500' : 'border-sky-200 text-sky-600'} />
        <div className="min-w-0 flex-1 pt-0.5 text-sm">
          <div className="flex items-center gap-2">
            <p className="font-medium text-slate-800">{meta.label}</p>
            <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-500">{item.name}</code>
            {!done && <Loader2 className="size-3.5 animate-spin text-slate-400" />}
          </div>
          {item.args && Object.keys(item.args).length > 0 && (
            <p className="mt-0.5 truncate text-xs text-slate-400">“{Object.values(item.args).join(', ')}”</p>
          )}
          {done && (
            <>
              <p className={`mt-1 text-[13px] ${failed ? 'text-rose-600' : 'text-slate-600'}`}>{summarize(item.name, item.result)}</p>
              <button type="button" onClick={() => setOpen((v) => !v)} className="mt-1 text-xs font-medium text-indigo-600 hover:underline">
                {open ? 'Hide raw output' : 'Show raw output'}
              </button>
              {open && (
                <pre className="mt-2 max-h-64 overflow-auto rounded-lg bg-slate-900 p-3 font-mono text-[11px] leading-relaxed text-slate-100">
                  {JSON.stringify(item.result, null, 2)}
                </pre>
              )}
            </>
          )}
        </div>
      </li>
    )
  }

  if (item.kind === 'verdict') {
    return (
      <li className="trace-enter relative flex gap-3">
        <Dot icon={Gavel} tone="border-emerald-200 text-emerald-600" />
        <div className="pt-1 text-sm">
          <p className="font-medium text-slate-800">Judge delivered the verdict</p>
          <p className="text-xs text-slate-500">Evidence weighed by a separate judge model</p>
        </div>
      </li>
    )
  }

  return (
    <li className="trace-enter relative flex gap-3">
      <Dot icon={AlertTriangle} tone="border-rose-200 text-rose-500" />
      <p className="pt-1.5 text-sm text-rose-600">{item.message}</p>
    </li>
  )
}
