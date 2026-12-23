// Stand-in for the AI classifier (like the backend's AI_MODE=mock).
// Known comments from the sample dataset get hand-checked labels; anything else uses keyword rules.

export const THEME_DESCRIPTIONS = {
  Delivery: 'Delivery speed, delays, ETA accuracy, riders and packaging.',
  'Food Quality': 'Taste, freshness, temperature and portion size of the food.',
  'Order Accuracy': 'Missing items, wrong items or incomplete orders.',
  'Payments & Refunds': 'Double charges, failed payments and how fast refunds arrive.',
  'Customer Support': 'Ticket responses, chatbot experience and complaint resolution.',
  'App Experience': 'App speed, crashes, login and OTP, and order tracking.',
  'Pricing & Offers': 'Delivery and platform fees, menu prices and coupons.',
  Other: 'Feedback that does not fit any theme above.',
}

export const normaliseComment = (text = '') => String(text).toLowerCase().replace(/\s+/g, ' ').trim()

const KNOWN = {
  'super fast delivery, food was hot. loved it!': ['positive', 'Delivery'],
  'great packaging and on-time delivery.': ['positive', 'Delivery'],
  'rider was very polite and called before arriving.': ['positive', 'Delivery'],
  'order came 50 minutes late and food was cold.': ['negative', 'Delivery'],
  'delivery took over an hour, tracking kept saying 5 mins.': ['negative', 'Delivery'],
  'eta showed 25 mins, got it after 70.': ['negative', 'Delivery'],
  'bhai 1 ghanta lag gaya delivery mein, khana thanda tha': ['negative', 'Delivery'],
  'food was great but delivery was 30 minutes late.': ['neutral', 'Delivery'],
  'khana mast tha aur time pe aaya': ['positive', 'Food Quality'],
  'fast delivery but the fries were soggy.': ['neutral', 'Food Quality'],
  'biryani was stale and smelled off.': ['negative', 'Food Quality'],
  'pizza was soggy and toppings were missing.': ['negative', 'Food Quality'],
  'quantity was much less than shown in the picture.': ['negative', 'Food Quality'],
  'dessert was missing from my order.': ['negative', 'Order Accuracy'],
  'got paneer instead of chicken, wrong order.': ['negative', 'Order Accuracy'],
  'ordered 3 items, received only 2.': ['negative', 'Order Accuracy'],
  'money debited twice for one order.': ['negative', 'Payments & Refunds'],
  'payment fail hua par paisa kat gaya, refund nahi aaya': ['negative', 'Payments & Refunds'],
  'refund for cancelled order still not received after 7 days.': ['negative', 'Payments & Refunds'],
  'refund was processed within minutes, impressed.': ['positive', 'Payments & Refunds'],
  'support resolved my issue quickly, thanks.': ['positive', 'Customer Support'],
  'raised a ticket 5 days ago, no response.': ['negative', 'Customer Support'],
  'support chat is a bot loop, never reach a human.': ['negative', 'Customer Support'],
  'support agent closed my complaint without solving it.': ['negative', 'Customer Support'],
  'app is smooth and the new tracking is accurate.': ['positive', 'App Experience'],
  'app crashes when i apply a coupon.': ['negative', 'App Experience'],
  'latest update made the app very slow.': ['negative', 'App Experience'],
  'login otp never arrives.': ['negative', 'App Experience'],
  'delivery fee and platform fee are too high now.': ['negative', 'Pricing & Offers'],
  'coupon said 50% off but discount was only 20 rupees.': ['negative', 'Pricing & Offers'],
  'prices on the app are higher than in the restaurant.': ['negative', 'Pricing & Offers'],
  'good food, but the fees are getting expensive.': ['neutral', 'Pricing & Offers'],
}

// Order matters: the first matching rule wins.
const THEME_RULES = [
  ['Payments & Refunds', /refund|payment|debited|charged twice|paisa|money|upi/],
  ['Customer Support', /support|ticket|agent|complaint|chat|helpline|customer care/],
  ['Pricing & Offers', /fee|price|coupon|discount|expensive|costly|offer/],
  ['App Experience', /\bapp\b|crash|login|otp|update|bug|tracking/],
  ['Order Accuracy', /missing|wrong|instead|received only|incomplete/],
  ['Delivery', /deliver|late|rider|eta|on[- ]time|ghanta|packag/],
  ['Food Quality', /food|stale|soggy|cold|taste|quantity|portion|biryani|pizza|fries|khana|fresh/],
]

const POSITIVE_WORDS =
  /\b(great|love|loved|good|fast|quick|quickly|polite|smooth|accurate|impressed|thanks|thank|excellent|amazing|awesome|best|tasty|fresh|mast|happy|perfect|on-time)\b/g
const NEGATIVE_WORDS =
  /\b(late|cold|stale|soggy|missing|never|crash|crashes|slow|twice|wrong|high|expensive|not|nahi|fail|failed|less|worst|bad|poor|rude|delay|delayed|without|no)\b/g

export function labelComment(text) {
  const key = normaliseComment(text)
  if (KNOWN[key]) {
    const [sentiment, theme] = KNOWN[key]
    return { sentiment, theme }
  }
  const theme = THEME_RULES.find(([, re]) => re.test(key))?.[0] ?? 'Other'
  const pos = (key.match(POSITIVE_WORDS) || []).length
  const neg = (key.match(NEGATIVE_WORDS) || []).length
  const sentiment = pos > neg ? 'positive' : neg > pos ? 'negative' : 'neutral'
  return { sentiment, theme }
}
