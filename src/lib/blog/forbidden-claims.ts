export const CONTRACT_TERMS = 'Os planos com desconto têm fidelidade de 12 a 36 meses e multa em caso de saída antecipada.';

export const CONTRACT_CLAIM_RULE = `Proibido usar “sem fidelidade”, “plano sem fidelidade”, “sem multa”, “sem taxa de cancelamento”, “cancele/cancelar/cancela quando quiser” ou flexões equivalentes, e “contrato de 5 anos” ou “fidelidade de 5 anos” (inclusive com o número por extenso). Se precisar citar o assunto, use exatamente: “${CONTRACT_TERMS}”`;

const CLAIMS = /\b(?:sem (?:fidelidade|multas?|taxas? de cancelamento)|cancel\w*(?: \w+){0,3} quando (?:voce |bem )?quis\w*|(?:contratos?|fidelidade) de (?:5|cinco)(?: 5| cinco)? anos)\b/g;

export function findForbiddenClaims(text: string): string[] {
  const normalized = text.toLowerCase().normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/&nbsp;|&#160;|&#xa0;/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<\/?(?:br|p|div|li|h[1-6])\b(?:[^<>"']|"[^"]*"|'[^']*')*>/g, ' ')
    .replace(/<\/?[a-z][\w:-]*(?:[^<>"']|"[^"]*"|'[^']*')*>/g, '')
    .replace(/\]\([^\n)]*\)/g, ']')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  return [...new Set(normalized.match(CLAIMS) ?? [])];
}
