import { AlertTriangle, ArrowDownRight, ArrowUpRight, Copy, Info, Lightbulb } from 'lucide-react'

const VERDICTS = {
  likely_ai: { label: 'Likely AI-generated', color: '#e11d48', pill: 'bg-rose-50 text-rose-700 ring-rose-200' },
  mixed: { label: 'Mixed authorship', color: '#d97706', pill: 'bg-amber-50 text-amber-700 ring-amber-200' },
  likely_human: { label: 'Likely human-written', color: '#059669', pill: 'bg-emerald-50 text-emerald-700 ring-emerald-200' },
}

export default function VerdictCard({ verdict, evidence }) {
  if (verdict.error) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-700">{verdict.error}</div>
    )
  }
  const v = VERDICTS[verdict.verdict] || VERDICTS.mixed
  const tiles = evidenceTiles(evidence)

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex flex-col gap-6 sm:flex-row sm:items-center">
        <Gauge value={verdict.ai_probability} color={v.color} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`rounded-full px-3 py-1 text-sm font-semibold ring-1 ${v.pill}`}>{v.label}</span>
            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600 capitalize">
              {verdict.confidence} confidence
            </span>
            {verdict.copied_from_web && (
              <span className="inline-flex items-center gap-1 rounded-full bg-orange-50 px-2.5 py-1 text-xs font-medium text-orange-700 ring-1 ring-orange-200">
                <Copy className="size-3" /> Found online
              </span>
            )}
          </div>
          <p className="mt-3 text-[15px] leading-relaxed text-slate-700">{verdict.summary}</p>
        </div>
      </div>

      {tiles.length > 0 && (
        <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">
          {tiles.map((t) => (
            <div key={t.label} className="rounded-xl border border-slate-100 bg-slate-50 px-3.5 py-3">
              <p className="text-[11px] font-medium tracking-wide text-slate-500 uppercase">{t.label}</p>
              <p className="mt-1 text-xl font-semibold text-slate-900">{t.value}</p>
              <p className="text-xs text-slate-400">{t.hint}</p>
            </div>
          ))}
        </div>
      )}

      {verdict.key_signals?.length > 0 && (
        <div className="mt-6">
          <h3 className="text-sm font-semibold text-slate-900">Key signals</h3>
          <ul className="mt-2 divide-y divide-slate-100">
            {verdict.key_signals.map((s, i) => {
              const ai = s.points_to === 'ai'
              const Arrow = ai ? ArrowUpRight : ArrowDownRight
              return (
                <li key={i} className="flex gap-3 py-2.5">
                  <span className={`mt-0.5 grid size-6 shrink-0 place-items-center rounded-md ${ai ? 'bg-rose-50 text-rose-600' : 'bg-emerald-50 text-emerald-600'}`}>
                    <Arrow className="size-4" />
                  </span>
                  <div className="text-sm">
                    <p className="font-medium text-slate-800">
                      {s.signal}
                      <span className="ml-2 text-xs font-normal text-slate-400">
                        {s.strength} · points to {ai ? 'AI' : 'human'}
                      </span>
                    </p>
                    <p className="text-slate-600">{s.detail}</p>
                  </div>
                </li>
              )
            })}
          </ul>
        </div>
      )}

      <div className="mt-5 grid gap-3 md:grid-cols-2">
        {verdict.recommendation && (
          <div className="flex gap-2.5 rounded-xl bg-indigo-50 p-3.5 text-sm text-indigo-900">
            <Lightbulb className="mt-0.5 size-4 shrink-0" />
            <p>{verdict.recommendation}</p>
          </div>
        )}
        {verdict.caveats?.length > 0 && (
          <div className="flex gap-2.5 rounded-xl bg-slate-50 p-3.5 text-sm text-slate-600">
            <Info className="mt-0.5 size-4 shrink-0" />
            <ul className="space-y-1">
              {verdict.caveats.map((c, i) => (
                <li key={i}>{c}</li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <p className="mt-4 flex items-center gap-1.5 text-xs text-slate-400">
        <AlertTriangle className="size-3.5" />
        AI detection is probabilistic. Treat this as evidence for a conversation, not as proof.
      </p>
    </section>
  )
}

function Gauge({ value, color }) {
  const r = 52
  const c = 2 * Math.PI * r
  return (
    <div className="relative mx-auto size-36 shrink-0 sm:mx-0">
      <svg viewBox="0 0 120 120" className="size-full -rotate-90">
        <circle cx="60" cy="60" r={r} fill="none" stroke="#f1f5f9" strokeWidth="10" />
        <circle
          cx="60"
          cy="60"
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c - (c * value) / 100}
          style={{ transition: 'stroke-dashoffset 0.8s ease' }}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">
        <div>
          <p className="text-3xl font-bold text-slate-900">{value}%</p>
          <p className="text-[11px] font-medium text-slate-400 uppercase">AI likelihood</p>
        </div>
      </div>
    </div>
  )
}

function evidenceTiles(evidence) {
  const tiles = []
  const get = (name) => evidence.find((e) => e.name === name && !e.result?.error)?.result
  const stylo = get('stylometry_scan')
  if (stylo) tiles.push({ label: 'Heuristic score', value: `${stylo.heuristic_ai_score}/100`, hint: 'stylometry' })
  const second = get('second_opinion')
  if (second && second.ai_probability != null) tiles.push({ label: 'Second opinion', value: `${second.ai_probability}%`, hint: second.model })
  const ref = get('compare_with_reference')
  if (ref) tiles.push({ label: 'Matches author', value: `${ref.style_similarity}%`, hint: ref.reading })
  const web = get('web_source_check')
  if (web) tiles.push({ label: 'Web copy', value: web.found ? 'Found' : 'None', hint: web.found ? web.sources?.[0]?.title || 'see trace' : 'no published match' })
  const phrases = get('phrase_scan')
  if (phrases && tiles.length < 4) tiles.push({ label: 'AI vocabulary', value: phrases.ai_vocabulary_per_1000_words, hint: 'hits per 1k words' })
  return tiles.slice(0, 4)
}
