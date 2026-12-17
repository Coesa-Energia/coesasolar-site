import { describe, expect, it } from 'vitest';
import { CONTRACT_TERMS, findForbiddenArticleContent, findForbiddenClaims, qualifyBiphasic50Kwh, qualifyFixedDiscount } from './forbidden-claims';
import { normalizePublicDiscountClaim } from '../public-discount';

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
    ['cancele a qualquer momento com multa zero', 'cancele a qualquer momento'],
    ['sair a qualquer momento com multa reduzida', 'sair a qualquer momento'],
    ['Você pode cancelar a qualquer momento com multa.', 'cancelar a qualquer momento'],
    ['saia quando quiser', 'saia quando quiser'],
    ['saia a qualquer momento', 'saia a qualquer momento'],
    ['sem cobrança de multas', 'sem cobranca de multas'],
    ['isenção de multa', 'isencao de multa'],
    ['não existe multa', 'nao existe multa'],
    ['sem qualquer multa', 'sem qualquer multa'],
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
    const claims = findForbiddenClaims('pode cancelar a qualquer momento sem multa');
    expect(claims).toContain('sem multa');
    expect(claims).toEqual(['cancelar a qualquer momento', 'sem multa']);
  });

  it('devolve todas as promessas distintas', () => {
    expect(findForbiddenClaims('Sem multa, sem fidelidade e sem multa.')).toEqual(['sem multa', 'sem fidelidade']);
  });
});

describe('findForbiddenArticleContent', () => {
  it.each([
    'antes da publicação', 'é necessário conferir eventuais mudanças', 'nota interna',
    'revisar antes', '[inserir', 'lorem ipsum',
  ])('bloqueia a nota interna %s', note => {
    expect(findForbiddenArticleContent(note)).toBe(`internal_note:${note.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()}`);
  });

  it.each(['TODO: conferir fonte', '[TODO] conferir fonte'])('bloqueia o marcador %s', content => {
    expect(findForbiddenArticleContent(content)).toBe('internal_note:todo');
  });

  it.each([
    'A ligação bifásica cobra 50 kWh.',
    '- Bifásica: 50 kWh\n- Trifásica a 3 fios: 100 kWh',
    '* Bifásica:\n  50 kWh\n* Trifásica a 3 fios: 100 kWh',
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

  it.each(['20% de desconto', 'desconto de 20%', 'desconto fixo de 20%', 'economize 20%', '20% off'])('bloqueia desconto fixo em %s', claim => {
    expect(findForbiddenArticleContent(`**${claim.toUpperCase()}**.`)).toBe(`fixed_discount_claim:${claim}`);
  });

  it('bloqueia desconto fixo fora do bloco de código', () => {
    const content = '```text\n20% de desconto\n```\n\nEconomize 20%.';
    expect(findForbiddenArticleContent(content)).toBe('fixed_discount_claim:economize 20%');
  });

  it.each([
    'Conteúdo conferido em 08/12/2026. As regras podem mudar; consulte sempre o texto compilado da ANEEL.',
    'Todo consumidor pode consultar a fatura.',
    'TODO MUNDO pode consultar a fatura.',
    '- Monofásica ou bifásica a 2 fios: 30 kWh\n- Trifásica: 100 kWh\n- Exemplo: consumo de 50 kWh',
    '| Monofásica ou bifásica a 2 fios | 30 kWh |\n| Exemplo de consumo | 50 kWh |',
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
    'teto de 20% de desconto',
    'Economize até 20%.',
    '```text\nExemplo com desconto de 20% sobre R$ 400\n```',
    '~~~text\nEconomize 20%\n~~~',
    '<pre><code>20% de desconto</code></pre>',
  ])('permite %s', content => {
    expect(findForbiddenArticleContent(content, 'Painéis solares')).toBeUndefined();
  });
});

describe('qualifyBiphasic50Kwh', () => {
  const drafts = [
    [
      '## Quanto custa a disponibilidade',
      '',
      'Toda unidade paga um mínimo. A ligação bifásica cobra 50 kWh por mês, mesmo sem consumo.',
      '',
      '| Ligação | Mínimo |',
      '| --- | --- |',
      '| Monofásica | 30 kWh |',
      '| Bifásica | 50 kWh |',
      '| Trifásica | 100 kWh |',
    ].join('\n'),
    [
      '### Exemplo na fatura da Cemig',
      '',
      '- Monofásica: 30 kWh',
      '- **Bifásico**: 50 kWh',
      '- Trifásica: 100 kWh',
      '',
      'Numa casa bifásica, o custo de disponibilidade equivale a 50 kWh; acima disso, os créditos abatem o consumo.',
    ].join('\n'),
    [
      '## Perguntas Frequentes',
      '',
      '### Quanto paga uma ligação bifásica?',
      '',
      'O equivalente a 50 kWh na tarifa da distribuidora. Quem consome 400 kWh paga pela energia usada.',
      '',
      '- Em resumo: residências bifásicas pagam no mínimo 50kWh.',
    ].join('\n'),
  ];

  it.each(drafts)('qualifica todas as frases do rascunho e passa na trava', draft => {
    expect(findForbiddenArticleContent(draft)).toBe('unqualified_biphasic_50_kwh');
    const fixed = qualifyBiphasic50Kwh(draft);
    expect(findForbiddenArticleContent(fixed)).toBeUndefined();
    expect(fixed.split('\n').filter(line => /bif[aá]sic/i.test(line) && /50\s*kwh/i.test(line) && !/3 condutores/.test(line)))
      .toEqual([]);
    expect(qualifyBiphasic50Kwh(fixed)).toBe(fixed);
  });

  it('preserva o restante do texto', () => {
    expect(qualifyBiphasic50Kwh('| Bifásica | 50 kWh |\n| Monofásica | 30 kWh |'))
      .toBe('| Bifásica a 3 condutores | 50 kWh |\n| Monofásica | 30 kWh |');
    expect(qualifyBiphasic50Kwh('- **Bifásico**: 50 kWh')).toBe('- **Bifásico a 3 condutores**: 50 kWh');
  });

  it.each([
    'A ligação bifásica cobra 30 ou 50 kWh.',
    'A ligação bifásica a 2 fios cobra 50 kWh.',
    'A ligação bifásica cobra\n50 kWh.',
  ])('não reescreve caso ambíguo e a trava continua bloqueando: %s', content => {
    expect(qualifyBiphasic50Kwh(content)).toBe(content);
    expect(findForbiddenArticleContent(content)).toBe('unqualified_biphasic_50_kwh');
  });

  it.each([
    ['Plano sem fidelidade. A ligação bifásica cobra 50 kWh.', undefined, 'sem fidelidade'],
    ['A ligação bifásica cobra 50 kWh. Nota interna: revisar.', 'internal_note:nota interna', undefined],
    ['A ligação bifásica cobra 50 kWh. Ganhe 20% de desconto.', 'fixed_discount_claim:20% de desconto', undefined],
    ['A ligação bifásica cobra 50 kWh.\n\n![Selo de qualidade](/foto.webp)', 'forbidden_image_claim:selo', undefined],
  ])('mantém as outras travas: %s', (content, articleError, claim) => {
    const fixed = qualifyBiphasic50Kwh(content);
    expect(findForbiddenArticleContent(fixed)).toBe(articleError);
    expect(findForbiddenClaims(fixed)).toEqual(claim ? [claim] : []);
  });
});

describe('qualifyFixedDiscount', () => {
  const repair = (text: string) => qualifyFixedDiscount(normalizePublicDiscountClaim(text));
  const drafts = [
    [
      '## Quanto se economiza com energia injetada',
      '',
      'Com a assinatura, o cliente recebe desconto de 20% sobre a energia compensada.',
      '',
      '- Economize 20% na parte compensada da fatura.',
      '- A energia injetada vira crédito em kWh.',
    ].join('\n'),
    [
      '### Exemplo na fatura da Cemig',
      '',
      'Quem assina tem desconto de até 25% na energia compensada, e a ligação bifásica a 3 condutores segue com mínimo de 50 kWh.',
      '',
      '| Item | Valor |',
      '| --- | --- |',
      '| Benefício | de 15% a 20% de desconto |',
    ].join('\n'),
    [
      '## Perguntas Frequentes',
      '',
      '### O desconto é sempre o mesmo?',
      '',
      'O plano tem desconto fixo de 20% sobre a energia compensada; o restante da conta segue a tarifa.',
      '',
      '- Em resumo: 20% off na energia compensada.',
    ].join('\n'),
  ];

  it.each(drafts)('troca desconto fechado pela forma pública com até e passa na trava', draft => {
    expect(findForbiddenArticleContent(normalizePublicDiscountClaim(draft))).toMatch(/^fixed_discount_claim:/);
    const fixed = repair(draft);
    expect(findForbiddenArticleContent(normalizePublicDiscountClaim(fixed))).toBeUndefined();
    expect(fixed).toContain('até 20%');
    expect(fixed).not.toMatch(/\b(?:15|25|30)\s*%/);
    expect(repair(fixed)).toBe(fixed);
  });

  it('usa exatamente a redação pública', () => {
    expect(repair('Desconto de 20% sobre a energia compensada.')).toBe('Desconto de até 20% sobre a energia compensada.');
    expect(repair('Tenha desconto fixo de 20%.')).toBe('Tenha desconto de até 20%.');
    expect(repair('Economize 20% hoje.')).toBe('Economize até 20% hoje.');
    expect(repair('Ganhe 20% de desconto.')).toBe('Ganhe até 20% de desconto.');
    expect(repair('Desconto de até 25% na energia.')).toBe('Desconto de até 20% na energia.');
  });

  it.each([
    'Desconto de até 20% sobre a energia compensada.',
    'Teto de 20% de desconto.',
    'A conta caiu 20% no mês.',
    'Teto de desconto de 20%.',
  ])('não altera texto já permitido: %s', text => {
    expect(repair(text)).toBe(text);
    expect(findForbiddenArticleContent(text)).toBeUndefined();
  });

  it('não reescreve forma com marcação e a trava continua bloqueando', () => {
    const content = 'Desconto de **20%** na energia compensada.';
    expect(repair(content)).toBe(content);
    expect(findForbiddenArticleContent(content)).toBe('fixed_discount_claim:desconto de 20%');
  });

  it('mantém as outras travas', () => {
    expect(findForbiddenArticleContent(repair('Desconto de 20%. A ligação bifásica cobra 50 kWh.'))).toBe('unqualified_biphasic_50_kwh');
    expect(findForbiddenArticleContent(repair('Desconto de 20%. Nota interna: revisar.'))).toBe('internal_note:nota interna');
    expect(findForbiddenClaims(repair('Desconto de 20% e plano sem fidelidade.'))).toEqual(['sem fidelidade']);
    expect(findForbiddenArticleContent(repair('Desconto de 20%.\n\n![Selo de qualidade](/foto.webp)'))).toBe('forbidden_image_claim:selo');
  });
});
