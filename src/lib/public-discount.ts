export const PUBLIC_DISCOUNT_PERCENT = 20;
export const PUBLIC_DISCOUNT_LABEL = `${PUBLIC_DISCOUNT_PERCENT}%`;

export function normalizePublicDiscountClaim(text: string) {
  return text
    .replace(/(?:de\s+)?(?:15|20|25|30)\s*%\s+a\s+(?:15|20|25|30)\s*%/gi, PUBLIC_DISCOUNT_LABEL)
    .replace(/(?:até\s+)?(?:15|25|30)\s*%/gi, PUBLIC_DISCOUNT_LABEL);
}

// Só para exibição (blog, home): texto antigo do banco «até 30%» vira «até 20%», sem perder o «até».
// Só troca quando o trecho fala de desconto/economia da assinatura; Fio B, ICMS, perdas etc. ficam como estão.
// A trava do gerador segue em normalizePublicDiscountClaim (percentual fora da política vira 20% solto e é barrado).
const DISPLAY_OFFER_CONTEXT = /\b(?:desconto|descontos|economi\w*|abatimento|off|assinatura|assinante\w*|coesa)\b/;
const DISPLAY_OTHER_TOPIC = /\b(?:icms|aliquota\w*|fio b|lei|perdas?|inflacao|impostos?|pis|cofins|tusd|selic|juros|rendimento\w*)\b/;

function fold(value: string) {
  return value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ');
}

function isOfferContext(text: string, offset: number, length: number) {
  let start = offset;
  while (start > 0 && !/[|\n]/.test(text[start - 1]!) && !(/[.!?]/.test(text[start - 1]!) && /\s/.test(text[start] ?? ' '))) start--;
  let end = offset + length;
  while (end < text.length && !/[|\n]/.test(text[end]!) && !(/[.!?]/.test(text[end]!) && (text[end + 1] === undefined || /\s/.test(text[end + 1]!)))) end++;
  const segment = fold(text.slice(start, end));
  return DISPLAY_OFFER_CONTEXT.test(segment) && !DISPLAY_OTHER_TOPIC.test(segment);
}

export function normalizePublicDiscountDisplay(text: string) {
  return text
    .replace(/(?<![\d.,])(?:entre\s+)?(?:15|20|25|30)\s*%\s+(?:a|e)\s+(?:15|20|25|30)\s*%/gi, (match: string, offset: number, full: string) =>
      isOfferContext(full, offset, match.length) ? `até ${PUBLIC_DISCOUNT_LABEL}` : match)
    .replace(/(?<![\d.,])(até\s+)?(?:15|25|30)\s*%/gi, (match: string, ate: string | undefined, offset: number, full: string) =>
      isOfferContext(full, offset, match.length)
        ? `${ate ? ate.replace(/\s+/g, ' ') : 'até '}${PUBLIC_DISCOUNT_LABEL}`
        : match);
}
