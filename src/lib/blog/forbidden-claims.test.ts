import { describe, expect, it } from 'vitest';
import { AUTOBLOG_PROFILE } from '../autoblog-profile';
import { extractFaq, buildFaqSchema } from './schema';
import { CONTRACT_CELL, CONTRACT_HEADING, CONTRACT_QUESTION, CONTRACT_TERMS, findContractTerms, findForbiddenArticleContent, findForbiddenClaims, findGuardError, findInstructionLeak, qualifyBiphasic50Kwh, BILLING_TEXT, findBillingClaims, findMoneyClaims, findPaidFloorClaims, qualifyPaidFloor, qualifyBillingClaims, qualifyBrandName, qualifyContractClaims, qualifyFixedDiscount, qualifyMoneyExamples, removerInstrucaoVazada, repairGuardedText } from './forbidden-claims';
import { normalizePublicDiscountClaim } from '../public-discount';

describe('gratuidade em chamadas comerciais', () => {
  it.each([
    ['Simule sua economia GRÁTIS.', 'gratis'],
    ['Solicite uma simulação gratuita.', 'gratuita'],
    ['Peça um orçamento gratuito.', 'gratuito'],
    ['Agende gratuitamente uma avaliação.', 'gratuitamente'],
    ['[Faça sua simulação](https://coesaenergia.com.br/) — sem **custo**.', 'sem custo'],
    ['[Diagnóstico de cortesia](https://coesaenergia.com.br/?utm_source=blog).', 'cortesia'],
  ])('bloqueia %s', (content, claim) => {
    expect(findForbiddenArticleContent(content)).toBe(`forbidden_sales_cta:${claim}`);
  });

  it.each([
    'Faça sua simulação.',
    '[Simular economia](https://coesaenergia.com.br/).',
    'A ANEEL oferece acesso gratuito ao seu acervo público.',
    'O termo “cortesia” aparece no relatório histórico.',
  ])('preserva %s', (content) => {
    expect(findForbiddenArticleContent(content)).toBeUndefined();
  });
});

describe('regra do dono: nada de fidelidade, prazo, multa, renovação, aviso prévio ou saída antecipada', () => {
  it('a única frase permitida é a da proposta e ela mesma passa na trava', () => {
    expect(CONTRACT_TERMS).toBe('As condições do plano são apresentadas na proposta, antes da assinatura.');
    expect(findContractTerms(CONTRACT_TERMS)).toEqual([]);
    expect(findGuardError(CONTRACT_TERMS)).toBeUndefined();
  });

  it.each([
    ['Os planos com desconto têm fidelidade de 12 a 36 meses e multa em caso de saída antecipada.', ['fidelidade', 'multa', 'saida antecipada']],
    ['Há fidelização do cliente.', ['fidelizacao']],
    ['O plano tem multa.', ['multa']],
    ['A renovação é automática.', ['renovacao']],
    ['O contrato renova sozinho? Pode renovar depois.', ['renovar']],
    ['Basta dar aviso prévio.', ['aviso previo']],
    ['Sair de forma antecipada não existe, mas a saída antecipada exige análise.', ['saida antecipada']],
    ['O prazo do contrato é combinado.', ['prazo do contrato']],
    ['Contrato de 24 meses.', ['contrato de 24 meses']],
    ['Plano de 36 meses.', ['plano de 36 meses']],
    ['São 12 meses de contrato.', ['12 meses de contrato']],
    ['Fidelidade de dezoito meses.', ['fidelidade']],
    ['<h2>Multa</h2>', ['multa']],
  ])('detecta %s', (text, esperado) => {
    const termos = findContractTerms(text);
    for (const termo of esperado) expect(termos).toContain(termo);
  });

  it.each([
    'Energia renovável e limpa.',
    'Nos últimos 12 meses, sua conta ficou mais cara.',
    'O histórico de 12 meses de consumo ajuda a dimensionar a economia.',
    'Os créditos de energia são compensados na fatura.',
    'Garantia de 25 anos dos painéis.',
    'Desconto de até 20% sobre a energia compensada, conforme a proposta.',
    'Faça sua simulação.',
  ])('não confunde com termos de energia: %s', text => {
    expect(findContractTerms(text)).toEqual([]);
  });

  it.each([
    'A distribuidora cobra multa e juros quando a conta de luz é paga com atraso.',
    'Pagar a fatura depois do vencimento gera multa por atraso.',
  ])('multa por atraso na conta da distribuidora não é termo de contrato: %s', text => {
    expect(findContractTerms(text)).toEqual([]);
  });

  it('multa de contrato ou de saída continua barrada, mesmo ao lado de atraso', () => {
    expect(findContractTerms('A multa por atraso na conta é da distribuidora. O plano tem multa de saída.')).toEqual(['multa']);
    expect(findContractTerms('Cancelar o plano gera multa por atraso.')).toEqual(['multa']);
    expect(findContractTerms('O contrato prevê multa.')).toEqual(['multa']);
  });

  it('mantém as promessas antigas na frente da lista', () => {
    expect(findContractTerms('Plano sem fidelidade')[0]).toBe('sem fidelidade');
    expect(findContractTerms('Cancele quando quiser, sem multa.')).toEqual(expect.arrayContaining(['cancele quando quiser', 'sem multa']));
  });

  it('a frase do artigo da igreja de 23/12 vira a frase permitida e a regra do gerador a proíbe', () => {
    const igreja = 'A igreja pode assinar. Os planos com desconto têm fidelidade de 12 a 36 meses e multa em caso de saída antecipada. Veja a simulação.';
    expect(findGuardError(igreja)).toMatch(/^forbidden_contract_claim:/);
    const limpo = qualifyContractClaims(igreja);
    expect(limpo).toBe(`A igreja pode assinar. ${CONTRACT_TERMS} Veja a simulação.`);
    expect(findContractTerms(limpo)).toEqual([]);
    expect(repairGuardedText(igreja, { contract: true })).toBe(limpo);
  });

  it('a frase permitida entra uma vez; as outras frases proibidas saem', () => {
    const texto = 'Tem multa. Tem renovação. Tem aviso prévio.\n\nOutro parágrafo com fidelidade.';
    const limpo = qualifyContractClaims(texto);
    expect(limpo).toBe(`${CONTRACT_TERMS}\n`);
    expect(findContractTerms(limpo)).toEqual([]);
  });

  it('compartilha o estado entre trechos: só o primeiro recebe a frase', () => {
    const state = { used: false };
    expect(qualifyContractClaims('Há multa.', state)).toBe(CONTRACT_TERMS);
    expect(qualifyContractClaims('Há multa de novo.\nOutra linha limpa.', state)).toBe('Outra linha limpa.');
  });

  it('item de lista vira item com a frase e linha toda proibida some', () => {
    expect(qualifyContractClaims('- Sem multa na saída.\n- Economia na conta.')).toBe(`- ${CONTRACT_TERMS}\n- Economia na conta.`);
    expect(qualifyContractClaims('Linha limpa.\nPlano com multa.', { used: true })).toBe('Linha limpa.');
  });

  it('título de seção e célula de tabela são trocados sem quebrar a estrutura', () => {
    expect(qualifyContractClaims('### Fidelidade e multa')).toBe(`### ${CONTRACT_HEADING}`);
    expect(qualifyContractClaims('### Tem multa?')).toBe(`### ${CONTRACT_QUESTION}`);
    expect(qualifyContractClaims('| Plano | Multa |\n|---|---|\n| Solar | 20% |')).toBe(`| ${CONTRACT_CELL} | ${CONTRACT_CELL} |\n|---|---|\n| Solar | 20% |`);
  });

  it('tabela: a linha inteira é trocada quando qualquer célula tem termo ou prazo', () => {
    const linha = `| ${CONTRACT_CELL} | ${CONTRACT_CELL} |`;
    expect(qualifyContractClaims('| Fidelidade | 12 a 36 meses |')).toBe(linha);
    expect(qualifyContractClaims('| Consulte a proposta | 12 a 36 meses |')).toBe(linha);
    expect(qualifyContractClaims('| Prazo | 24 meses | Obs |')).toBe(`${linha.slice(0, -1)}| ${CONTRACT_CELL} |`);
    const tabela = '| Item | Valor |\n|---|---|\n| Permanência mínima | 24 meses |\n| Economia | até 20% |';
    const limpa = qualifyContractClaims(tabela);
    expect(limpa).toBe(`| Item | Valor |\n|---|---|\n${linha}\n| Economia | até 20% |`);
    expect(findContractTerms(limpa)).toEqual([]);
    expect(findContractTerms('| Economia em 12 meses | R$ 2.000 |')).toEqual([]);
  });

  it.each([
    'A permanência mínima é de 24 meses.',
    'O prazo mínimo de permanência é de 12 meses.',
    'A vigência é de 36 meses.',
    'O prazo é de 12 a 36 meses.',
    'A carência é de 3 meses.',
    'Você pode sair depois de 12 meses.',
    'Cancelar antes de 18 meses.',
    'Avise com 30 dias de antecedência.',
    'Avise com antecedência mínima de 60 dias.',
    'Pode ser 12, 18, 24 ou 36 meses.',
    'Há opções de 12 a 36 meses.',
  ])('prazo sem palavra-âncora também é barrado: %s', text => {
    expect(findContractTerms(text).length).toBeGreaterThan(0);
    expect(findContractTerms(qualifyContractClaims(text))).toEqual([]);
  });

  it.each([
    'Com a assinatura, em 12 meses você economiza R$ 2.000.',
    'O plano economiza em 12 meses cerca de R$ 1.000.',
    'Em 12 meses de consumo, a média foi de 400 kWh.',
    'A instalação leva 30 dias.',
  ])('economia em N meses não é prazo de contrato: %s', text => {
    expect(findContractTerms(text)).toEqual([]);
    expect(qualifyContractClaims(text)).toBe(text);
  });

  it('texto limpo e vazio passam sem mudança', () => {
    expect(qualifyContractClaims('Texto limpo.')).toBe('Texto limpo.');
    expect(qualifyContractClaims('')).toBe('');
  });

  it('o perfil do gerador (pautas, CTA e textos) não cita nenhum termo proibido', () => {
    expect(findContractTerms(JSON.stringify(AUTOBLOG_PROFILE))).toEqual([]);
    expect(AUTOBLOG_PROFILE.editorial.seedKeywords).not.toContain('energia solar por assinatura exige fidelidade');
  });

  it('o JSON-LD gerado do FAQ limpo não carrega nenhum termo proibido', () => {
    const faq = '## Perguntas Frequentes\n\n### Tem multa?\n\nHá renovação automática e aviso prévio.\n\n### Quanto economizo?\n\nO desconto é de até 20% sobre a energia compensada, conforme a proposta.';
    const limpo = qualifyContractClaims(faq);
    const schema = JSON.stringify(buildFaqSchema(extractFaq(limpo)));
    expect(findContractTerms(schema)).toEqual([]);
    expect(schema).toContain(CONTRACT_QUESTION);
    expect(schema).toContain(CONTRACT_TERMS);
    expect(extractFaq(limpo)).toHaveLength(2);
  });

  it('o JSON-LD do FAQ também é bloqueado', () => {
    const jsonLd = '{"@type":"Question","name":"Existe multa?","acceptedAnswer":{"@type":"Answer","text":"Há renovação automática."}}';
    expect(findContractTerms(jsonLd)).toEqual(expect.arrayContaining(['multa', 'renovacao']));
  });
});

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

describe('prazo e fato que não é de contrato (I1 do laudo da v3)', () => {
  it.each([
    'O prazo de validade dos créditos é de 60 meses.',
    'Os créditos de energia têm prazo de 60 meses para serem usados.',
    'A duração média dos painéis solares é de 25 anos.',
    'O prazo de retorno do investimento é de 4 anos.',
    'A distribuidora tem prazo de até 2 meses para a vistoria.',
    'A distribuidora deve avisar com 15 dias de antecedência antes do corte.',
    '| Prazo de validade | 60 meses |',
    '| Vida útil dos painéis | 25 anos |',
  ])('não é prazo de contrato: %s', texto => {
    expect(findContractTerms(texto)).toEqual([]);
    expect(qualifyContractClaims(texto)).toBe(texto);
  });

  it.each([
    'O contrato tem prazo de validade de 24 meses.',
    'Os créditos do plano têm prazo de 24 meses.',
    'A permanência mínima é de 24 meses.',
    'Avise com 30 dias de antecedência.',
    '| Fidelidade | 12 a 36 meses |',
    'A permanência mínima é de 24 meses e a economia aparece na fatura.',
    'Sem investimento inicial, a permanência mínima é de 24 meses.',
    'A vigência mínima é de 36 meses, sem obras nem instalação.',
    'Avise com 30 dias de antecedência pela conta de luz.',
    'Multa de 10% se sair antes, cobrada na fatura.',
  ])('prazo de contrato continua barrado: %s', texto => {
    expect(findContractTerms(texto).length).toBeGreaterThan(0);
  });
});

describe('prazo para a economia começar e oferta', () => {
  it.each([
    'A economia começa em até 90 dias após a assinatura.',
    'Você começa a economizar em até 90 dias após a assinatura do pedido.',
  ])('frase permitida passa: %s', texto => {
    expect(findContractTerms(texto)).toEqual([]);
  });

  it.each([
    'Você tem economia imediata na conta.',
    'A economia começa no próximo mês.',
    'Já no próximo mês você economiza.',
    'Os créditos de energia entram no próximo mês.',
    'A compensação começa em 30 dias após a assinatura.',
    'Em 90 dias após a assinatura você economiza.',
    'A economia começa em até 45 dias depois da adesão.',
    'Desconto imediato na primeira conta.',
  ])('prazo ou promessa fora do combinado é barrado: %s', texto => {
    expect(findContractTerms(texto).length).toBeGreaterThan(0);
  });

  it.each([
    'A bandeira tarifária da Cemig muda no próximo mês.',
    'A ANEEL aprovou reajuste que vale no próximo mês.',
  ])('«no próximo mês» fora de economia e desconto passa: %s', texto => {
    expect(findContractTerms(texto)).toEqual([]);
  });

  it('20% de dado de terceiro fica como está; só a oferta ganha «até»', () => {
    expect(findForbiddenArticleContent('A ANEEL aprovou redução de 20% na tarifa.')).toBeUndefined();
    expect(qualifyFixedDiscount('A ANEEL aprovou redução de 20% na tarifa.')).toBe('A ANEEL aprovou redução de 20% na tarifa.');
    expect(qualifyFixedDiscount('Cerca de 20% das residências economizam com solar.')).toBe('Cerca de 20% das residências economizam com solar.');
    expect(qualifyFixedDiscount('Na assinatura da Coesa, a economia é de 20% sobre a energia compensada.')).toBe('Na assinatura da Coesa, a economia é de até 20% sobre a energia compensada.');
  });

  it('20% sem «até» é barrado e consertado; «até 20%» e 20% de outra coisa passam', () => {
    expect(findForbiddenArticleContent('Você tem 20% de economia na conta de luz.')).toBe('fixed_discount_claim:20% sem até');
    expect(findForbiddenArticleContent('A economia chega a 20% na conta.')).toBe('fixed_discount_claim:20% sem até');
    expect(qualifyFixedDiscount('Você tem 20% de economia na conta de luz.')).toBe('Você tem até 20% de economia na conta de luz.');
    expect(qualifyFixedDiscount('Desconto de até 20% e economia de 20% extra.')).toBe('Desconto de até 20% e economia de até 20% extra.');
    expect(findForbiddenArticleContent('O desconto é de até 20% sobre a energia compensada, conforme a proposta.')).toBeUndefined();
    expect(findForbiddenArticleContent('Cerca de 20% das residências já usam energia solar.')).toBeUndefined();
    expect(findForbiddenArticleContent('A tarifa subiu 20% em 2025.')).toBeUndefined();
  });
});

describe('instrução de redação vazada no texto', () => {
  const geracao = 'Analise viabilidade econômica atual com tarifas em alta. Fale sobre o futuro da modalidade e as regras que mudam. Feche com CTA explícito.';
  const economia = 'Descreva o processo: simulação online, análise da fatura e contratação digital.';

  it.each([geracao, economia])('pega a instrução dos artigos no ar: %s', texto => {
    expect(findInstructionLeak(texto).length).toBeGreaterThan(0);
    expect(findGuardError(texto)).toMatch(/^instruction_leak:/);
  });

  it.each([
    'Descreva o seu consumo mensal no simulador para ver a economia.',
    'Analise sua conta de luz antes de contratar.',
    'Analise a fatura com calma e compare as tarifas.',
    'Se precisar, descreva o consumo ao atendente.',
    'Analise o histórico de consumo dos últimos meses antes de decidir.',
    'Para saber quanto economiza, analise a energia injetada na conta.',
    'Descreva seu imóvel no formulário e receba a proposta.',
    'Faça sua simulação em poucos minutos.',
  ])('texto normal para o leitor não é barrado: %s', texto => {
    expect(findInstructionLeak(texto)).toEqual([]);
  });

  it('o perfil do gerador não vaza instrução', () => {
    expect(findInstructionLeak(JSON.stringify(AUTOBLOG_PROFILE).replace(/"[A-Za-z]+":/g, ''))).toEqual([]);
  });

  it('o parágrafo vazado sai; a seção que fica sem texto sai com o título; o resto fica', () => {
    const artigo = [
      '# Título', '',
      'Introdução normal sobre energia solar por assinatura, com texto suficiente para contar como conteúdo do artigo.', '',
      '## Futuro da modalidade', '', geracao, '',
      '## Como funciona', '', economia, '',
      'Depois da simulação você recebe a proposta e acompanha tudo online, sem sair de casa e sem obras.', '',
      '## Em resumo', '', '- Ponto bom um', '- Descreva o processo: simulação online.', '- Ponto bom dois',
    ].join('\n');
    const limpo = removerInstrucaoVazada(artigo);
    expect(limpo).not.toContain('Futuro da modalidade');
    expect(limpo).not.toContain('Analise viabilidade');
    expect(limpo).toContain('## Como funciona');
    expect(limpo).toContain('Depois da simulação você recebe a proposta');
    expect(limpo).not.toContain('Descreva o processo');
    expect(limpo).toContain('- Ponto bom um');
    expect(limpo).toContain('- Ponto bom dois');
    expect(findInstructionLeak(limpo)).toEqual([]);
  });

  it('texto sem instrução vazada não muda', () => {
    expect(removerInstrucaoVazada('Texto limpo.\n\nOutro texto.')).toBe('Texto limpo.\n\nOutro texto.');
  });
});

describe('v6: promessa de prazo, duração, valores, grátis e garantia', () => {
  const barradas = [
    'A economia começa já na primeira fatura.',
    'Em poucos dias você já paga menos.',
    'A partir do mês seguinte, sua conta cai.',
    'O contrato dura 5 anos.',
  ];
  it.each(barradas)('barra: %s', frase => {
    expect(findGuardError(frase)).toBeDefined();
  });

  it.each(barradas)('conserta e deixa limpo: %s', frase => {
    const texto = `Introdução normal sobre energia solar.\n\n${frase}\n\nFim do texto.`;
    const limpo = qualifyContractClaims(repairGuardedText(texto, { contract: true }));
    expect(findGuardError(limpo)).toBeUndefined();
    expect(limpo).not.toMatch(/primeira fatura|poucos dias|mês seguinte|dura 5 anos/);
  });

  it('«São vinte por cento de desconto na conta de luz.» vira «até»', () => {
    const frase = 'São vinte por cento de desconto na conta de luz.';
    expect(findGuardError(frase)).toBeDefined();
    const limpo = repairGuardedText(frase, { contract: true });
    expect(limpo).toMatch(/até vinte por cento/i);
    expect(findGuardError(limpo)).toBeUndefined();
  });

  it('«O desconto de 20% é garantido» vira «até 20%» e perde «garantido»', () => {
    const limpo = repairGuardedText('O desconto de 20% é garantido.', { contract: true });
    expect(limpo).toContain('desconto de até 20%');
    expect(limpo).not.toMatch(/garantid/i);
    expect(findGuardError(limpo)).toBeUndefined();
    expect(findGuardError('O desconto de até 20% é garantido.')).toBeDefined();
    expect(repairGuardedText('O desconto de até 20% é garantido.', { contract: true })).not.toMatch(/garantid/i);
  });

  it('valor em reais exige «exemplo ilustrativo, que não é proposta»', () => {
    const frase = 'Pague R$ 280 em vez de R$ 350 todo mês.';
    expect(findGuardError(frase)).toBeDefined();
    expect(findMoneyClaims(frase).length).toBe(1);
    const limpo = qualifyMoneyExamples(frase);
    expect(limpo).toBe('Exemplo ilustrativo, que não é proposta: pague R$ 280 em vez de R$ 350 todo mês.');
    expect(findMoneyClaims(limpo)).toEqual([]);
    expect(findGuardError(limpo)).toBeUndefined();
    expect(qualifyMoneyExamples(limpo)).toBe(limpo);
  });

  it('o aviso na frase anterior vale; duas frases com valor usam o mesmo aviso', () => {
    const texto = 'Exemplo ilustrativo, que não é proposta. Pague R$ 280 em vez de R$ 350 todo mês.';
    expect(findMoneyClaims(texto)).toEqual([]);
    expect(findMoneyClaims('Exemplo ilustrativo, que não é proposta. Sua conta de R$ 350 cairia para R$ 280.')).toEqual([]);
  });

  it('valor em tabela ganha o aviso antes da tabela', () => {
    const tabela = '| Item | Valor |\n| --- | --- |\n| Sua conta | R$ 350 |';
    const limpo = qualifyMoneyExamples(`Texto.\n\n${tabela}`);
    expect(limpo).toContain('Exemplo ilustrativo, que não é proposta.');
    expect(findMoneyClaims(limpo)).toEqual([]);
  });

  it('valor em reais sem relação com conta ou economia não é mexido', () => {
    expect(findMoneyClaims('A tarifa da distribuidora é R$ 0,90 por kWh.')).toEqual([]);
  });

  it('«Inclua aqui um exemplo com números.» é instrução vazada', () => {
    expect(findInstructionLeak('Inclua aqui um exemplo com números.').length).toBe(1);
    expect(findGuardError('Inclua aqui um exemplo com números.')).toBeDefined();
    const limpo = removerInstrucaoVazada('Texto bom sobre energia solar.\n\nInclua aqui um exemplo com números.\n\nOutro texto bom.');
    expect(limpo).not.toContain('Inclua aqui');
  });

  it('«A visita é grátis.» é barrada no artigo inteiro', () => {
    expect(findForbiddenArticleContent('A visita é grátis.')).toBe('forbidden_sales_cta:gratis');
    expect(findGuardError('Texto normal.\n\nO texto segue aqui.\n\nA visita é grátis.')).toBe('forbidden_sales_cta:gratis');
  });

  const mantidas = [
    'Os créditos têm validade de 60 meses.',
    'Os painéis têm garantia de 25 anos.',
    'A distribuidora cobra multa por atraso na fatura.',
    'O ICMS de 20% incide sobre a conta de luz.',
    'O consumo subiu 20% neste ano e a conta de luz acompanhou.',
    'A vistoria da distribuidora acontece em até 30 dias.',
    'Quando a bandeira tarifária ou o reajuste muda no próximo mês, a conta de luz muda junto.',
    'A economia começa em até 90 dias após a assinatura.',
  ];
  it.each(mantidas)('continua passando: %s', frase => {
    expect(findGuardError(frase)).toBeUndefined();
    expect(repairGuardedText(frase, { contract: true })).toBe(frase);
  });
});

describe('v7: boleto e CEMIG, prazo do desconto e fração', () => {
  const boleto = [
    'Você recebe um boleto só, que já inclui a CEMIG.',
    'Não pague mais a conta da CEMIG.',
    'Você paga uma conta única e pronto.',
    'Deixe de pagar a CEMIG.',
    'Você não precisa pagar a CEMIG.',
    'Basta pagar o boleto da COESA.',
    'A COESA substitui a fatura da CEMIG.',
    'Não há mais conta da CEMIG.',
  ];
  it.each(boleto)('barra: %s', frase => {
    expect(findBillingClaims(frase).length).toBe(1);
    expect(findGuardError(frase)).toBeDefined();
  });

  it.each(boleto)('conserta para o texto permitido: %s', frase => {
    const limpo = repairGuardedText(`Introdução normal.\n\n${frase}\n\nFim.`, { contract: true });
    expect(limpo).toContain(BILLING_TEXT);
    expect(findGuardError(limpo)).toBeUndefined();
    expect(qualifyBillingClaims(limpo)).toBe(limpo);
  });

  it('o texto permitido passa e não se repete', () => {
    expect(findGuardError(BILLING_TEXT)).toBeUndefined();
    const duas = qualifyBillingClaims(`${BILLING_TEXT}\n\nNão pague mais a conta da CEMIG.`);
    expect(duas.split(BILLING_TEXT).length - 1).toBe(1);
    expect(findBillingClaims(duas)).toEqual([]);
  });

  it('pagar a CEMIG normalmente segue livre', () => {
    expect(findGuardError('Pague a fatura da CEMIG até o vencimento.')).toBeUndefined();
    expect(findGuardError('A fatura da CEMIG chega todo mês.')).toBeUndefined();
  });

  const prazo = [
    'O desconto começa a valer em 45 dias.',
    'Logo na próxima conta você sente a diferença.',
    'A economia aparece em 2 meses.',
    'O desconto vale a partir de 30 dias.',
    'A economia vem em 60 dias.',
  ];
  it.each(prazo)('barra e conserta prazo: %s', frase => {
    expect(findGuardError(frase)).toBeDefined();
    const limpo = qualifyContractClaims(repairGuardedText(`Texto.\n\n${frase}\n\nFim.`, { contract: true }));
    expect(findGuardError(limpo)).toBeUndefined();
    expect(limpo).not.toMatch(/45 dias|próxima conta|2 meses|30 dias|60 dias/);
  });

  const fracao = ['Você economiza um quinto da conta.', 'O desconto é de 1/5 da fatura.', 'Você economiza um em cada cinco reais da conta.', 'São 20 por cento de desconto.'];
  it.each(fracao)('fração vira «até»: %s', frase => {
    expect(findGuardError(frase)).toBeDefined();
    const limpo = repairGuardedText(frase, { contract: true });
    expect(limpo).toMatch(/até (?:um quinto|1\/5|um em cada cinco|20 por cento)/);
    expect(findGuardError(limpo)).toBeUndefined();
  });

  const livres = [
    'O chuveiro custa cerca de R$ 150 por mês na conta de luz.',
    'A iluminação pública pode passar de R$ 30.',
    'O ar-condicionado gasta até 25% menos com inverter.',
    'Um quinto dos brasileiros já usa energia solar.',
    'A economia começa em até 90 dias após a assinatura.',
    'O consumo subiu 20% e a conta de luz acompanhou.',
    'A vistoria acontece em até 30 dias.',
    'Quando a bandeira tarifária ou o reajuste muda no próximo mês, a conta de luz muda junto.',
  ];
  it.each(livres)('continua passando: %s', frase => {
    expect(findGuardError(frase)).toBeUndefined();
    expect(qualifyBillingClaims(qualifyMoneyExamples(qualifyFixedDiscount(frase)))).toBe(frase);
    expect(qualifyContractClaims(frase)).toBe(frase);
  });
});

describe('v9: valor pago pela conta, cobrança embutida e fim da conta da CEMIG', () => {
  const D = 'Exemplo ilustrativo, que não é proposta: com R$ 300 de energia compensada e desconto de até 20%, conforme a proposta, ';
  const pago = [
    [`${D}você pagaria até R$ 240.`, `${D}você pagaria a partir de R$ 240.`],
    [`${D}o valor da energia fica em R$ 240.`, `${D}o valor da energia fica a partir de R$ 240.`],
    [`${D}a energia passaria a custar até R$ 240.`, `${D}a energia passaria a custar a partir de R$ 240.`],
    [`${D}a conta cai para R$ 240.`, `${D}a conta fica a partir de R$ 240.`],
    [`${D}ou seja, até R$ 240 a pagar.`, `${D}ou seja, a partir de R$ 240 a pagar.`],
    [`${D}sobram até R$ 240 a pagar.`, `${D}sobram a partir de R$ 240 a pagar.`],
    [`${D}a conta passaria a R$ 240.`, `${D}a conta ficaria a partir de R$ 240.`],
    [`${D}você paga até R$ 60 a menos, ou seja, cerca de R$ 240.`, `${D}você paga até R$ 60 a menos, ou seja, a partir de R$ 240.`],
  ];
  it.each(pago)('valor pago (base × 0,8) vira «a partir de»: %s', (frase, esperado) => {
    expect(findPaidFloorClaims(frase).length).toBe(1);
    expect(findGuardError(frase)).toBeDefined();
    expect(qualifyPaidFloor(frase)).toBe(esperado);
    expect(findGuardError(esperado)).toBeUndefined();
    expect(qualifyPaidFloor(esperado)).toBe(esperado);
    expect(repairGuardedText(frase, { contract: true })).toBe(esperado);
  });

  const intactos = [
    `${D}o desconto seria de até R$ 60 por mês.`,
    `${D}com desconto de até R$ 60 na conta, a economia aparece.`,
    `${D}você economizaria até R$ 60 por mês.`,
    `${D}a diferença seria de R$ 60.`,
    `${D}o total seria de R$ 300.`,
    `${D}no desconto máximo, o total seria de R$ 272.`,
    `${D}a tarifa paga R$ 0,60 por kWh e a de R$ 0,75 por kWh.`,
    'Exemplo ilustrativo, que não é proposta: com R$ 1.200 de energia compensada e desconto de até 20%, conforme a proposta, seria de até R$ 240 por mês, ou até R$ 2.880 em doze meses; com R$ 300, de até R$ 60.',
    'Exemplo ilustrativo, que não é proposta: um cliente paga R$ 250 de energia compensada, com desconto de até 20%, conforme a proposta.',
    'Exemplo ilustrativo, que não é proposta: em vez de pagar R$ 250 de energia compensada, com desconto de até 20%, conforme a proposta, o cliente ganha desconto de até R$ 50.',
    'Exemplo ilustrativo, que não é proposta: com R$ 250 de energia compensada, o desconto seria de até R$ 50. Ter uma conta de luz mensal acima de R$ 200 ajuda a simular.',
    'A conta de energia compensada era de R$ 240; com desconto de até 20%, conforme a proposta, o desconto seria de até R$ 48.',
    `${D}você pagaria a partir de R$ 240.`,
    'Pague R$ 280 em vez de R$ 350 todo mês.',
    'Quem tem conta de até R$ 1.000 pode simular.',
  ];
  it.each(intactos)('não muda (na dúvida, deixa passar): %s', frase => {
    expect(findPaidFloorClaims(frase)).toEqual([]);
    expect(qualifyPaidFloor(frase)).toBe(frase);
  });

  it('sem base no mesmo bloco, nunca muda', () => {
    const frase = 'Exemplo ilustrativo, que não é proposta: com desconto de até 20%, conforme a proposta, você pagará R$ 240 por mês.';
    expect(qualifyPaidFloor(frase)).toBe(frase);
  });

  it('a base vem de outro bloco: não conta', () => {
    const texto = `${D.replace('você', 'x')}x.\n\nCom desconto de até 20%, conforme a proposta, você pagaria até R$ 240.`;
    expect(qualifyPaidFloor(texto)).toBe(texto);
  });

  const embutida = [
    'A cobrança da COESA passa a constar junto na fatura da CEMIG.',
    'Na fatura da CEMIG vem também a cobrança da COESA.',
    'O valor da COESA será incluído na conta da Cemig.',
    'A mensalidade da COESA vem embutida na conta de luz.',
    'A conta de luz já inclui a mensalidade da COESA.',
  ];
  it.each(embutida)('cobrança embutida é barrada e vira o texto permitido: %s', frase => {
    expect(findBillingClaims(frase).length).toBe(1);
    expect(findGuardError(frase)).toBeDefined();
    const limpo = repairGuardedText(`Texto.\n\n${frase}\n\nFim.`, { contract: true });
    expect(limpo).toContain(BILLING_TEXT);
    expect(findGuardError(limpo)).toBeUndefined();
  });

  const semConta = ['Você deixa de receber a conta da CEMIG.', 'Você não recebe mais a fatura da CEMIG.'];
  it.each(semConta)('fim da conta da CEMIG é barrado: %s', frase => {
    expect(findBillingClaims(frase).length).toBe(1);
    expect(findGuardError(frase)).toBeDefined();
    expect(findGuardError(repairGuardedText(frase, { contract: true }))).toBeUndefined();
  });

  const livresCobranca = [
    'Você recebe duas cobranças: a da CEMIG e a da COESA.',
    'A fatura da CEMIG chega todo mês e o boleto da COESA vem separado.',
    'Pague a fatura da CEMIG até o vencimento.',
    'A energia é gerada em fazendas solares da COESA Energia e o desconto aparece direto na sua fatura da CEMIG.',
    BILLING_TEXT,
  ];
  it.each(livresCobranca)('continua livre: %s', frase => {
    expect(findGuardError(frase)).toBeUndefined();
    expect(qualifyBillingClaims(frase)).toBe(frase);
  });
});

describe('achados do laudo da v9 (TEC-11)', () => {
  const baseCerta = [
    'Numa conta de R$ 500, a energia compensada é de R$ 400. O desconto de até 20%, conforme a proposta, vale sobre a energia compensada.',
    'O total da conta era R$ 500 e o valor da energia compensada, R$ 400, recebeu desconto de até 20%, conforme a proposta.',
    'Quem paga R$ 250 ou R$ 200 por mês pode simular o desconto de até 20%, conforme a proposta, sobre a energia compensada.',
  ];
  it.each(baseCerta)('base ou alternativa não vira «a partir de»: %s', frase => {
    expect(findPaidFloorClaims(frase)).toEqual([]);
    expect(qualifyPaidFloor(frase)).toBe(frase);
  });

  const semBoletoUnico = [
    'Você só paga a Coesa.',
    'Você só precisa pagar o boleto da Coesa.',
    'Não precisa mais se preocupar com a conta da Cemig.',
  ];
  it.each(semBoletoUnico)('promessa de pagar só a COESA é barrada e vira o texto permitido: %s', frase => {
    expect(findBillingClaims(frase).length).toBe(1);
    expect(findGuardError(frase)).toBeDefined();
    const limpo = repairGuardedText(`Texto.\n\n${frase}\n\nFim.`, { contract: true });
    expect(limpo).toContain(BILLING_TEXT);
    expect(findGuardError(limpo)).toBeUndefined();
  });

  const pctCemig = ['Você economiza 20% na conta da Cemig.', 'A Coesa reduz sua conta em 20%.', 'Redução de 20% na conta de luz.', 'Você economiza um quinto da conta da Cemig.'];
  it.each(pctCemig)('20% ou fração na conta da Cemig sem «até» é barrado e consertado: %s', frase => {
    expect(findGuardError(frase)).toBeDefined();
    const limpo = repairGuardedText(frase, { contract: true });
    expect(limpo).toMatch(/até (?:20%|um quinto)/);
    expect(findGuardError(limpo)).toBeUndefined();
  });

  const tarifaTerceiro = ['A Aneel autorizou reajuste de 20% na tarifa da Cemig.', 'A tarifa da Cemig subiu 20% neste ano.'];
  it.each(tarifaTerceiro)('percentual de terceiros segue livre: %s', frase => {
    expect(findGuardError(frase)).toBeUndefined();
  });

  const prazoNovo = [
    'Desde o primeiro mês você economiza até 20%, conforme a proposta.',
    'Sua primeira fatura já chega com desconto.',
    'A compensação começa em 60 dias.',
    'Os créditos começam a aparecer em 30 dias.',
    'A energia compensada começa a valer em 45 dias.',
  ];
  it.each(prazoNovo)('prazo ou imediatismo novo é barrado e consertado: %s', frase => {
    expect(findGuardError(frase)).toBeDefined();
    const limpo = qualifyContractClaims(repairGuardedText(`Texto.\n\n${frase}\n\nFim.`, { contract: true }));
    expect(findGuardError(limpo)).toBeUndefined();
    expect(limpo).not.toMatch(/primeiro mês|primeira fatura|60 dias|30 dias|45 dias/);
  });

  const valorSolto = ['Uma conta de R$ 500 cairia para R$ 400.', 'Uma conta de R$ 500 cai para R$ 400 por mês.', 'Você pagaria 280 reais em vez de 350 reais.', 'Sua conta de luz ficaria em 280 reais.'];
  it.each(valorSolto)('valor em reais fora das palavras antigas pede o aviso de exemplo: %s', frase => {
    expect(findMoneyClaims(frase).length).toBe(1);
    const limpo = qualifyMoneyExamples(frase);
    expect(limpo).toContain('Exemplo ilustrativo, que não é proposta');
    expect(findMoneyClaims(limpo)).toEqual([]);
  });

  const reaisLivres = ['O sistema custa em média 20 mil reais.', 'A instalação leva 3 dias.'];
  it.each(reaisLivres)('sem relação de conta e valor segue livre: %s', frase => {
    expect(findMoneyClaims(frase)).toEqual([]);
  });

  const primeiroMes = ['Já no primeiro mês você economiza até 20%, conforme a proposta.', 'No primeiro mês a economia já aparece.'];
  it.each(primeiroMes)('«primeiro mês» é barrado: %s', frase => {
    expect(findGuardError(frase)).toBeDefined();
    expect(findGuardError(repairGuardedText(frase, { contract: true }))).toBeUndefined();
  });

  const terceiros = ['A tarifa da Cemig teve redução de 20%.', 'A Cemig reduziu a tarifa em 20%.', 'A distribuidora reduziu o preço em 20%, mas a economia depende do consumo.'];
  it.each(terceiros)('redução de terceiros segue livre: %s', frase => {
    expect(qualifyFixedDiscount(frase)).toBe(frase);
    expect(findGuardError(frase)).toBeUndefined();
  });

  it('«não precisa se preocupar» sem prometer o fim da conta da Cemig segue livre', () => {
    const frase = 'Você não precisa se preocupar: a conta da Cemig continua chegando normalmente.';
    expect(findBillingClaims(frase)).toEqual([]);
    expect(findGuardError(frase)).toBeUndefined();
  });

  const proprias = ['Você economiza 20% na conta da distribuidora.', 'Desconto de 20% na tarifa de energia.', 'Economize 20% na sua tarifa todo mês.'];
  it.each(proprias)('20% em tarifa ou distribuidora sem verbo de terceiro recebe «até»: %s', frase => {
    expect(findGuardError(frase)).toBeDefined();
    const limpo = repairGuardedText(frase, { contract: true });
    expect(limpo).toMatch(/até 20%/);
    expect(findGuardError(limpo)).toBeUndefined();
  });

  const preocupar = ['Você não precisa se preocupar com a sua conta de luz.', 'Não precisa mais pensar na conta de luz.', 'Você não precisa se preocupar em pagar a conta da Cemig.'];
  it.each(preocupar)('«não precisa se preocupar» com a conta de luz é barrado: %s', frase => {
    expect(findBillingClaims(frase).length).toBe(1);
    expect(findGuardError(repairGuardedText(`Texto.\n\n${frase}\n\nFim.`, { contract: true }))).toBeUndefined();
  });

  const mes = ['A economia vale a partir do primeiro mês.', 'Você já sente a economia desde o 1º mês.', 'Logo no primeiro mês a economia aparece.'];
  it.each(mes)('«primeiro mês» em outras formas é barrado: %s', frase => {
    expect(findGuardError(frase)).toBeDefined();
    expect(findGuardError(repairGuardedText(frase, { contract: true }))).toBeUndefined();
  });

  const naoSignifica = ['Ter CNPJ não significa pagar demanda separadamente na conta de luz.', 'Ter CNPJ não quer dizer pagar demanda à parte na conta de luz.', 'Ser empresa não implica pagar mais na conta de luz.'];
  it.each(naoSignifica)('«não significa/quer dizer/implica pagar» segue livre: %s', frase => {
    expect(findBillingClaims(frase)).toEqual([]);
    expect(qualifyBillingClaims(frase)).toBe(frase);
    expect(findGuardError(frase)).toBeUndefined();
  });

  it('«não vai pagar a conta de luz» continua barrado', () => {
    expect(findBillingClaims('Você não vai pagar a conta de luz.').length).toBe(1);
    expect(findBillingClaims('Você não paga mais a conta da Cemig.').length).toBe(1);
  });

  it('economiza 20% na tarifa recebe «até» mesmo com verbo de terceiro na frase', () => {
    const frase = 'Você economiza 20% na tarifa, que subiu muito neste ano.';
    expect(findGuardError(frase)).toBeDefined();
    expect(repairGuardedText(frase, { contract: true })).toMatch(/até 20%/);
  });

  const negacaoEmbutida = ['A cobrança da COESA não vem junto na fatura da CEMIG, conforme a proposta de cada cliente.', 'O pagamento à COESA não vem na conta da Cemig: você recebe o boleto da COESA à parte.'];
  it.each(negacaoEmbutida)('negação ou «à parte» não é cobrança embutida: %s', frase => {
    expect(findBillingClaims(frase)).toEqual([]);
    expect(qualifyBillingClaims(frase)).toBe(frase);
  });

  const negacaoSolta = [
    'Você não vai pagar nada a mais: a cobrança da COESA vem junto na conta da Cemig.',
    'A cobrança da COESA vem na fatura da Cemig, então você não vai se preocupar com isso.',
    'A mensalidade da COESA vem incluída na conta de luz e não consta outro boleto.',
    'O boleto da COESA, que não vira surpresa, vem junto na fatura da CEMIG.',
    'A parte da COESA: a cobrança da COESA vem na conta da CEMIG.',
  ];
  it.each(negacaoSolta)('negação solta na frase não libera a cobrança embutida: %s', frase => {
    expect(findBillingClaims(frase).length).toBe(1);
    expect(findGuardError(repairGuardedText(`Texto.\n\n${frase}\n\nFim.`, { contract: true }))).toBeUndefined();
  });

  it('afirmação seguida de oração negada com «conta de luz» segue barrada', () => {
    const frase = 'A cobrança da COESA vem junto na fatura da Cemig, que não vai mudar de conta de luz.';
    expect(findBillingClaims(frase).length).toBe(1);
    expect(findGuardError(repairGuardedText(`Texto.\n\n${frase}\n\nFim.`, { contract: true }))).toBeUndefined();
  });

  it.each([
    'A cobrança da COESA não vem junto na fatura da CEMIG, conforme a proposta de cada cliente.',
    'O pagamento à COESA não vem na conta da Cemig: você recebe o boleto da COESA à parte.',
    'A cobrança da COESA não vem na conta de luz da Cemig.',
    'O boleto da COESA vem à parte, não na conta da Cemig.',
  ])('negação da cobrança embutida segue livre: %s', frase => {
    expect(findBillingClaims(frase)).toEqual([]);
  });

  const aParteQue = [
    'O valor da COESA vem embutido na fatura da Cemig, a parte que você já conhece.',
    'A mensalidade da COESA vem incluída na conta de luz, a parte mais simples do processo.',
  ];
  it.each(aParteQue)('«a parte que/mais/da» não é cobrança separada: %s', frase => {
    expect(findBillingClaims(frase).length).toBe(1);
  });

  const aParteAdverbio = ['O boleto da COESA vem à parte, não na conta da Cemig.', 'Você recebe o boleto da COESA à parte.'];
  it.each(aParteAdverbio)('«à parte» como advérbio segue livre: %s', frase => {
    expect(findBillingClaims(frase)).toEqual([]);
  });

  const terceiroAumento = ['Com o reajuste, você paga 20% a mais e a economia some.', 'Você tem 20% de imposto na conta, e o desconto incide só sobre a energia.'];
  it.each(terceiroAumento)('aumento de terceiro não ganha «até»: %s', frase => {
    expect(qualifyFixedDiscount(frase)).toBe(frase);
  });

  it('«você tem 20% de desconto na tarifa» ainda ganha «até»', () => {
    expect(qualifyFixedDiscount('Você tem 20% de desconto na tarifa.')).toMatch(/até 20%/);
  });
});

describe('nome da marca no texto do artigo', () => {
  it.each([
    ['Na Coesa Solar, a condição é de até 20%.', 'Na COESA, a condição é de até 20%.'],
    ['A assinatura da Coesa Solar em Minas Gerais.', 'A assinatura da COESA em Minas Gerais.'],
    ['### Como funciona a assinatura da Coesa Solar em Minas Gerais', '### Como funciona a assinatura da COESA em Minas Gerais'],
    ['Veja a [busca de conteúdos da Coesa Solar](https://coesaenergia.com.br/?s=creditos+de+energia).', 'Veja a [busca de conteúdos da COESA](https://coesaenergia.com.br/?s=creditos+de+energia).'],
    ['- A Coesa Solar oferece desconto de até 20% sobre a energia compensada, conforme a proposta.', '- A COESA oferece desconto de até 20% sobre a energia compensada, conforme a proposta.'],
    ['coesa solar e Coesa Solar', 'COESA e COESA'],
  ])('troca o nome em %s', (entrada, saida) => {
    expect(qualifyBrandName(entrada)).toBe(saida);
  });

  it.each([
    'Veja [o guia](https://coesaenergia.com.br/blog/coesa-solar).',
    'Veja [o guia](https://coesaenergia.com.br/?s=Coesa%20Solar).',
    'A COESA oferece desconto de até 20%.',
    'O site coesasolar.com.br está no ar.',
  ])('preserva %s', (texto) => {
    expect(qualifyBrandName(texto)).toBe(texto);
  });

  it('é idempotente', () => {
    const uma = qualifyBrandName('Na Coesa Solar, o desconto é de até 20%.');
    expect(qualifyBrandName(uma)).toBe(uma);
  });
});
