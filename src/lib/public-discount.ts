export const PUBLIC_DISCOUNT_PERCENT = 20;
export const PUBLIC_DISCOUNT_LABEL = `${PUBLIC_DISCOUNT_PERCENT}%`;

export function normalizePublicDiscountClaim(text: string) {
  return text
    .replace(/(?:de\s+)?(?:15|20|25|30)\s*%\s+a\s+(?:15|20|25|30)\s*%/gi, PUBLIC_DISCOUNT_LABEL)
    .replace(/(?:até\s+)?(?:15|25|30)\s*%/gi, PUBLIC_DISCOUNT_LABEL);
}

// Só para exibição (blog, home): texto antigo do banco «até 30%» vira «até 20%», sem perder o «até».
// A trava do gerador segue em normalizePublicDiscountClaim (percentual fora da política vira 20% solto e é barrado).
export function normalizePublicDiscountDisplay(text: string) {
  return text
    .replace(/(?<![\d.,])(?:15|20|25|30)\s*%\s+a\s+(?:15|20|25|30)\s*%/gi, `até ${PUBLIC_DISCOUNT_LABEL}`)
    .replace(/(?<![\d.,])(até\s+)?(?:15|25|30)\s*%/gi, (_match: string, ate: string | undefined) =>
      `${ate ? ate.replace(/\s+/g, ' ') : 'até '}${PUBLIC_DISCOUNT_LABEL}`);
}
