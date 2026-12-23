// The ONLY place pages get data from.
// Mock mode (default) runs a fake backend in the browser. Set VITE_USE_MOCK=false in
// frontend/.env.local to call the real FastAPI backend through the Vite /api proxy.
import * as mockApi from './mock/mockApi'

export const isMock = import.meta.env.VITE_USE_MOCK !== 'false'

async function request(path, options = {}) {
  const res = await fetch(`/api${path}`, options)
  const body = await res.json().catch(() => ({}))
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

export const api = isMock ? mockApi : httpApi
