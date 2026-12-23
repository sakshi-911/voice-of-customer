// Mock backend that runs in the browser. Same function names and response shapes as the
// real API (see api.js), so switching to FastAPI later only changes api.js.
// Starting data: the team's dataset in the repo's data/ folder (allowed in vite.config.js).
import sampleCsv from '../../../data/customer_feedback.csv?raw'
import { parseFeedbackCsv } from '../lib/csv'
import { labelComment, normaliseComment, THEME_DESCRIPTIONS } from './labeler'
import { renderReport, writeNarrative } from './mockNarrative'

const SENTIMENTS = ['positive', 'mixed', 'negative']
const BATCH_SIZE = 20
const MAX_BYTES = 5 * 1024 * 1024
const DELAY = { request: 120, status: 30, upload: 350, themes: 600, llmBatch: 380, cachedBatch: 60, summary: 900 }
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const round1 = (n) => Math.round(n * 10) / 10
const pct = (part, whole) => (whole ? round1((part / whole) * 100) : 0)
const isTrue = (v) => v === true || v === 'true' || v === '1' || v === 1

function monthLabel(month) {
  const m = /^(\d{4})-(\d{2})$/.exec(month)
  return m ? `${MONTHS[Number(m[2]) - 1]} ${m[1]}` : month
}

function chunk(list, size) {
  const out = []
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size))
  return out
}

function groupBy(rows, key) {
  const map = new Map()
  for (const r of rows) {
    const k = r[key] ?? 'Unknown'
    if (!map.has(k)) map.set(k, [])
    map.get(k).push(r)
  }
  return map
}

function countSentiment(rows) {
  const c = { positive: 0, mixed: 0, negative: 0 }
  for (const r of rows) if (r.sentiment in c) c[r.sentiment] += 1
  return c
}

const isMismatch = (r) =>
  r.rating != null && ((r.rating >= 4 && r.sentiment === 'negative') || (r.rating <= 2 && r.sentiment === 'positive'))

const publicRow = ({ id, date, month, city, channel, rating, comment, is_empty, sentiment, theme, mismatch }) => ({
  id, date, month, city, channel, rating, comment, is_empty, sentiment, theme, mismatch,
})

const idleJob = () => ({
  status: 'idle', processed: 0, total: 0, from_cache: 0, llm_calls: 0,
  provider: null, message: '', started_at: null, finished_at: null, error: null,
})

// ---- In-memory "server" state -------------------------------------------------
const labelCache = new Map() // normalised comment -> { sentiment, theme }  (stands in for the SQLite LLM cache)
const themeCache = new Set() // datasets whose themes were already discovered
let summaryCache = null
let db = null
let job = idleJob()
let runId = 0

function loadDataset(text, file) {
  const { rows, info } = parseFeedbackCsv(text) // throws before anything changes if the file is bad
  runId += 1 // cancels any running job
  db = {
    file,
    info,
    rows: rows.map((r) => ({ ...r, sentiment: null, theme: null, mismatch: false })),
    analysed: false,
    analysed_at: null,
  }
  job = idleJob()
  summaryCache = null
}

// Hybrid mode: Screens 2-5 compute from the real rows + AI labels that Screen 1's backend
// produced (GET /api/rows), until each screen gets its own backend endpoint.
let backendThemes = {}
export function loadBackendRows(payload) {
  if (db?.fromBackend && db.analysed_at === payload.analysed_at) return
  backendThemes = Object.fromEntries((payload.themes || []).map((t) => [t.name, t.description]))
  db = {
    file: db?.file ?? null,
    info: payload.info,
    rows: payload.rows.map((r) => ({ ...r, mismatch: !r.is_empty && isMismatch(r) })),
    analysed: true,
    analysed_at: payload.analysed_at,
    fromBackend: true,
  }
  summaryCache = null
}

function applyLabels(labelFor) {
  for (const row of db.rows) {
    if (row.is_empty) continue
    const { sentiment, theme } = labelFor(row)
    row.sentiment = sentiment
    row.theme = theme
    row.mismatch = isMismatch(row)
  }
  db.analysed = true
  db.analysed_at = new Date().toISOString()
  summaryCache = null
}

function analysedRows() {
  if (!db?.analysed) throw new Error('Run the analysis first.')
  return db.rows.filter((r) => !r.is_empty)
}

function applyFilters(rows, f = {}) {
  const q = String(f.search ?? '').trim().toLowerCase()
  return rows.filter(
    (r) =>
      (!f.city || r.city === f.city) &&
      (!f.channel || r.channel === f.channel) &&
      (!f.sentiment || r.sentiment === f.sentiment) &&
      (!f.theme || r.theme === f.theme) &&
      (!f.rating || String(r.rating) === String(f.rating)) &&
      (!f.month || r.month === f.month) &&
      (!isTrue(f.mismatch) || r.mismatch) &&
      (!q || [r.comment, r.id, r.city, r.channel, r.theme].some((v) => String(v ?? '').toLowerCase().includes(q))),
  )
}

function breakdown(rows, key) {
  return [...groupBy(rows, key)]
    .map(([name, list]) => ({ name, total: list.length, pct: pct(list.length, rows.length), ...countSentiment(list) }))
    .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name))
}

function dominantOf(s, n) {
  if (!n) return 'mixed'
  if (s.negative / n >= 0.6) return 'negative'
  if (s.positive / n >= 0.6) return 'positive'
  if (s.mixed / n >= 0.6) return 'mixed'
  return 'mixed'
}

function themeStats(rows) {
  return [...groupBy(rows, 'theme')]
    .map(([name, list]) => {
      const s = countSentiment(list)
      return {
        name,
        description: backendThemes[name] ?? THEME_DESCRIPTIONS[name] ?? '',
        count: list.length,
        pct: pct(list.length, rows.length),
        ...s,
        dominant: dominantOf(s, list.length),
      }
    })
    .sort((a, b) => (a.name === 'Other') - (b.name === 'Other') || b.count - a.count)
}

function snapshot() {
  const analysable = db ? db.rows.filter((r) => !r.is_empty) : []
  return {
    file: db?.file ?? null,
    info: db?.info ?? null,
    analysed: Boolean(db?.analysed),
    analysed_at: db?.analysed_at ?? null,
    cached_comments: analysable.filter((r) => labelCache.has(normaliseComment(r.comment))).length,
    preview: db ? db.rows.slice(0, 5).map(publicRow) : [],
    job: { ...job },
  }
}

// ---- Public API (mirrors the REST endpoints) ----------------------------------

/** GET /api/status */
export async function getStatus() {
  await wait(DELAY.status)
  return snapshot()
}

/** POST /api/upload */
export async function uploadCsv(file) {
  if (!file) throw new Error('Choose a CSV file first.')
  if (!file.name.toLowerCase().endsWith('.csv')) throw new Error('Only .csv files are supported.')
  if (file.size > MAX_BYTES) throw new Error('The file is larger than 5 MB.')
  const text = await file.text()
  await wait(DELAY.upload)
  loadDataset(text, { name: file.name, size: file.size, is_sample: false })
  return snapshot()
}

/** POST /api/analyse */
export async function startAnalysis({ force = false } = {}) {
  if (!db) throw new Error('Upload a CSV file first.')
  if (job.status === 'running') throw new Error('Analysis is already running.')
  const items = db.rows.filter((r) => !r.is_empty)
  if (!items.length) throw new Error('There are no comments to analyse.')

  runId += 1
  const id = runId
  job = { ...idleJob(), status: 'running', total: items.length, provider: 'mock', message: 'Discovering themes…', started_at: Date.now() }
  runJob(id, items, force).catch((err) => {
    if (id === runId) job = { ...job, status: 'error', error: err.message, message: 'Analysis stopped' }
  })
  return { status: 'running', total: items.length }
}

async function runJob(id, items, force) {
  // Step 1: theme discovery (one AI call, cached per dataset)
  const signature = items.map((r) => normaliseComment(r.comment)).join('\n')
  if (force || !themeCache.has(signature)) {
    await wait(DELAY.themes)
    if (id !== runId) return
    themeCache.add(signature)
    job.llm_calls += 1
  }

  // Step 2: label comments in batches; cached comments skip the AI
  const batches = chunk(items, BATCH_SIZE)
  for (let i = 0; i < batches.length; i += 1) {
    if (id !== runId) return
    const batch = batches[i]
    job.message = `Classifying batch ${i + 1} of ${batches.length}`
    const misses = batch.filter((r) => force || !labelCache.has(normaliseComment(r.comment)))
    await wait(misses.length ? DELAY.llmBatch : DELAY.cachedBatch)
    if (id !== runId) return
    if (misses.length) {
      job.llm_calls += 1
      for (const r of misses) labelCache.set(normaliseComment(r.comment), labelComment(r.comment))
    }
    job.from_cache += batch.length - misses.length
    job.processed += batch.length
  }

  applyLabels((r) => labelCache.get(normaliseComment(r.comment)))
  job.status = 'done'
  job.message = 'Analysis complete'
  job.finished_at = Date.now()
}

/** GET /api/filters */
export async function getFilterOptions() {
  await wait(DELAY.status)
  const rows = db?.analysed ? analysedRows() : []
  const uniq = (key) => [...new Set(rows.map((r) => r[key]).filter(Boolean))].sort((a, b) => a.localeCompare(b))
  return {
    cities: uniq('city'),
    channels: uniq('channel'),
    themes: themeStats(rows).map((t) => t.name),
    sentiments: SENTIMENTS,
    ratings: [1, 2, 3, 4, 5],
    months: uniq('month').map((m) => ({ value: m, label: monthLabel(m) })),
  }
}

/** GET /api/dashboard */
export async function getDashboard(filters = {}) {
  await wait(DELAY.request)
  const all = analysedRows()
  const rows = applyFilters(all, filters)
  const n = rows.length
  const s = countSentiment(rows)
  const rated = rows.filter((r) => r.rating != null)
  const ratings = [1, 2, 3, 4, 5].map((k) => ({ rating: k, label: `${k}★`, count: rows.filter((r) => r.rating === k).length }))
  if (rated.length < n) ratings.push({ rating: null, label: 'No rating', count: n - rated.length })

  return {
    kpis: {
      total_rows: db.info.total_rows,
      empty_comments: db.info.empty_comments,
      analysed: all.length,
      in_view: n,
      ...s,
      positive_pct: pct(s.positive, n),
      mixed_pct: pct(s.mixed, n),
      negative_pct: pct(s.negative, n),
      avg_rating: rated.length ? round1(rated.reduce((a, r) => a + r.rating, 0) / rated.length) : null,
      rated: rated.length,
      mismatches: rows.filter((r) => r.mismatch).length,
    },
    sentiment: SENTIMENTS.map((label) => ({ label, count: s[label], pct: pct(s[label], n) })),
    ratings,
    monthly: [...groupBy(rows, 'month')]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([month, list]) => ({ month, label: monthLabel(month), ...countSentiment(list), total: list.length })),
    by_city: breakdown(rows, 'city'),
    by_channel: breakdown(rows, 'channel'),
  }
}

/** GET /api/themes */
export async function getThemes(filters = {}) {
  await wait(DELAY.request)
  const rows = applyFilters(analysedRows(), filters)
  const themes = themeStats(rows)
  const sum = themes.reduce((a, t) => a + t.count, 0)
  return { total_in_view: rows.length, sum_of_theme_counts: sum, adds_up: sum === rows.length, themes }
}

/** GET /api/comments */
export async function getComments(filters = {}, { page = 1, page_size = 20 } = {}) {
  await wait(DELAY.request)
  const all = analysedRows()
  const rows = applyFilters(all, filters).sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id))
  const page_count = Math.max(1, Math.ceil(rows.length / page_size))
  const p = Math.min(Math.max(1, Number(page) || 1), page_count)
  return {
    analysed: all.length,
    count: rows.length,
    page: p,
    page_size,
    page_count,
    mismatch_count: applyFilters(all, { ...filters, mismatch: false }).filter((r) => r.mismatch).length,
    rows: rows.slice((p - 1) * page_size, p * page_size).map(publicRow),
  }
}

function pickSamples(rows, theme) {
  const seen = new Set()
  const out = []
  const candidates = rows
    .filter((r) => r.theme === theme && r.sentiment === 'negative')
    .sort((a, b) => (a.rating ?? 6) - (b.rating ?? 6) || b.comment.length - a.comment.length || a.id.localeCompare(b.id))
  for (const r of candidates) {
    const key = normaliseComment(r.comment)
    if (seen.has(key)) continue
    seen.add(key)
    out.push({ id: r.id, comment: r.comment, rating: r.rating, city: r.city, channel: r.channel, date: r.date })
    if (out.length === 2) break
  }
  return out
}

function summaryFacts(rows) {
  const n = rows.length
  const s = countSentiment(rows)
  const rated = rows.filter((r) => r.rating != null)
  const themes = themeStats(rows)
  const top = themes
    .filter((t) => t.name !== 'Other' && t.negative > 0)
    .sort((a, b) => b.negative - a.negative || b.count - a.count)
    .slice(0, 3)
  return {
    total_rows: db.info.total_rows,
    empty_comments: db.info.empty_comments,
    analysed: n,
    sentiment: Object.fromEntries(SENTIMENTS.map((k) => [k, { count: s[k], pct: pct(s[k], n) }])),
    avg_rating: rated.length ? round1(rated.reduce((a, r) => a + r.rating, 0) / rated.length) : null,
    mismatches: rows.filter((r) => r.mismatch).length,
    top_issues: top.map((t, i) => ({
      rank: i + 1,
      theme: t.name,
      negative: t.negative,
      total: t.count,
      pct: t.pct,
      samples: pickSamples(rows, t.name),
    })),
    praised_themes: themes
      .filter((t) => t.positive > 0)
      .sort((a, b) => b.positive - a.positive)
      .slice(0, 2)
      .map((t) => t.name),
  }
}

/** POST /api/summary */
export async function getSummary({ force = false } = {}) {
  const facts = summaryFacts(analysedRows())
  const key = JSON.stringify(facts)
  if (!force && summaryCache?.key === key) {
    await wait(DELAY.request)
    return { ...summaryCache.value, from_cache: true }
  }
  await wait(DELAY.summary)
  const narrative = writeNarrative(facts)
  const generated_at = new Date().toISOString()
  const value = {
    generated_at,
    provider: 'mock',
    from_cache: false,
    facts,
    narrative,
    markdown: renderReport(facts, narrative, generated_at),
  }
  summaryCache = { key, value }
  return value
}

// ---- Boot: sample dataset loaded and labelled (the AI cache starts empty) -------
loadDataset(sampleCsv, { name: 'customer_feedback.csv', size: new Blob([sampleCsv]).size, is_sample: true })
applyLabels((row) => labelComment(row.comment))
