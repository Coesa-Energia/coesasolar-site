const BLOCKED_ARTICLES = [
  {
    slug: 'energia-solar-assinatura-fidelidade',
    keyword: 'energia solar por assinatura tem fidelidade',
    destination: '/',
  },
]
const BLOCKED_KEYWORD_TERMS = ['fidelidade']

function normalize(s) {
  return String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function isBlockedKeyword(keyword) {
  const k = normalize(keyword)
  if (!k) return false
  if (BLOCKED_ARTICLES.some(a => normalize(a.keyword) === k)) return true
  return BLOCKED_KEYWORD_TERMS.some(t => k.split(' ').includes(t))
}

function isBlockedSlug(slug) {
  const s = String(slug || '').trim().toLowerCase()
  return BLOCKED_ARTICLES.some(a => s === a.slug || new RegExp(`^${a.slug}-\\d+$`).test(s))
}

function buildBlockedRedirects() {
  return BLOCKED_ARTICLES.map(a => ({ source: `/blog/${a.slug}`, destination: a.destination, statusCode: 301 }))
}

module.exports = { BLOCKED_ARTICLES, BLOCKED_KEYWORD_TERMS, isBlockedKeyword, isBlockedSlug, buildBlockedRedirects }
