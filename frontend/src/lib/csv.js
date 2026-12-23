import Papa from 'papaparse'

// Accepted header names for each field (headers are lower-cased first).
const COLUMN_SYNONYMS = {
  id: ['feedback_id', 'id', 'review_id', 'comment_id'],
  date: ['date', 'created_at', 'timestamp', 'feedback_date'],
  city: ['city', 'location', 'town'],
  channel: ['channel', 'source', 'platform'],
  rating: ['rating', 'stars', 'score'],
  comment: ['comment', 'comments', 'feedback', 'review', 'text', 'feedback_text'],
}

export const REQUIRED_COLUMNS = ['date', 'city', 'channel', 'rating', 'comment']
export const EXPECTED_HEADERS = {
  id: 'feedback_id',
  date: 'date',
  city: 'city',
  channel: 'channel',
  rating: 'rating',
  comment: 'comment',
}

const EMPTY_VALUES = new Set(['', 'na', 'n/a', 'null', 'none', 'nan', '-'])

function toMonth(date) {
  const iso = /^(\d{4})-(\d{1,2})/.exec(date)
  if (iso) return `${iso[1]}-${iso[2].padStart(2, '0')}`
  const d = new Date(date)
  if (Number.isNaN(d.getTime())) return 'Unknown'
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

/** Parse CSV text into clean rows plus counts. Throws an Error with a readable message. */
export function parseFeedbackCsv(text) {
  const parsed = Papa.parse(String(text).replace(/^\uFEFF/, ''), {
    header: true,
    skipEmptyLines: 'greedy',
    transformHeader: (h) => h.trim().toLowerCase(),
  })

  const headers = parsed.meta.fields ?? []
  const columns = {}
  for (const [key, names] of Object.entries(COLUMN_SYNONYMS)) {
    const found = names.find((n) => headers.includes(n))
    if (found) columns[key] = found
  }

  const missing = REQUIRED_COLUMNS.filter((k) => !columns[k])
  if (missing.length) {
    throw new Error(
      `Missing column${missing.length > 1 ? 's' : ''}: ${missing.join(', ')}. ` +
        'Expected: feedback_id, date, city, channel, rating, comment.',
    )
  }
  if (!parsed.data.length) throw new Error('The file has a header row but no data rows.')

  let badRatings = 0
  const rows = parsed.data.map((raw, i) => {
    const get = (key) => (columns[key] ? String(raw[columns[key]] ?? '').trim() : '')
    const comment = get('comment').replace(/\s+/g, ' ')
    const ratingText = get('rating')
    const ratingNum = Number(ratingText)
    const rating =
      ratingText !== '' && Number.isInteger(ratingNum) && ratingNum >= 1 && ratingNum <= 5 ? ratingNum : null
    if (rating === null) badRatings += 1
    const date = get('date')
    return {
      id: get('id') || `ROW${String(i + 1).padStart(3, '0')}`,
      date,
      month: toMonth(date),
      city: get('city') || 'Unknown',
      channel: get('channel') || 'Unknown',
      rating,
      comment,
      is_empty: EMPTY_VALUES.has(comment.toLowerCase()),
    }
  })

  const empty = rows.filter((r) => r.is_empty).length
  const warnings = []
  if (badRatings) {
    warnings.push(
      `${badRatings} rating${badRatings > 1 ? 's were' : ' was'} missing or not between 1 and 5 (shown as "No rating").`,
    )
  }
  if (parsed.errors.length) warnings.push(`${parsed.errors.length} line(s) could not be read cleanly.`)

  return {
    rows,
    info: {
      total_rows: rows.length,
      empty_comments: empty,
      analysable_comments: rows.length - empty,
      columns,
      warnings,
    },
  }
}
