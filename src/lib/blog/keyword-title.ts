import { findForbiddenClaims } from './forbidden-claims';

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

export function isEligibleBlogKeyword(keyword: string, source: string): boolean {
  const length = normalizeKeywordText(keyword).length;
  if (length > MAX_TITLE_CHARS) {
    console.warn(`[${source}] Keyword pulada por exceder o limite de ${MAX_TITLE_CHARS} caracteres do título: "${keyword}"`);
    return false;
  }
  const [claim] = findForbiddenClaims(keyword);
  if (claim) {
    console.warn(`[${source}] Keyword pulada por conter promessa contratual proibida (${claim}): "${keyword}"`);
    return false;
  }
  return length > 0;
}
