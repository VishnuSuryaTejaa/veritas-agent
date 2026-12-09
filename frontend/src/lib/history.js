const KEY = 'veritas-history'

export function loadHistory() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || []
  } catch {
    return []
  }
}

export function saveRun(run) {
  const list = [run, ...loadHistory().filter((r) => r.id !== run.id)].slice(0, 8)
  localStorage.setItem(KEY, JSON.stringify(list))
  return list
}

export function clearHistory() {
  localStorage.removeItem(KEY)
  return []
}
