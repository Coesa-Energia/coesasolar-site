export const CONTRACT_TERMS = 'Os planos com desconto têm fidelidade de 12 a 36 meses e multa em caso de saída antecipada.';

export const CONTRACT_CLAIM_RULE = `Proibido usar “sem fidelidade”, “plano sem fidelidade”, “sem multa”, “sem taxa de cancelamento”, “cancele/cancelar/cancela quando quiser” ou flexões equivalentes, e “contrato de 5 anos” ou “cinco anos”. Se precisar citar o assunto, use exatamente: “${CONTRACT_TERMS}”`;

const CLAIMS = /\b(?:sem (?:fidelidade|multas?|taxas? de cancelamento)|cancel[a-z]* (?:l[oa]s? |o plano |o contrato |a assinatura )?quando (?:bem )?quis(?:er[a-z]*|esse[a-z]*)|contratos? de 5 anos|cinco anos)\b/g;

export function findForbiddenClaims(text: string): string[] {
  const normalized = text.toLowerCase().normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/&nbsp;|&#160;|&#xa0;/gi, ' ')
    .replace(/<\/?(?:strong|em|b|i|span|a|code)\b[^>]*>/g, '')
    .replace(/\]\([^\n)]*\)/g, ']')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  return [...new Set(normalized.match(CLAIMS) ?? [])];
}
