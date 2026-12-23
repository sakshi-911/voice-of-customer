// The ONLY place pages get data from. Every call goes to the FastAPI backend
// through the Vite /api proxy (backend on port 8000, see README).

const NOT_RUNNING = 'Backend not reachable on port 8000 — start it (see README)'

async function request(path, options = {}) {
  let res
  try {
    res = await fetch(`/api${path}`, options)
  } catch {
    throw new Error(NOT_RUNNING)
  }
  const body = await res.json().catch(() => ({}))
  if (res.status === 404) throw new Error(`The backend has no ${path.split('?')[0]} endpoint yet.`)
  if (res.status >= 500 && !body.detail) throw new Error(NOT_RUNNING)
  if (!res.ok) throw new Error(typeof body.detail === 'string' ? body.detail : `Request failed (${res.status})`)
  return body
}

function qs(params = {}) {
  const p = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) {
    if (v !== '' && v != null && v !== false) p.set(k, String(v))
  }
  const s = p.toString()
  return s ? `?${s}` : ''
}

const postJson = (path, body) =>
  request(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body ?? {}) })

export const api = {
  // Screen 1 — Upload & Analyse
  getStatus: () => request('/status'),
  uploadCsv: (file) => {
    const form = new FormData()
    form.append('file', file)
    return request('/upload', { method: 'POST', body: form })
  },
  startAnalysis: (opts) => postJson('/analyse', opts),
  // Screen 2 — Insights Dashboard (filters are shared with the Explorer)
  getFilterOptions: () => request('/filters'),
  getDashboard: (filters) => request(`/dashboard${qs(filters)}`),
  // Screens 3-5 — endpoints still to be built in the backend
  getThemes: (filters) => request(`/themes${qs(filters)}`),
  getComments: (filters, paging) => request(`/comments${qs({ ...filters, ...paging })}`),
  getSummary: (opts) => postJson('/summary', opts),
}
