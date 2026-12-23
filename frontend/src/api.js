// The ONLY place pages get data from.
// VITE_API_MODE (set in frontend/.env.local):
//   hybrid (default) — Screens 1-2 (status, upload, analyse, filters, dashboard) use the real backend,
//                      Screens 3-5 still use the in-browser mock (fed real rows) until their endpoints exist.
//   live             — every screen uses the real backend.
//   mock             — no backend at all.
import * as mockApi from './mock/mockApi'

export const apiMode = import.meta.env.VITE_API_MODE || 'hybrid'
export const isMock = apiMode === 'mock'

// Endpoints that already exist in the backend: real calls even in hybrid mode.
const LIVE_IN_HYBRID = ['getStatus', 'uploadCsv', 'startAnalysis', 'getFilterOptions', 'getDashboard']

async function request(path, options = {}) {
  let res
  try {
    res = await fetch(`/api${path}`, options)
  } catch {
    throw new Error('Backend not reachable on port 8000 — start it (see README)')
  }
  const body = await res.json().catch(() => ({}))
  if (res.status >= 500 && !body.detail) {
    throw new Error('Backend not reachable on port 8000 — start it (see README)')
  }
  if (!res.ok) throw new Error(body.detail || `Request failed (${res.status})`)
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

const httpApi = {
  getStatus: () => request('/status'),
  uploadCsv: (file) => {
    const form = new FormData()
    form.append('file', file)
    return request('/upload', { method: 'POST', body: form })
  },
  startAnalysis: (opts) => postJson('/analyse', opts),
  getFilterOptions: () => request('/filters'),
  getDashboard: (filters) => request(`/dashboard${qs(filters)}`),
  getThemes: (filters) => request(`/themes${qs(filters)}`),
  getComments: (filters, paging) => request(`/comments${qs({ ...filters, ...paging })}`),
  getSummary: (opts) => postJson('/summary', opts),
}

// Hybrid: before a Screen 3-5 call, hand the mock the real analysed rows from Screen 1's backend.
async function withBackendRows(name, args) {
  try {
    mockApi.loadBackendRows(await request('/rows'))
  } catch (err) {
    if (name !== 'getFilterOptions') throw err // filters may load before any analysis exists
  }
  return mockApi[name](...args)
}

function pick(name) {
  if (apiMode === 'live') return httpApi[name]
  if (apiMode === 'hybrid') {
    return LIVE_IN_HYBRID.includes(name) ? httpApi[name] : (...args) => withBackendRows(name, args)
  }
  return mockApi[name]
}

export const api = Object.fromEntries(Object.keys(httpApi).map((name) => [name, pick(name)]))
