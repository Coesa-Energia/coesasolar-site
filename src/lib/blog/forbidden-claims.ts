export const CONTRACT_TERMS = 'Os planos com desconto têm fidelidade de 12 a 36 meses e multa em caso de saída antecipada.';

export const CONTRACT_CLAIM_RULE = `Proibido usar “sem fidelidade”, “plano sem fidelidade”, “sem multa”, “cancelar sem pagar multa”, “cancele a qualquer momento”, “sem taxa de cancelamento”, “cancele/cancelar/cancela quando quiser” ou flexões equivalentes, e “contrato de 5 anos” ou “fidelidade de 5 anos” (inclusive com o número por extenso). Se precisar citar o assunto, use exatamente: “${CONTRACT_TERMS}”`;

export const DISPONIBILIDADE_RULE = 'Custo de disponibilidade (REN ANEEL 1.000/2021, art. 291): monofásica ou bifásica a 2 condutores = 30 kWh; bifásica a 3 condutores = 50 kWh; trifásica = 100 kWh. Nunca escreva bifásica com 50 kWh sem “a 3 condutores” na mesma frase, item de lista ou linha de tabela.';

const CLAIMS = /\b(?:sem (?:fidelidade|(?:pagar )?(?:(?:nenhuma|qualquer) )?multas?|cobranca de multas?|taxas? de cancelamento)|(?:isent[oa]s?|isencao|livres?) de multa|nao (?:ha|tem|cobra|existe) multas?|(?:cancel\w*|sair|saia)(?: \w+){0,3} (?:quando (?:voce |bem )?quis\w*|quando bem entender|a qualquer (?:momento|hora|tempo))|(?:contratos?|fidelidade) de (?:5|cinco)(?: 5| cinco)? anos)\b/g;

function foldAccents(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '');
}

function stripMarkup(text: string, blockSeparator: string): string {
  return text
    .replace(/&nbsp;|&#160;|&#xa0;/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<\/?(?:br|p|div|li|h[1-6])\b(?:[^<>"']|"[^"]*"|'[^']*')*>/gi, blockSeparator)
    .replace(/<\/?[a-z][\w:-]*(?:[^<>"']|"[^"]*"|'[^']*')*>/gi, '')
    .replace(/\]\([^\n)]*\)/g, ']');
}

export function findForbiddenClaims(text: string): string[] {
  const normalized = stripMarkup(foldAccents(text.toLowerCase()), ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  return [...new Set(normalized.match(CLAIMS) ?? [])];
}

const INTERNAL_NOTE = /\b(?:antes da publicacao|e necessario conferir eventuais mudancas|nota interna|revisar antes|lorem ipsum)\b|\[\s*inserir\b/i;
const IMAGE_CLAIM = /\b(?:selos?|certificad[oa]s?|certificac(?:ao|oes)|aprovad[oa]s? pela aneel)\b/;
const DISCOUNT = /\b(?:(?:teto de|ate)\s+)?(?:(?:desconto(?: fixo)? de|economize)\s+(?:ate\s+)?20\s*%|20\s*%\s+(?:de desconto|off)\b)/g;

export function findForbiddenArticleContent(content: string, coverAlt = ''): string | undefined {
  const withoutMarkup = (text: string) => foldAccents(stripMarkup(text, '\n'));
  const plainText = (text: string) => text.replace(/[*_`]/g, '');
  const articleText = withoutMarkup(content);
  const visibleText = plainText(articleText);
  const note = visibleText.replace(/\s+/g, ' ').match(INTERNAL_NOTE)?.[0]
    ?? (/\bTODO\s*:|\[\s*TODO\s*\]/i.test(visibleText) ? 'todo' : undefined);
  if (note) return `internal_note:${note.toLowerCase()}`;

  const statements = articleText.toLowerCase().split(/\n\s*\n|\n(?=[ \t]*(?:[-+*]|\d+[.)])[ \t]+)/).flatMap(block => {
    const lines = block.split(/\r?\n/);
    return lines.some(line => line.includes('|')) ? lines : block.split(/[.!?;](?=\s|$)/);
  });
  for (const statement of statements.map(plainText)) {
    if (/\bbifasic\w*\b/.test(statement) && /\b50\s*kwh\b/.test(statement)
      && !/\b(?:tres|3)\s+(?:condutores|fios)\b/.test(statement)) {
      return 'unqualified_biphasic_50_kwh';
    }
  }

  const imageLabels = [
    coverAlt,
    ...Array.from(content.matchAll(/!\[([^\]]*)\]\([^\s)]+(?:[ \t]+["']([^"'\n]*)["'])?\)[ \t]*(?:\r?\n[ \t]*(?:\r?\n[ \t]*)?((?:[_*]|legenda:)[^\n]+))?/gi),
      ([, alt, title, caption]) => [alt, title, caption]).flat(),
    ...Array.from(content.matchAll(/<img\b[^>]*?\balt\s*=\s*(["'])(.*?)\1[^>]*>|<figcaption\b[^>]*>([\s\S]*?)<\/figcaption>/gi),
      ([, , alt, caption]) => alt ?? caption),
  ];
  for (const label of imageLabels) {
    const claim = foldAccents(stripMarkup(label ?? '', ' ').toLowerCase())
      .replace(/[^a-z0-9]+/g, ' ').match(IMAGE_CLAIM)?.[0];
    if (claim) return `forbidden_image_claim:${claim}`;
  }

  const discountText = content
    .replace(/^[ \t]{0,3}(`{3,}|~{3,})[^\n]*\n[\s\S]*?(?:^[ \t]{0,3}\1[`~]*[ \t]*\r?$|(?![\s\S]))/gm, '\n\n')
    .replace(/<pre\b[^>]*>[\s\S]*?<\/pre>/gi, '\n\n');
  for (const [claim] of plainText(withoutMarkup(discountText)).toLowerCase().replace(/\s+/g, ' ').matchAll(DISCOUNT)) {
    if (!/^teto de |\bate\b/.test(claim)) return `fixed_discount_claim:${claim}`;
  }
}

const BIPHASIC_WORD = /(?<!\p{L})(bif[aá]sic[oa]s?)(?!\p{L})/iu;

export function qualifyBiphasic50Kwh(text: string): string {
  return text.split('\n').map(line => line.split(/(?<=[.!?;])(?=\s)/).map(part => {
    const folded = foldAccents(part.toLowerCase()).replace(/[*_`]/g, '');
    const values = folded.match(/\b\d+(?:[.,]\d+)?\s*kwh\b/g) ?? [];
    if (!/\bbifasic\w*\b/.test(folded) || values.length !== 1 || !/^50\s*kwh$/.test(values[0]!) || /\b(?:30|100)\b/.test(folded)
      || /\b(?:tres|3|dois|2)\s+(?:condutores|fios)\b/.test(folded)) return part;
    return part.replace(BIPHASIC_WORD, '$1 a 3 condutores');
  }).join('')).join('\n');
}
