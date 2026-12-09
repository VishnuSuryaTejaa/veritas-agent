import { useState } from 'react'
import { ChevronDown, FileText, Link2, Loader2, ScanSearch, Square, UserPen } from 'lucide-react'
import { SAMPLES } from '../lib/samples'

const countWords = (s) => (s.match(/[A-Za-z][A-Za-z'’-]*/g) || []).length

export default function InputPanel({ running, onRun, onStop }) {
  const [mode, setMode] = useState('text')
  const [text, setText] = useState('')
  const [url, setUrl] = useState('')
  const [reference, setReference] = useState('')
  const [showRef, setShowRef] = useState(false)

  const words = countWords(text)
  const refWords = countWords(reference)
  const canRun = mode === 'text' ? words >= 40 : url.trim().length > 4

  function loadSample(sample) {
    setMode('text')
    setText(sample.text)
    setReference(sample.reference || '')
    setShowRef(Boolean(sample.reference))
  }

  function submit(e) {
    e.preventDefault()
    if (!canRun || running) return
    onRun({
      text: mode === 'text' ? text : '',
      url: mode === 'url' ? url.trim() : '',
      reference: showRef ? reference : '',
    })
  }

  return (
    <form onSubmit={submit} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg bg-slate-100 p-1 text-sm font-medium">
          <TabButton active={mode === 'text'} onClick={() => setMode('text')} icon={FileText} label="Paste text" />
          <TabButton active={mode === 'url'} onClick={() => setMode('url')} icon={Link2} label="From a URL" />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {SAMPLES.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => loadSample(s)}
              className="rounded-full border border-slate-200 px-3 py-1 text-xs font-medium text-slate-600 hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700"
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      {mode === 'text' ? (
        <div className="mt-4">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={11}
            placeholder="Paste an essay, assignment, article or post here (at least 40 words)…"
            className="w-full resize-y rounded-xl border border-slate-200 bg-slate-50/60 p-4 text-[15px] leading-relaxed outline-none focus:border-indigo-400 focus:bg-white focus:ring-4 focus:ring-indigo-100"
          />
          <p className={`mt-1.5 text-xs ${words && words < 40 ? 'text-amber-600' : 'text-slate-400'}`}>
            {words} words{words && words < 40 ? ' · needs at least 40' : ''}
          </p>
        </div>
      ) : (
        <div className="mt-4">
          <input
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://example.com/blog/some-article"
            className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-4 py-3 text-[15px] outline-none focus:border-indigo-400 focus:bg-white focus:ring-4 focus:ring-indigo-100"
          />
          <p className="mt-1.5 text-xs text-slate-400">The agent will fetch the page and extract the article text itself.</p>
        </div>
      )}

      <div className="mt-3 rounded-xl border border-dashed border-slate-200">
        <button
          type="button"
          onClick={() => setShowRef((v) => !v)}
          className="flex w-full items-center justify-between px-4 py-2.5 text-left text-sm text-slate-600"
        >
          <span className="flex items-center gap-2">
            <UserPen className="size-4 text-slate-400" />
            Author's earlier writing <span className="text-slate-400">(optional, unlocks style comparison)</span>
          </span>
          <ChevronDown className={`size-4 transition ${showRef ? 'rotate-180' : ''}`} />
        </button>
        {showRef && (
          <div className="px-4 pb-4">
            <textarea
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              rows={5}
              placeholder="Paste something you know the same person wrote, like an old assignment or email (60+ words)…"
              className="w-full resize-y rounded-lg border border-slate-200 bg-slate-50/60 p-3 text-sm leading-relaxed outline-none focus:border-indigo-400 focus:bg-white"
            />
            <p className="mt-1 text-xs text-slate-400">{refWords} words</p>
          </div>
        )}
      </div>

      <div className="mt-4 flex items-center gap-3">
        <button
          type="submit"
          disabled={!canRun || running}
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:cursor-not-allowed disabled:bg-slate-300"
        >
          {running ? <Loader2 className="size-4 animate-spin" /> : <ScanSearch className="size-4" />}
          {running ? 'Investigating…' : 'Run investigation'}
        </button>
        {running && (
          <button
            type="button"
            onClick={onStop}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-50"
          >
            <Square className="size-3.5" /> Stop
          </button>
        )}
      </div>
    </form>
  )
}

function TabButton({ active, onClick, icon: Icon, label }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 transition ${active ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
    >
      <Icon className="size-4" />
      {label}
    </button>
  )
}
