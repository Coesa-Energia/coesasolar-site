import { describe, expect, it } from 'vitest';
import { CONTRACT_TERMS, findForbiddenArticleContent, findForbiddenClaims } from './forbidden-claims';

describe('findForbiddenClaims', () => {
  it.each([
    ['Plano SEM FIDELIDÁDE', 'sem fidelidade'],
    ['Sem **multa**', 'sem multa'],
    ['Sem taxa de cancelamento', 'sem taxa de cancelamento'],
    ['CANCELE QUANDO QUISER', 'cancele quando quiser'],
    ['Você pode cancelar quando quiser.', 'cancelar quando quiser'],
    ['Você cancela quando quiser.', 'cancela quando quiser'],
    ['Cancelem quando quiserem.', 'cancelem quando quiserem'],
    ['Você pode cancelá-lo quando quiser.', 'cancela lo quando quiser'],
    ['Cancele quando você quiser', 'cancele quando voce quiser'],
    ['cancelar sua assinatura quando quiser', 'cancelar sua assinatura quando quiser'],
    ['cancelar o serviço quando quiser', 'cancelar o servico quando quiser'],
    ['Contrato de cinco (5) anos', 'contrato de cinco 5 anos'],
    ['contrato de 5 anos', 'contrato de 5 anos'],
    ['Contrato de cincó anos', 'contrato de cinco anos'],
    ['Contratos de 5 (cinco) anos', 'contratos de 5 cinco anos'],
    ['fidelidade de 5 anos', 'fidelidade de 5 anos'],
    ['fidelidade de cinco anos', 'fidelidade de cinco anos'],
    ['sem<br>multa', 'sem multa'],
    ['sem <u>multa</u>', 'sem multa'],
    ['sem <mark>multa</mark>', 'sem multa'],
    ['sem mu<mark data-text="a > b">lt</mark>a', 'sem multa'],
    ['sem [taxa](https://exemplo.com) de cancelamento', 'sem taxa de cancelamento'],
  ])('detecta %s', (text, claim) => {
    expect(findForbiddenClaims(text)).toEqual([claim]);
  });

  it.each([
    CONTRACT_TERMS,
    'a multa por saída antecipada é proporcional ao tempo restante',
    'você pode acompanhar a geração a qualquer momento no aplicativo',
    'o cancelamento antes do prazo gera multa',
    'Fidelidade de 12 a 36 meses.',
    'Multa de 20%.',
    'Contrato de 15 anos.',
    'Payback em cinco anos.',
    'Garantia de 5 anos dos painéis.',
    'Você pode cancelar a qualquer momento com multa.',
  ])(
    'permite %s', text => expect(findForbiddenClaims(text)).toEqual([]),
  );

  it.each([
    ['pode cancelar sem pagar multa', 'sem pagar multa'],
    ['cancelar sem pagar nenhuma multa', 'sem pagar nenhuma multa'],
    ['sair sem pagar multa', 'sem pagar multa'],
    ['sem cobrança de multa', 'sem cobranca de multa'],
    ['isento de multa', 'isento de multa'],
    ['livre de multa', 'livre de multa'],
    ['não há multa', 'nao ha multa'],
    ['não tem multa', 'nao tem multa'],
    ['nao cobra multa', 'nao cobra multa'],
    ['sem nenhuma multa', 'sem nenhuma multa'],
    ['cancele a qualquer momento', 'cancele a qualquer momento'],
    ['pode cancelar a qualquer hora', 'cancelar a qualquer hora'],
    ['cancelar a qualquer tempo', 'cancelar a qualquer tempo'],
    ['cancelamento a qualquer momento', 'cancelamento a qualquer momento'],
    ['cancelar quando bem entender', 'cancelar quando bem entender'],
    ['sair quando quiser', 'sair quando quiser'],
    ['sair a qualquer momento', 'sair a qualquer momento'],
  ])('detecta variantes de %s', (text, claim) => {
    const unaccented = text.normalize('NFD').replace(/\p{M}/gu, '');
    for (const variant of [text, unaccented, text.toUpperCase().replace(' ', '<br>\n<strong>') + '</strong>']) {
      expect(findForbiddenClaims(variant)).toEqual([claim]);
    }
  });

  it.each([
    ['energia-solar-sem-multa', 'sem multa'],
    ['cancele-a-qualquer-momento', 'cancele a qualquer momento'],
  ])('detecta promessa no slug %s', (slug, claim) => {
    expect(findForbiddenClaims(slug)).toEqual([claim]);
  });

  it('detecta ambas as promessas juntas', () => {
    expect(findForbiddenClaims('pode cancelar a qualquer momento sem multa'))
      .toEqual(['cancelar a qualquer momento', 'sem multa']);
  });

  it('devolve todas as promessas distintas', () => {
    expect(findForbiddenClaims('Sem multa, sem fidelidade e sem multa.')).toEqual(['sem multa', 'sem fidelidade']);
  });
});

describe('findForbiddenArticleContent', () => {
  it.each([
    'antes da publicação', 'é necessário conferir eventuais mudanças', 'nota interna',
    'revisar antes', 'TODO', '[inserir', 'lorem ipsum',
  ])('bloqueia a nota interna %s', note => {
    expect(findForbiddenArticleContent(note)).toBe(`internal_note:${note.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()}`);
  });

  it.each([
    'A ligação bifásica cobra 50 kWh.',
    'A ligação bifásica cobra\n50 kWh.',
    '| Bifásica | 50 kWh |\n| Trifásica a 3 fios | 100 kWh |',
    'A ligação bifásica cobra 50 kWh. A ligação pode ter três fios.',
  ])('bloqueia 50 kWh sem ressalva em %s', content => {
    expect(findForbiddenArticleContent(content)).toBe('unqualified_biphasic_50_kwh');
  });

  it.each([
    ['![Selo oficial](/foto.webp)', 'selo'],
    ['![Painéis](/foto.webp "Certificado oficial")', 'certificado'],
    ['![Painéis](/foto.webp)\n\n*Certificação oficial*', 'certificacao'],
    ['<img src="/foto.webp" alt="Selo">', 'selo'],
    ['<figcaption>Aprovado pela ANEEL</figcaption>', 'aprovado pela aneel'],
  ])('bloqueia alegação em %s', (content, claim) => {
    expect(findForbiddenArticleContent(content)).toBe(`forbidden_image_claim:${claim}`);
  });

  it.each(['20% de desconto', 'desconto de 20%'])('bloqueia desconto fixo em %s', claim => {
    expect(findForbiddenArticleContent(`Receba **${claim}**.`)).toBe(`fixed_discount_claim:${claim}`);
  });

  it.each([
    'Conteúdo conferido em 08/12/2026. As regras podem mudar; consulte sempre o texto compilado da ANEEL.',
    'Todo consumidor pode consultar a fatura.',
    'Monofásica ou bifásica a 2 fios: 30 kWh',
    'Bifásica a 3 fios | 50 kWh',
    'A modalidade bifásica a três fios usa 50 kWh.',
    'A ligação bifásica com 3 condutores usa 50 kWh.',
    'A ligação bifásica com três condutores usa 50 kWh.',
    'A ligação bifásica usa 30 kWh. O exemplo de consumo usa 50 kWh.',
    'O selo indica a eficiência do equipamento. ![Painéis da fazenda solar](/foto.webp)',
    'Até **20% de desconto** sobre a energia compensada.',
    'Desconto de até 20% sobre a energia compensada.',
    'R$ 400 × 20%',
    'teto de 20%',
  ])('permite %s', content => {
    expect(findForbiddenArticleContent(content, 'Painéis solares')).toBeUndefined();
  });
});
