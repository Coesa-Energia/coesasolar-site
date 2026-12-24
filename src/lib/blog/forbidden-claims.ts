import { normalizePublicDiscountClaim, PUBLIC_DISCOUNT_LABEL, PUBLIC_DISCOUNT_PERCENT } from '../public-discount';

export const PRAZO_INICIO_DIAS = 90;

export const CONTRACT_TERMS = 'As condições do plano são apresentadas na proposta, antes da assinatura.';

export const CONTRACT_CLAIM_RULE = `Proibido em qualquer parte do artigo (texto, títulos, subtítulos, chamadas, perguntas e respostas do FAQ, resumo): fidelidade (inclusive “sem fidelidade”), prazo de contrato (12, 18, 24 ou 36 meses, ou qualquer outro), multa de contrato ou de saída (inclusive “sem multa”; multa por atraso na conta da distribuidora pode ser citada), renovação, aviso prévio, saída antecipada e cancelamento “quando quiser” ou “a qualquer momento”. Não descreva prazo, aviso nem condições de saída. Se precisar fechar o tema, escreva exatamente: “${CONTRACT_TERMS}”. Prazo para a economia começar: se citar, escreva exatamente “até ${PRAZO_INICIO_DIAS} dias após a assinatura”; nunca escreva “economia imediata”, “já na primeira fatura”, “em poucos dias”, “no próximo mês” (quando falar de economia) nem outro prazo depois da assinatura. Nunca diga que o desconto ou a economia é “garantido”. Contrato: não informe duração. Valores em reais (“Pague R$ 280 em vez de R$ 350”) só como “exemplo ilustrativo, que não é proposta”, na mesma frase ou na anterior.`;

export const DISPONIBILIDADE_RULE = 'Custo de disponibilidade (REN ANEEL 1.000/2021, art. 291): monofásica ou bifásica a 2 condutores = 30 kWh; bifásica a 3 condutores = 50 kWh; trifásica = 100 kWh. Nunca escreva bifásica com 50 kWh sem “a 3 condutores” na mesma frase, item de lista ou linha de tabela.';

export const BILLING_TEXT = 'Se a sua proposta é de boleto único, o boleto da COESA já inclui a parte da CEMIG. Se não é, você paga o boleto da COESA e também a fatura da CEMIG.';
export const BILLING_RULE = `Cobrança: nem todo contrato é de boleto único. Nunca afirme em geral que o cliente recebe um boleto só, uma conta única, que o boleto já inclui a CEMIG, nem mande “não pague”, “deixe de pagar” ou “não precisa pagar” a CEMIG. Se precisar falar disso, escreva exatamente: “${BILLING_TEXT}”.`;
export const MONEY_RULE = `Valores em reais: só como “${'exemplo ilustrativo, que não é proposta'}”, na mesma frase ou na anterior. Nunca prometa quanto o cliente vai pagar ou economizar. Com desconto “até ${PUBLIC_DISCOUNT_PERCENT}%”, o valor que a pessoa paga (a base menos o desconto) é “a partir de R$ X”, nunca “até R$ X” nem um valor fechado. “Desconto de até R$ X”, a economia e a base (energia compensada) não mudam.`;
export const DISCOUNT_RULE = `Desconto: escreva sempre “desconto de até ${PUBLIC_DISCOUNT_LABEL} sobre a energia compensada, conforme a proposta”. Nunca escreva ${PUBLIC_DISCOUNT_LABEL} (nem “vinte por cento”) sem “até” antes. Nunca apresente ${PUBLIC_DISCOUNT_LABEL} como valor fechado (“desconto de ${PUBLIC_DISCOUNT_LABEL}”, “${PUBLIC_DISCOUNT_LABEL} de desconto”, “economize ${PUBLIC_DISCOUNT_LABEL}”, “desconto fixo”) e não cite outro percentual de desconto.`;

export const INTERNAL_NOTE_RULE = 'Texto final publicado: nunca deixe nota interna, TODO, “[inserir …]”, “revisar antes”, “antes da publicação”, “é necessário conferir eventuais mudanças” ou lorem ipsum.';

export const IMAGE_CLAIM_RULE = 'Imagens, legendas e textos alternativos: nunca cite selo, certificado, certificação ou “aprovado pela ANEEL”.';

export const SALES_CTA_RULE = 'Chamadas de venda: não use “grátis”, “gratuito”, “gratuita”, “gratuitamente”, “sem custo”, “cortesia” ou suas flexões. Use “Faça sua simulação” ou “Simular economia”.';

export const INSTRUCTION_LEAK_RULE = 'Texto para o leitor: nunca deixe no artigo uma instrução de redação (“Analise…”, “Descreva o processo…”, “Fale sobre…”, “Feche com CTA…”). Escreva o próprio conteúdo da seção, em frases completas para quem lê.';

export const GUARD_RULES = [CONTRACT_CLAIM_RULE, INSTRUCTION_LEAK_RULE, INTERNAL_NOTE_RULE, DISPONIBILIDADE_RULE, IMAGE_CLAIM_RULE, DISCOUNT_RULE, BILLING_RULE, MONEY_RULE, SALES_CTA_RULE] as const;

export const GUARD_RULES_PROMPT = GUARD_RULES.map(rule => `- ${rule}`).join('\n');

const NUMBER_WORDS = '(?:um|uma|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez|onze|doze|quinze|vinte|trinta)';
const CONTRACT_NUMBERS = '(?:12|18|24|36|doze|dezoito|vinte e quatro|trinta e seis)';
const CONTRACT_TERMS_REGEX = new RegExp(
  '\\b(?:fidelidad\\w*|fideliz\\w*|multas?|renovacao|renovacoes|renovar|renovara|renovaram|renovam|renovado|renovada|renovados|renovadas'
  + '|aviso previo|saidas? antecipad[ao]s?'
  + '|(?:prazos?|vigencia|permanencia|duracao) (?:\\w+ ){0,3}(?:(?:de|do|no) )?contrato'
  + `|(?:contratos?|planos?|assinaturas?) (?:(?:minimo|minima|longo|fixo|inicial) )?(?:(?:de|com|por) )?${CONTRACT_NUMBERS}(?: a ${CONTRACT_NUMBERS})? meses`
  + `|(?:prazos?|permanencia|vigencia|carencia|duracao) (?:\\w+ ){0,6}(?:\\d+|${CONTRACT_NUMBERS})(?: a (?:\\d+|${CONTRACT_NUMBERS}))? (?:meses|mes|anos?)`
  + `|(?:contratos?|planos?|assinaturas?) (?:(?:minimo|minima|longo|fixo|inicial) )?(?:dura|durara|duram|vigora|vale por|tem duracao de|tem prazo de|e de|de|por|com) (?:\\d+|${NUMBER_WORDS}) (?:anos?|meses)`
  + `|permanencia minima|(?:sair|saida|saia|cancel\\w*|rescind\\w*|rescisao|encerr\\w*) (?:\\w+ ){0,4}${CONTRACT_NUMBERS} meses`
  + `|\\d+ (?:dias?|meses) de antecedencia|antecedencia (?:minima )?(?:de )?\\d+ (?:dias?|meses)`
  + `|${CONTRACT_NUMBERS}(?: a ${CONTRACT_NUMBERS})? meses de (?:contrato|fidelidade|permanencia|vigencia|prazo)`
  + `|${CONTRACT_NUMBERS} a ${CONTRACT_NUMBERS} meses|${CONTRACT_NUMBERS}(?: ${CONTRACT_NUMBERS})* (?:e|ou) ${CONTRACT_NUMBERS} meses)\\b`,
  'g',
);

const CLAIMS = /\b(?:sem (?:fidelidade|(?:pagar )?(?:(?:nenhuma|qualquer) )?multas?|cobranca de multas?|taxas? de cancelamento)|(?:isent[oa]s?|isencao|livres?) de multa|nao (?:ha|tem|cobra|existe) multas?|(?:cancel\w*|sair|saia)(?: \w+){0,3} (?:quando (?:voce |bem )?quis\w*|quando bem entender|a qualquer (?:momento|hora|tempo))|(?:contratos?|fidelidade) de (?:5|cinco)(?: 5| cinco)? anos)\b/g;

function normalizeForTerms(text: string): string {
  return stripMarkup(foldAccents(text.toLowerCase()), ' ').replace(/[^a-z0-9]+/g, ' ').trim();
}

const NEUTRAL_CONTEXT = /\b(?:atras\w*|distribuidora|concessionaria|cemig|conta de luz|fatura|juros|vencimento|inadimpl\w*|boleto|credit\w*|validade|painel|paineis|modulos?|retorno|investimento|vistoria|corte|instalacao|aneel|payback|inversor\w*)\b/;
const FINE_CONTRACT_CONTEXT = /\b(?:contrat\w*|plano|assinatura|rescis\w*|saida|cancel\w*|fidelidade|antecipad\w*|coesa|desistencia|permanencia|vigencia|carencia|sair|minim[ao])\b/;
const ANTECEDENCE_NEUTRAL = /\b(?:distribuidora|concessionaria|cemig|aneel)\b/;
const AMBIGUOUS_TERM = /^(?:multas?|(?:prazos?|duracao) .+|.+ de antecedencia|antecedencia .+)$/;

const TIMING_PROMISES = /\b(?:economia|economias|desconto|descontos|resultado|resultados|beneficio|beneficios) imediat[ao]s?\b/g;
const IMMEDIACY = /\b(?:(?:ja |logo )?(?:desde o|no|a partir do) (?:primeiro|1(?: ?o)?) mes|(?:sua |a )?primeira (?:fatura|conta) ja (?:vem|chega|vira|sai)|(?:ja )?(?:na|desde a|a partir da) primeira (?:fatura|conta)|(?:em|nos|dentro de) (?:poucos|alguns) (?:dias|semanas)|ja (?:paga|pagara) menos|(?:ja )?(?:no|para o) proximo mes|(?:a partir d[oa]|ja no|no|para o) mes seguinte|(?:ja )?no mes que vem|(?:a partir da|na|ja na|logo na|logo na) proxima (?:fatura|conta))\b/g;
const IMMEDIACY_SUBJECT = /\b(?:economi\w*|desconto\w*|compensa\w*|credito\w*|pag\w* menos|(?:sente|sentir\w*|ve|vera|notar\w*|percebe|perceber\w*) (?:logo )?(?:a )?(?:diferenca|economia|reducao)|(?:conta|fatura)(?: de luz)? (?:cai|cair|caira|diminui|diminuira|reduz\w*|fica (?:mais barata|menor)|vem (?:mais barata|menor)))\b/;
const DISCOUNT_START = new RegExp(`\\b(?:comeca|comecam|comecara|comecarao|passa|passam|passara|vale|valera|valer|entra|entrara|vigora|vigorara|aparece\\w*|chega\\w*|surte efeito|vira|vem|ocorre|acontece|sera aplicad[oa])(?: a (?:valer|vigorar|aparecer|economizar|contar))? (?:em|dentro de|apos|depois de|a partir de) (?:\\d+|${NUMBER_WORDS}) (?:dias?|semanas?|meses|mes)\\b`, 'g');
const GUARANTEE = /\b(?:garantid[oa]s?|garantimos|garantia de (?:desconto|economia))\b/g;
const GUARANTEE_SUBJECT = /\b(?:desconto\w*|economi\w*)\b/;
const TIMING_AFTER_SIGNING = /\b(?:(?:ate|em|dentro de|no maximo) )?(\d+) (dias?|semanas?|meses|mes) (?:apos|depois d[ea]) (?:a |o )?(?:assinatura|adesao|ativacao|contratacao)\b/g;

function timingTerms(normalized: string): string[] {
  const terms = [...(normalized.match(TIMING_PROMISES) ?? [])];
  if (IMMEDIACY_SUBJECT.test(normalized)) terms.push(...(normalized.match(IMMEDIACY) ?? []));
  if (GUARANTEE_SUBJECT.test(normalized)) terms.push(...(normalized.match(GUARANTEE) ?? []));
  if (IMMEDIACY_SUBJECT.test(normalized)) terms.push(...(normalized.match(DISCOUNT_START) ?? []));
  for (const m of normalized.matchAll(TIMING_AFTER_SIGNING)) {
    const allowed = m[1] === String(PRAZO_INICIO_DIAS) && /^dias?$/.test(m[2]!) && m[0].startsWith('ate ');
    if (!allowed) terms.push(m[0]);
  }
  return terms;
}

function termsOf(normalized: string): string[] {
  return [...new Set([...(normalized.match(CLAIMS) ?? []), ...(normalized.match(CONTRACT_TERMS_REGEX) ?? []), ...timingTerms(normalized)])];
}

const BARE_DURATION_CELL = new RegExp(`^${CONTRACT_NUMBERS}(?: (?:a|e|ou) ${CONTRACT_NUMBERS})* (?:meses|anos?)$`);

function findTableDurations(text: string): string[] {
  const found: string[] = [];
  for (const line of text.split('\n')) {
    if (!line.includes('|')) continue;
    for (const cell of line.split('|')) {
      const normalized = normalizeForTerms(cell);
      if (BARE_DURATION_CELL.test(normalized)) found.push(`prazo em tabela: ${normalized}`);
    }
  }
  return found;
}

export function findContractTerms(text: string): string[] {
  const found = new Set<string>();
  for (const sentence of text.split(/(?<=[.!?])\s+|\r?\n/)) {
    const normalized = normalizeForTerms(sentence);
    const noContract = !FINE_CONTRACT_CONTEXT.test(normalized);
    const neutral = NEUTRAL_CONTEXT.test(normalized) && noContract;
    const neutralNotice = ANTECEDENCE_NEUTRAL.test(normalized) && noContract;
    for (const term of termsOf(normalized)) {
      const freed = AMBIGUOUS_TERM.test(term) && (/antecedencia/.test(term) ? neutralNotice : neutral);
      if (!freed) found.add(term);
    }
  }
  for (const term of findTableDurations(text)) found.add(term);
  return [...found];
}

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
const FREE_SALES_CLAIM = /\b(?:gratis|gratuit[oa]s?|gratuitamente|sem custos?|cortesias?)\b/;
const SALES_INVITATION = /\b(?:simul[ea]r?|fac[ao]|solicit[ea]r?|pec[ao]|agend[ea]r?|receb[ae]r?|comec[ea]r?|clique|fale|entre em contato|quero)\b/;
const SALES_ACTION = /\b(?:simulacao|simular|simule|simula|economia|proposta|orcamento|cotacao|diagnostico|avaliacao|analise|consultoria|estudo|atendimento|conversa|equipe|especialista)\b/;
const FREE_SERVICE = /\b(?:visitas?|vistorias?|instalacao|simulacao|propostas?|orcamentos?|avaliacao|atendimento|consultoria|analise|diagnostico|estudo|cadastro|adesao|contratacao|cancelamento|frete)\b/;
const SIMULATION_LINK = /\]\(<?(?:https?:\/\/)?(?:www\.)?(?:coesaenergia|coesasolar)\.com\.br(?:\/?[?#][^\s)>]*)?\/?[>\s)]/i;

function findFreeSalesClaim(content: string): string | undefined {
  for (const block of content.split(/\r?\n\s*\r?\n/)) {
    const visible = foldAccents(stripMarkup(block, ' ').toLowerCase()).replace(/[*_`]/g, '');
    for (const sentence of visible.split(/\n(?=[ \t]*(?:[-+>]|\d+[.)])[ \t]+)|[.!?;](?=\s|$)/)) {
      const normalized = sentence.replace(/[^a-z0-9]+/g, ' ');
      const claim = normalized.match(FREE_SALES_CLAIM)?.[0];
      if (claim && ((SALES_INVITATION.test(normalized) && SALES_ACTION.test(normalized)) || FREE_SERVICE.test(normalized) || SIMULATION_LINK.test(block))) {
        return claim;
      }
    }
  }
}

export function findForbiddenArticleContent(content: string, coverAlt = ''): string | undefined {
  const withoutMarkup = (text: string) => foldAccents(stripMarkup(text, '\n'));
  const plainText = (text: string) => text.replace(/[*_`]/g, '');
  const articleText = withoutMarkup(content);
  const visibleText = plainText(articleText);
  const note = visibleText.replace(/\s+/g, ' ').match(INTERNAL_NOTE)?.[0]
    ?? (/\bTODO\s*:|\[\s*TODO\s*\]/i.test(visibleText) ? 'todo' : undefined);
  if (note) return `internal_note:${note.toLowerCase()}`;
  const salesClaim = findFreeSalesClaim(content);
  if (salesClaim) return `forbidden_sales_cta:${salesClaim}`;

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
  const bare = bareDiscountOffsets(plainText(withoutMarkup(discountText)))[0];
  if (bare !== undefined) return `fixed_discount_claim:${PUBLIC_DISCOUNT_LABEL} sem até`;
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

const PCT = `${PUBLIC_DISCOUNT_PERCENT}\\s*%`;
const FIXED_DISCOUNT_FORMS = [
  new RegExp(`(?<!\\p{L})(teto de\\s+|at[eé]\\s+)?(desconto)(?:\\s+fixo)?(\\s+de\\s+)(at[eé]\\s+)?(${PCT})`, 'giu'),
  new RegExp(`(?<!\\p{L})(economize)(\\s+)(at[eé]\\s+)?(${PCT})`, 'giu'),
];
const FIXED_DISCOUNT_SUFFIX = new RegExp(`(?<![\\p{L}\\d])(teto de\\s+|at[eé]\\s+)?(${PCT})(\\s+(?:de desconto|off)(?!\\p{L}))`, 'giu');

const DISCOUNT_CONTEXT = /\b(?:desconto|descontos|economi\w*|abatimento|off|reducao|reduz\w*)\b/;
const FRACTION_CONTEXT = /\b(?:desconto|descontos|economi\w*|abatimento|off|conta|contas|fatura|faturas|paga|pague|pagar|coesa)\b/;
const THIRD_PARTY_CONTEXT = /\b(?:aneel|(?:tarifa\w*|distribuidora\w*|cemig)(?: \w+){0,3} (?:teve|tiveram|reduziu|reduziram|reajustou|aumentou|elevou|baixou|subiu|subiram|cobra\w*)|bandeira\w*|reajuste\w*|imposto\w*|icms|residencias|domicilios|brasileir\w*|mercado|setor|pesquisa\w*|estudo\w*|governo|inflacao)\b/;
const OWN_OFFER_CONTEXT = /\b(?:economiza|economize|voce (?:tem|ganha|paga)(?: \w+){0,2} (?:desconto|economia|menos)|coesa|assinatura|energia compensada|plano|proposta|nosso|nossa)\b/;
const BARE_PERCENT = new RegExp(`(?<![\\p{L}\\d.,%])(?:${PUBLIC_DISCOUNT_PERCENT}\\s*%|vinte por cento|20 por cento|um quinto|um em cada cinco|1\\s*/\\s*5(?![\\d]))`, 'giu');

function sentenceAround(text: string, offset: number): { start: number; end: number } {
  let start = offset;
  while (start > 0 && !/[.!?\n]/.test(text[start - 1]!)) start--;
  let end = offset;
  while (end < text.length && !/[.!?\n]/.test(text[end]!)) end++;
  return { start, end };
}

function bareDiscountOffsets(text: string, paraConsertar = false): number[] {
  const offsets: number[] = [];
  for (const m of text.matchAll(BARE_PERCENT)) {
    if (paraConsertar && /[*_`]/.test(text[m.index! - 1] ?? '')) continue;
    const { start, end } = sentenceAround(text, m.index!);
    const sentence = foldAccents(text.slice(start, end).toLowerCase());
    const plainSentence = sentence.replace(/[^a-z0-9]+/g, ' ');
    const fraction = /^(?:um quinto|um em cada cinco|1\s*\/\s*5)$/i.test(m[0]);
    if (!(fraction ? FRACTION_CONTEXT : DISCOUNT_CONTEXT).test(plainSentence)) continue;
    if (THIRD_PARTY_CONTEXT.test(plainSentence) && !OWN_OFFER_CONTEXT.test(plainSentence)) continue;
    const before = foldAccents(text.slice(start, m.index!).toLowerCase()).replace(/[^a-z0-9]+/g, ' ');
    if (/\b(?:ate|teto de)\b(?: \w+){0,3} $/.test(before)) continue;
    offsets.push(m.index!);
  }
  return offsets;
}

export function qualifyFixedDiscount(text: string): string {
  let result = text.replace(FIXED_DISCOUNT_FORMS[0]!, (match, before, word, de, ate, pct) =>
    before || ate ? match : `${word}${de}até ${pct}`);
  result = result.replace(FIXED_DISCOUNT_FORMS[1]!, (match, word, space, ate, pct) =>
    ate ? match : `${word}${space}até ${pct}`);
  result = result.replace(FIXED_DISCOUNT_SUFFIX, (match, before, pct, rest) => before ? match : `até ${pct}${rest}`);
  const offsets = bareDiscountOffsets(result, true);
  for (const offset of offsets.reverse()) result = `${result.slice(0, offset)}até ${result.slice(offset)}`;
  return removeGuarantee(result);
}

const GUARANTEE_COPULA = /(?<!\p{L})(?:é|e|está|esta|fica|será|sera|são|sao|estão|estao|serão|serao)\s+garantid([oa])(s?)(?!\p{L})/giu;
const GUARANTEE_BARE = /\s*(?<!\p{L})garantid[oa]s?(?!\p{L})/giu;

function removeGuarantee(text: string): string {
  return text.split('\n').map(line => line.split(/(?<=[.!?;])(?=\s)/).map(part => {
    const plain = foldAccents(part.toLowerCase());
    if (!GUARANTEE_SUBJECT.test(plain) || plain.search(GUARANTEE) < 0) return part;
    const plural = /(?<!\p{L})(?:são|sao|estão|estao|serão|serao)\s+garantid/iu.test(part);
    return part
      .replace(GUARANTEE_COPULA, () => (plural ? 'dependem da proposta' : 'depende da proposta'))
      .replace(GUARANTEE_BARE, '');
  }).join('')).join('\n');
}

const MONEY = /R\$\s?\d|\d[\d.,]*\s+reais\b/i;
const MONEY_VERBS = /\b(?:cai|cair|cairia|caira|ficaria|ficara|vira|viria|reduz|reduziria|baixa|baixaria|sobra|sobraria)\b/;
const MONEY_CONTEXT = /\b(?:pague|paga|pagar|pagara|pagando|sua conta|sua fatura|economi\w*|desconto\w*|em vez de)\b/;

function hasMoneyContext(plain: string): boolean {
  return MONEY_CONTEXT.test(plain) || MONEY_VERBS.test(plain);
}
const MONEY_EXAMPLE = /\bexemplo ilustrativo (?:que )?nao e (?:uma )?proposta\b/;
const MONEY_EXAMPLE_TEXT = 'Exemplo ilustrativo, que não é proposta';

function plainOf(text: string): string {
  return foldAccents(text.toLowerCase()).replace(/[^a-z0-9$]+/g, ' ');
}

function scanMoneyExamples(text: string): { text: string; found: string[] } {
  const found: string[] = [];
  let previous = '';
  const parts = text.split(/(\n[ \t]*\n)/);
  const out = parts.map(block => {
    if (/^\n[ \t]*\n$/.test(block)) return block;
    const lines = block.split('\n');
    if (lines.some(line => line.includes('|'))) {
      const plain = plainOf(block);
      const covered = MONEY_EXAMPLE.test(plain.replace(/\$/g, '')) || MONEY_EXAMPLE.test(previous);
      previous = plain;
      if (covered || !MONEY.test(block) || !hasMoneyContext(plain)) return block;
      found.push(block.trim().slice(0, 60));
      return `${MONEY_EXAMPLE_TEXT}.\n\n${block}`;
    }
    return lines.map(line => {
      if (/^\s*#/.test(line)) {
        previous = plainOf(line);
        return line;
      }
      return line.split(/(?<=[.!?;])(?=\s)/).map(part => {
        const plain = plainOf(part);
        const covered = MONEY_EXAMPLE.test(plain) || MONEY_EXAMPLE.test(previous);
        previous = plain;
        if (covered || !MONEY.test(part) || !hasMoneyContext(plain)) return part;
        found.push(part.trim().slice(0, 60));
        const lead = part.match(/^\s*(?:(?:[-+*]|\d+[.)])\s+)?(?:[*_]{1,2})?/)?.[0] ?? '';
        const rest = part.slice(lead.length);
        const lowered = /^\p{Lu}\p{Ll}/u.test(rest) ? rest.charAt(0).toLowerCase() + rest.slice(1) : rest;
        previous = plainOf(MONEY_EXAMPLE_TEXT);
        return `${lead}${MONEY_EXAMPLE_TEXT}: ${lowered}`;
      }).join('');
    }).join('\n');
  });
  return { text: out.join(''), found };
}


const BILLING_SINGLE = /\b(?:(?:um|1|uma) (?:boleto|fatura|conta|cobranca|pagamento) (?:so|unic[oa])|(?:boleto|fatura|conta|cobranca|pagamento) unic[oa]|unic[oa] (?:boleto|fatura|conta|cobranca|pagamento)|(?:so|apenas) (?:um|1|uma) (?:boleto|fatura|conta|cobranca|pagamento)|(?:conta|fatura|cobranca) (?:da cemig|da distribuidora) (?:some|desaparece|acaba|deixa de existir|e substituida)|(?:paga|pagara|pague|pagar) (?:somente|apenas|so) (?:a |para a |ao |o boleto da )?coesa|(?:so|somente|apenas) (?:precisa |precisara |tem que |basta )?(?:paga|pagar|pague|pagara)(?: o boleto da| o boleto| a| para a| ao)? coesa|basta pagar (?:o boleto da |a )?coesa|(?:coesa|boleto da coesa) (?:substitui|elimina|dispensa) (?:a |o )?(?:conta|fatura|boleto|cobranca)(?: da cemig| de energia)?|(?:boleto|fatura|conta)(?: da coesa| coesa)? (?:ja )?(?:inclui|incluira|traz|embute|engloba|cobre|tem)(?: tambem| ja)? (?:a |o |as |os |toda a |todo o )?(?:parte |valor |conta |fatura |cobranca )?(?:da |de |do )?(?:cemig|distribuidora|concessionaria|energia da rede))\b/;
const BILLING_STOP = /\b(?:(?:nao|nunca|jamais) (?!(?:significa|quer dizer|implica|obriga|equivale|e sinonimo)\b)(?:\w+ )?(?:pague|pagar|paga|pagara|pagam|paguem|pagaras|precisa pagar|precisara pagar|precisa mais pagar|tem que pagar|tera que pagar|vai pagar|vai precisar pagar)(?: mais)?|deix(?:e|a|ara|ando) de pagar|dispens(?:a|ou|ara|ando) (?:o )?pagamento|esqueca|chega de pagar)\b(?:[^.!?;]{0,40})\b(?:cemig|distribuidora|concessionaria|conta de luz|fatura de energia)\b/;
const BILLING_GONE = /\b(?:nao ha mais|nao existe mais|acabou) (?:a |o )?(?:conta|fatura|boleto|cobranca)(?: d[ae]s?)? (?:cemig|distribuidora)\b/;
const BILLING_EMBED = /\b(?:cobranca|mensalidade|boleto|parcela|pagamento|valor)\b[^.!?;]{0,25}\bcoesa\b[^.!?;]{0,80}\b(?:const[ao]r?|vem|vir|aparec\w+|segue|vai|cobrad[ao]|incluid[ao]|embutid[ao]|lancad[ao]|somad[ao])\b[^.!?;]{0,60}\b(?:fatura|conta|boleto)\b[^.!?;]{0,15}\b(?:da )?(?:cemig|distribuidora|concessionaria)\b|\b(?:fatura|conta|boleto) da (?:cemig|distribuidora|concessionaria)\b[^.!?;]{0,60}\b(?:vem|const\w+|aparec\w+|inclu\w+|embut\w+|junto)\b[^.!?;]{0,60}\bcoesa\b/;
const BILLING_MENSALIDADE = /\b(?:mensalidade|cobranca|parcela|boleto|valor|pagamento)\b[^.!?;]{0,40}\bcoesa\b[^.!?;]{0,50}\b(?:embutid\w+|incluid\w+|inclus\w+|const\w+|junto|somad\w+|lancad\w+)\b[^.!?;]{0,40}\b(?:conta|fatura)(?: de (?:luz|energia))?\b|\b(?:conta|fatura) de (?:luz|energia)\b[^.!?;]{0,30}\b(?:inclui|incluira|traz|embute|cobra|const\w+)\b[^.!?;]{0,50}\bcoesa\b/;
const BILLING_SEPARATE = /\b(?:duas cobrancas|duas contas|dois boletos|duas faturas|separad[ao]s?|em separado|separadamente|a parte(?! (?:que|qu\w+|d[aeo]s?|mais|menos)\b))\b/;
const BILLING_NEG_EMBED = /\b(?:nao|nunca|jamais) (?:\w+ )?(?:vem|vir|const\w+|aparec\w+|segue|vai|inclui\w*|incluid\w+|embut\w+|somad\w+|lancad\w+|cobrad\w+)\b(?: \w+){0,6} (?:fatura|conta|boleto)(?: \w+){0,2} (?:cemig|distribuidora|concessionaria|luz|energia)\b/;
const BILLING_NO_CEMIG = /\b(?:(?:deixa|deixe|deixara|deixam|deixando) de receber|nao (?:recebe|recebera|vai (?:mais )?receber|recebem)(?: mais)?|para de receber|nunca mais recebe|deixa de chegar|nao chega mais)\b[^.!?;]{0,40}\b(?:conta|fatura|boleto|cobranca)\b[^.!?;]{0,15}\b(?:da |de )?(?:cemig|distribuidora|concessionaria|luz)\b/;
const BILLING_WORRY = /\b(?:nao|nunca|jamais) (?:precisa|precisara|tem que|tera que|vai precisar) (?:mais )?(?:se preocupar|lembrar|pensar) (?:com|de|em|na|no|da|do|nas|nos|das|dos) (?:pagar )?(?:a |o |as |os )?(?:sua |seu |suas |seus )?(?:contas?|faturas?|boletos?|pagamentos?)(?: de (?:luz|energia)| d[ae]s? (?:cemig|distribuidora|concessionaria))\b(?! (?:continua|chega|segue|vem|normal))/;
const BILLING_CONDITIONAL = /\bse (?:a |sua |a sua )?(?:sua )?proposta\b/;

function billingHit(plain: string): boolean {
  if (BILLING_STOP.test(plain) || BILLING_GONE.test(plain) || BILLING_NO_CEMIG.test(plain) || BILLING_WORRY.test(plain)) return true;
  const withoutNegation = plain.replace(new RegExp(BILLING_NEG_EMBED, 'g'), ' ');
  if ((BILLING_EMBED.test(withoutNegation) || BILLING_MENSALIDADE.test(withoutNegation)) && !BILLING_SEPARATE.test(plain) && !BILLING_CONDITIONAL.test(plain)) return true;
  return BILLING_SINGLE.test(plain) && !BILLING_CONDITIONAL.test(plain);
}

function scanBilling(text: string, fix: boolean): { text: string; found: string[] } {
  const found: string[] = [];
  let used = text.includes(BILLING_TEXT);
  const out = text.split('\n').map(line => {
    if (/^\s*#/.test(line) || line.includes('|')) {
      if (!billingHit(plainOf(line))) return line;
      found.push(line.trim().slice(0, 60));
      return fix ? line.split('|').map(cell => (cell.trim() === '' ? cell : ` ${CONTRACT_CELL} `)).join('|') : line;
    }
    const kept = line.split(/(?<=[.!?;])(?=\s)/).map(part => {
      if (!billingHit(plainOf(part))) return part;
      found.push(part.trim().slice(0, 60));
      if (!fix) return part;
      if (used) return '';
      used = true;
      const prefix = part.match(/^\s*(?:(?:[-+*]|\d+[.)])\s+)?/)?.[0] ?? '';
      return `${prefix}${BILLING_TEXT}`;
    }).join('');
    return kept;
  });
  return { text: out.join('\n'), found };
}

export function findBillingClaims(text: string): string[] {
  return scanBilling(text, false).found;
}

export function qualifyBillingClaims(text: string): string {
  return scanBilling(text, true).text;
}


const PAID_CONTEXT = /\b(?:desconto\w*|economi\w*|compensad\w*)\b/;
const PAID_MAX = /\b(?:maximo|maxima)\b/;
const PAID_AMOUNT = /r\$\s?(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?/g;
const PAID_SUBJECT = /\b(?:desconto\w*|economi\w*|reducao|reducoes|diferenca|abatimento|beneficio)\b/;
const PAID_KWH = /^\s*(?:por|\/)\s*kwh\b/;
const PAID_SKIP_AFTER = /^\s*(?:a menos|de desconto|de economia|de reducao|de diferenca|ao ano|por ano|no ano|em 12 meses|a mais)\b/;
const PAID_ALREADY = /\b(?:a partir de|no minimo|minimo de|pelo menos)\s*$/;
const PAID_FALL = /\b(?:cai|cair|cairia|caira|diminui|diminuira|diminuiria|reduz|reduzira|reduziria|baixa|baixara|baixaria|desce|descera|desceria|vai|iria|ira|passa|passara|passaria)\s+(?:para|a)\s+$/;
const PAID_EVIDENCE = /\b(?:pag\w*|cust\w*|fica\w*|seria|sera|passa\w*|cai\w*|cair\w*|sobra\w*|levaria|leva|ou seja)\b/;
const PAID_THRESHOLD = /\b(?:acima|abaixo|menos|mais|maior|menor|superior|inferior|minimo|maximo)\s+(?:de|que|a)?\s*$|\bmin\w*\s+(?:de\s+)?$/;
const PAID_ALTERNATIVE = /r\$\s?[\d.,]+\s*(?:,|ou|e)\s*$/;
const PAID_APPROX = /\b(?:cerca de|aproximadamente|em torno de|por volta de)\s+$/;
const PAID_CONNECTORS = /(?:\b(?:em|de|a|para|ate)\s+){1,2}$/;

function paidAmount(m: RegExpMatchArray): number {
  return Number(`${m[1]!.replace(/\./g, '')}.${(m[2] ?? '0').padEnd(2, '0')}`);
}

function scanPaidFloor(text: string, fix: boolean): { text: string; found: string[] } {
  const found: string[] = [];
  const out = text.split(/(\n[ \t]*\n)/).map(block => {
    if (/^\n[ \t]*\n$/.test(block) || block.includes('|')) return block;
    const folded = foldAccents(block.toLowerCase());
    if (folded.length !== block.length || !PAID_CONTEXT.test(folded) || PAID_MAX.test(folded)) return block;
    const amounts = [...folded.matchAll(PAID_AMOUNT)]
      .filter(m => !PAID_KWH.test(folded.slice(m.index! + m[0].length)))
      .map(m => ({ m, value: paidAmount(m) }));
    const near = (x: number, y: number) => Math.abs(x - y) <= 0.05;
    const edits: Array<{ start: number; end: number; text: string }> = [];
    for (const v of amounts) {
      if (v.value <= 0) continue;
      const outros = amounts.filter(w => w !== v && w.value > 0 && !near(w.value, v.value));
      const hasBase = outros.some(w => near(v.value, w.value * 0.8));
      const actsAsBase = outros.some(w => near(w.value, v.value * 0.8) || near(w.value, v.value * 0.2));
      const isDiscount = outros.some(w => near(v.value, w.value * 0.2));
      if (!hasBase || actsAsBase || isDiscount) continue;
      const start = v.m.index!;
      const end = start + v.m[0].length;
      if (PAID_SKIP_AFTER.test(folded.slice(end))) continue;
      const clause = folded.slice(0, start).split(/[.;:!?\n]|,(?!\d)/).pop() ?? '';
      if (PAID_SUBJECT.test(clause)) continue;
      const before = folded.slice(0, start);
      if (PAID_ALREADY.test(before) || PAID_THRESHOLD.test(before) || PAID_ALTERNATIVE.test(before)) continue;
      const sentence = folded.slice(0, start).split(/[.;:!?\n]/).pop() ?? '';
      if (!PAID_EVIDENCE.test(sentence)) continue;
      found.push(block.slice(Math.max(0, start - 30), end).trim());
      const fall = before.match(PAID_FALL);
      if (fall) {
        const verbo = fall[0].trim().split(/\s+/)[0]!;
        const forma = /ria$/.test(verbo) ? 'ficaria' : /(?:ra|ira)$/.test(verbo) ? 'ficara' : /^(?:cair|baixar)$/.test(verbo) ? 'ficar' : 'fica';
        edits.push({ start: start - fall[0].length, end: start, text: `${forma} a partir de ` });
        continue;
      }
      const aprox = before.match(PAID_APPROX);
      if (aprox) {
        edits.push({ start: start - aprox[0].length, end: start, text: 'a partir de ' });
        continue;
      }
      const conectores = before.match(PAID_CONNECTORS);
      if (conectores && /\b(?:compensada|conta|fatura|energia|consumo|tarifa|base)\s+de\s+$/.test(before)) continue;
      const corte = conectores ? start - conectores[0].length : start;
      const espaco = corte > 0 && /[\p{L}\p{N}.,;:!?%]/u.test(block[corte - 1]!) ? ' ' : '';
      edits.push({ start: corte, end: start, text: `${espaco}a partir de ` });
    }
    if (!fix || edits.length === 0) return block;
    let fixed = block;
    for (const e of edits.sort((x, y) => y.start - x.start)) fixed = `${fixed.slice(0, e.start)}${e.text}${fixed.slice(e.end)}`;
    return fixed;
  });
  return { text: out.join(''), found };
}

export function findPaidFloorClaims(text: string): string[] {
  return scanPaidFloor(text, false).found;
}

export function qualifyPaidFloor(text: string): string {
  return scanPaidFloor(text, true).text;
}

export function findMoneyClaims(text: string): string[] {
  return scanMoneyExamples(text).found;
}

export function qualifyMoneyExamples(text: string): string {
  return scanMoneyExamples(text).text;
}

const BRAND_NAME_SPOTS = /(\]\([^)\s]*\))|(https?:\/\/[^\s)]+)|\bCoesa Solar\b/gi;

export function qualifyBrandName(text: string): string {
  return text.replace(BRAND_NAME_SPOTS, (match, markdownTarget?: string, bareUrl?: string) => (markdownTarget || bareUrl ? match : 'COESA'));
}

const LEAK_STRONG_VERB = /^(?:descreva|escreva|mencione|inclua|insira|adicione|acrescente|coloque|cite|traga|liste|aborde|destaque|contextualize|introduza|fale sobre|feche com|termine com|finalize com|conclua com|encerre com)\b/;
const LEAK_TELEGRAPHIC_VERB = /^(?:analise|explique|apresente|resuma|detalhe|discuta|explore|comente)\s+(?!(?:a|o|as|os|um|uma|sua|seu|suas|seus|essa|esse|essas|esses|esta|este|estas|estes|que|como|se)\b)/;
const LEAK_META = /\b(?:cta|call to action|h2|h3|palavra chave principal|meta description)\b/;
const READER_MARK = /\b(?:voce|vc|sua|seu|suas|seus|seja|sejam|no simulador|na simulacao|no site|a seguir|antes de|depois de|para (?:ver|saber|entender|calcular|simular|conferir|descobrir|comparar|escolher|decidir|fazer|ter|garantir|evitar)|quando|caso|se)\b/;

function isInstructionSentence(sentence: string): boolean {
  const normalized = normalizeForTerms(sentence).replace(/^\d+ /, '');
  if (normalized === '') return false;
  if (LEAK_META.test(normalized)) return true;
  if (READER_MARK.test(normalized)) return false;
  return LEAK_STRONG_VERB.test(normalized) || LEAK_TELEGRAPHIC_VERB.test(normalized);
}

function paragraphLeaks(block: string): string[] {
  if (/^\s*#/.test(block)) return [];
  return block.split(/(?<=[.!?…])\s+|\r?\n/).filter(isInstructionSentence).map(sentence => sentence.trim().slice(0, 80));
}

export function findInstructionLeak(text: string): string[] {
  return text.split(/\r?\n\s*\r?\n/).flatMap(paragraphLeaks);
}

const LIST_LINE = /^\s*(?:[-*+]|\d+[.)])\s+/;

function letterCount(block: string): number {
  return (foldAccents(block).replace(/!\[[^\]]*\]\([^)]*\)/g, '').match(/[a-zA-Z]/g) ?? []).length;
}

export function removerInstrucaoVazada(text: string): string {
  const blocks = text.split(/(\r?\n\s*\r?\n)/);
  const items: Array<{ text: string; sep: string }> = [];
  for (let i = 0; i < blocks.length; i += 2) items.push({ text: blocks[i] ?? '', sep: blocks[i + 1] ?? '' });
  const dropped = new Set<number>();
  const emptied = new Set<number>();
  let heading = -1;
  items.forEach((item, index) => {
    if (/^\s*#{1,6}\s/.test(item.text)) {
      heading = index;
      return;
    }
    const lines = item.text.split(/\r?\n/);
    if (lines.length > 0 && lines.every(line => LIST_LINE.test(line))) {
      const kept = lines.filter(line => !isInstructionSentence(line));
      if (kept.length === lines.length) return;
      if (kept.length > 0) {
        item.text = kept.join('\n');
        return;
      }
    } else if (paragraphLeaks(item.text).length === 0) {
      return;
    }
    dropped.add(index);
    if (heading >= 0) emptied.add(heading);
  });
  const level = (index: number) => (/^\s*(#{1,6})\s/.exec(items[index]!.text)?.[1] ?? '').length;
  for (const index of emptied) {
    const nivel = level(index);
    let fim = index + 1;
    let tem = false;
    while (fim < items.length && !(level(fim) > 0 && level(fim) <= nivel)) {
      if (level(fim) === 0 && !dropped.has(fim) && letterCount(items[fim]!.text) >= 20) tem = true;
      if (level(fim) > 0 && level(fim) > nivel) tem = true;
      fim++;
    }
    if (tem) continue;
    for (let k = index; k < fim; k++) dropped.add(k);
  }
  const kept = items.filter((_, index) => !dropped.has(index));
  if (kept.length === items.length && items.every((item, index) => item.text === blocks[index * 2])) return text;
  return kept.map((item, index) => item.text + (index < kept.length - 1 ? (item.sep || '\n\n') : '')).join('');
}

export function findGuardError(text: string): string | undefined {
  const [claim] = findContractTerms(text);
  if (claim) return `forbidden_contract_claim:${claim}`;
  const [leak] = findInstructionLeak(text);
  if (leak) return `instruction_leak:${leak}`;
  const [billing] = findBillingClaims(text);
  if (billing) return `billing_claim:${billing}`;
  const [paid] = findPaidFloorClaims(text);
  if (paid) return `paid_claim:${paid}`;
  const [money] = findMoneyClaims(text);
  if (money) return `money_claim:${money}`;
  return findForbiddenArticleContent(normalizePublicDiscountClaim(text));
}

export function ruleForGuardError(error: string): string {
  if (error.startsWith('forbidden_contract_claim:')) return CONTRACT_CLAIM_RULE;
  if (error.startsWith('instruction_leak:')) return INSTRUCTION_LEAK_RULE;
  if (error.startsWith('internal_note:')) return INTERNAL_NOTE_RULE;
  if (error === 'unqualified_biphasic_50_kwh') return DISPONIBILIDADE_RULE;
  if (error.startsWith('forbidden_image_claim:')) return IMAGE_CLAIM_RULE;
  if (error.startsWith('fixed_discount_claim:')) return DISCOUNT_RULE;
  if (error.startsWith('money_claim:') || error.startsWith('paid_claim:')) return MONEY_RULE;
  if (error.startsWith('billing_claim:')) return BILLING_RULE;
  if (error.startsWith('forbidden_sales_cta:')) return SALES_CTA_RULE;
  return GUARD_RULES_PROMPT;
}

export const CONTRACT_CELL = 'Consulte a proposta';
export const CONTRACT_HEADING = 'Condições do plano';
export const CONTRACT_QUESTION = 'Onde vejo as condições do plano?';

export type ContractCleanState = { used: boolean };

export function qualifyContractClaims(text: string, state: ContractCleanState = { used: false }): string {
  if (findContractTerms(text).length === 0) return text;
  const lines: string[] = [];
  for (const line of text.split('\n')) {
    if (findContractTerms(line).length === 0) {
      lines.push(line);
      continue;
    }
    if (/^\s*#/.test(line)) {
      lines.push(`${line.match(/^\s*#+/)?.[0] ?? '##'} ${line.trim().endsWith('?') ? CONTRACT_QUESTION : CONTRACT_HEADING}`);
      continue;
    }
    if (line.includes('|')) {
      lines.push(line.split('|').map(cell => (cell.trim() === '' ? cell : ` ${CONTRACT_CELL} `)).join('|'));
      continue;
    }
    const indent = line.match(/^\s*/)?.[0] ?? '';
    const kept = line.split(/(?<=[.!?;])(?=\s)/).map(part => {
      if (findContractTerms(part).length === 0) return part;
      if (state.used) return '';
      state.used = true;
      const prefix = part.match(/^\s*(?:(?:[-+*]|\d+[.)])\s+)?/)?.[0] ?? '';
      return `${prefix}${CONTRACT_TERMS}`;
    }).join('');
    if (kept.trim() !== '') lines.push(kept.startsWith(indent) ? kept : `${indent}${kept.trimStart()}`);
  }
  const cleaned = lines.join('\n');
  return cleaned.trim() === '' ? CONTRACT_TERMS : cleaned;
}

export function repairGuardedText(text: string, options: { contract: boolean; state?: ContractCleanState }): string {
  const repaired = qualifyMoneyExamples(qualifyPaidFloor(qualifyBillingClaims(qualifyFixedDiscount(normalizePublicDiscountClaim(qualifyBiphasic50Kwh(text))))));
  return options.contract ? qualifyContractClaims(repaired, options.state) : repaired;
}
