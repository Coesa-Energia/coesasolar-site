export const MAX_TITLE_CHARS = 60;

export function normalizeKeywordText(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function keywordFitsTitle(keyword: string, source: string): boolean {
  const length = normalizeKeywordText(keyword).length;
  if (length > MAX_TITLE_CHARS) {
    console.warn(`[${source}] Keyword pulada por exceder o limite de ${MAX_TITLE_CHARS} caracteres do título: "${keyword}"`);
  }
  return length > 0 && length <= MAX_TITLE_CHARS;
}
