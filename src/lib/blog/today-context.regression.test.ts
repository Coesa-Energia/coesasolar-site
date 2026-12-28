import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { todayContext } from './today-context';

describe('REGRESSÃO: o gerador informa a data de hoje ao modelo', () => {
  it('usa o dia de Brasília, não o de UTC', () => {
    expect(todayContext(new Date('2026-12-29T01:30:00Z'))).toContain('Hoje é 28 de dezembro de 2026');
  });

  it('entra no prompt da estrutura e no de cada seção', () => {
    const source = readFileSync('src/lib/blog/deepseek.ts', 'utf8');
    expect(source.match(/\$\{todayContext\(\)\}/g)).toHaveLength(2);
  });
});
