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
    ['Contrato de 5 anos', 'contrato de 5 anos'],
    ['Contrato de cincó anos', 'cinco anos'],
    ['sem [taxa](https://exemplo.com) de cancelamento', 'sem taxa de cancelamento'],
  ])('detecta %s', (text, claim) => {
    expect(findForbiddenClaims(text)).toEqual([claim]);
  });

  it.each([CONTRACT_TERMS, 'Fidelidade de 12 a 36 meses.', 'Multa de 20%.', 'Contrato de 15 anos.'])(
    'permite %s', text => expect(findForbiddenClaims(text)).toEqual([]),
  );

  it('devolve todas as promessas distintas', () => {
    expect(findForbiddenClaims('Sem multa, sem fidelidade e sem multa.')).toEqual(['sem multa', 'sem fidelidade']);
  });
});
