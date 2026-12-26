export const PUBLIC_DISCOUNT_PERCENT = 20;
export const PUBLIC_DISCOUNT_LABEL = `${PUBLIC_DISCOUNT_PERCENT}%`;

export function normalizePublicDiscountClaim(text: string) {
  return text
    .replace(/(?<![\d.,])(?:15|20|25|30)\s*%\s+a\s+(?:15|20|25|30)\s*%/gi, `até ${PUBLIC_DISCOUNT_LABEL}`)
    .replace(/(?<![\d.,])(até\s+)?(?:15|25|30)\s*%/gi, (_match: string, ate: string | undefined) => `${ate ? ate.replace(/\s+/g, ' ') : 'até '}${PUBLIC_DISCOUNT_LABEL}`);
}
