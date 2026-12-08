import { describe, expect, it } from 'vitest';
import { CONTRACT_TERMS, findForbiddenClaims } from './forbidden-claims';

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
    ['pode cancelar a qualquer momento sem multa', 'sem multa'],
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
    'Fidelidade de 12 a 36 meses.',
    'Multa de 20%.',
    'Contrato de 15 anos.',
    'Payback em cinco anos.',
    'Garantia de 5 anos dos painéis.',
    'Você pode cancelar a qualquer momento com multa.',
  ])(
    'permite %s', text => expect(findForbiddenClaims(text)).toEqual([]),
  );

  it('devolve todas as promessas distintas', () => {
    expect(findForbiddenClaims('Sem multa, sem fidelidade e sem multa.')).toEqual(['sem multa', 'sem fidelidade']);
  });
});
