function tone(score) {
  if (score >= 65) return { box: 'border-rose-300 bg-rose-50/70', badge: 'bg-rose-600' }
  if (score >= 40) return { box: 'border-amber-300 bg-amber-50/70', badge: 'bg-amber-500' }
  return { box: 'border-emerald-300 bg-emerald-50/60', badge: 'bg-emerald-600' }
}

export default function SegmentMap({ segments }) {
  if (!segments?.length) return null
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">Paragraph heat map</h3>
          <p className="text-xs text-slate-400">Stylometric AI-likeness of each paragraph on its own</p>
        </div>
        <div className="flex gap-3 text-xs text-slate-500">
          <Legend className="bg-emerald-500" label="human-like" />
          <Legend className="bg-amber-400" label="unclear" />
          <Legend className="bg-rose-500" label="AI-like" />
        </div>
      </div>
      <div className="mt-4 space-y-2.5">
        {segments.map((s) => {
          const t = tone(s.score)
          return (
            <div key={s.index} className={`relative rounded-lg border-l-4 py-2.5 pr-14 pl-3.5 text-sm leading-relaxed text-slate-700 ${t.box}`}>
              {s.text}
              <span className={`absolute top-2.5 right-2.5 rounded-md px-1.5 py-0.5 text-xs font-semibold text-white ${t.badge}`}>{s.score}</span>
            </div>
          )
        })}
      </div>
    </section>
  )
}

function Legend({ className, label }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className={`size-2.5 rounded-sm ${className}`} />
      {label}
    </span>
  )
}
