// Stand-in for the AI summary writer. It writes WORDS only; every number in the
// report comes from `facts`, which is computed by code (same rule as the backend).
import { fmtDateTime } from '../lib/ui'

const PLAYBOOK = {
  Delivery: {
    insight:
      'Customers report orders arriving well past the promised time, often with cold food, and ETAs that do not match reality.',
    action: 'Audit ETA accuracy in the busiest cities and send proactive delay alerts with automatic credit for long delays.',
  },
  'Customer Support': {
    insight:
      'Complaints centre on tickets that get no reply, a chatbot loop with no route to a human, and complaints closed without a fix.',
    action: 'Add a "talk to a human" option in chat and set a response-time target for every open ticket.',
  },
  'Payments & Refunds': {
    insight: 'Customers describe double charges, failed payments that still take money, and refunds that take days to arrive.',
    action: 'Reverse failed and duplicate payments automatically and show live refund status in the app.',
  },
  'Food Quality': {
    insight: 'Customers mention stale or soggy food, missing toppings and portions smaller than the pictures suggest.',
    action: 'Share quality scores with partner restaurants and review the ones with repeated complaints.',
  },
  'Order Accuracy': {
    insight: 'Customers receive missing or wrong items, which leads to refunds, repeat complaints and lost trust.',
    action: 'Add an item checklist at restaurant handover and one-tap reporting of missing items.',
  },
  'App Experience': {
    insight: 'Customers report crashes when applying coupons, slowness after the latest update and login codes that never arrive.',
    action: 'Prioritise a stability fix for the coupon flow and monitor login code delivery.',
  },
  'Pricing & Offers': {
    insight: 'Customers feel delivery and platform fees are too high and that coupons and menu prices are misleading.',
    action: 'Show the full fee breakdown before checkout and state coupon terms clearly on the offer itself.',
  },
}

const fallback = (theme) => ({
  insight: `Customers keep raising problems related to ${theme.toLowerCase()}.`,
  action: `Review the ${theme} comments with the owning team and agree one fix to ship this month.`,
})

function listJoin(items) {
  if (items.length <= 1) return items[0] ?? ''
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`
}

export function writeNarrative(facts) {
  const issues = facts.top_issues.map((i) => ({ theme: i.theme, ...(PLAYBOOK[i.theme] ?? fallback(i.theme)) }))
  const names = issues.map((i) => i.theme)
  const { positive, negative } = facts.sentiment
  const mood =
    negative.count > positive.count ? 'leans negative' : positive.count > negative.count ? 'leans positive' : 'is evenly split'

  const headline = names.length
    ? `${names[0]} is the biggest driver of negative feedback${
        names.length > 1 ? `, followed by ${listJoin(names.slice(1))}` : ''
      }.`
    : 'No recurring issues stand out in this feedback.'

  const praise = facts.praised_themes.length
    ? `Customers are happiest with ${listJoin(facts.praised_themes.map((t) => t.toLowerCase()))}`
    : 'Positive feedback is spread across themes'

  const overview = names.length
    ? `Overall sentiment ${mood}. ${praise}, but repeated complaints about ${listJoin(
        names.map((n) => n.toLowerCase()),
      )} are pulling ratings down. Fixing the top issue removes the largest single source of complaints.`
    : `Overall sentiment ${mood}. ${praise}.`

  return {
    headline,
    overview,
    issues,
    quick_wins: [
      'Send this summary to the owners of the top three issues and agree one fix each this month.',
      'Review rating-sentiment mismatches: high ratings with negative comments often hide problems customers did not report elsewhere.',
    ],
  }
}

export function renderReport(facts, narrative, generatedAt) {
  const s = facts.sentiment
  const lines = [
    '# Voice of Customers: Executive Summary',
    '',
    `Data: ${facts.total_rows} rows, ${facts.analysed} analysed, ${facts.empty_comments} empty comments. Generated ${fmtDateTime(generatedAt)}.`,
    '',
    `**${narrative.headline}**`,
    '',
    narrative.overview,
    '',
    '## Customer mood',
    '',
    `- Positive: ${s.positive.count} (${s.positive.pct}%)`,
    `- Neutral: ${s.neutral.count} (${s.neutral.pct}%)`,
    `- Negative: ${s.negative.count} (${s.negative.pct}%)`,
    `- Average rating: ${facts.avg_rating ?? 'n/a'} / 5`,
    `- Rating-sentiment mismatches: ${facts.mismatches}`,
    '',
    '## Top 3 issues',
    '',
  ]

  facts.top_issues.forEach((issue, i) => {
    const text = narrative.issues[i]
    lines.push(
      `### ${issue.rank}. ${issue.theme}: ${issue.negative} negative of ${issue.total} comments (${issue.pct}% of analysed)`,
      '',
      text.insight,
      '',
    )
    issue.samples.forEach((smp) => {
      lines.push(`> "${smp.comment}" (${smp.city}, ${smp.channel}, rating ${smp.rating ?? 'n/a'}/5)`, '')
    })
    lines.push(`**Recommended action:** ${text.action}`, '')
  })

  lines.push(
    '## Quick wins',
    '',
    ...narrative.quick_wins.map((q) => `- ${q}`),
    '',
    '_All numbers are calculated from the data by code. The AI wrote only the wording._',
  )
  return lines.join('\n')
}
