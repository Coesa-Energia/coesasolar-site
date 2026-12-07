import { renderHook } from '@testing-library/react';
import { expect, it } from 'vitest';
import { useFAQs } from './useFAQs';

it('exibe o prazo e as condições de fidelidade atualizados', () => {
  const { result } = renderHook(() => useFAQs());

  expect(result.current.faqs).toContainEqual({
    question: "Qual é o prazo do contrato? Há fidelidade?",
    answer: "Sim. Os planos com desconto têm prazo de 12 a 36 meses, definido no contrato e contado a partir da primeira injeção de energia na sua unidade. A renovação é automática, por igual período. Para não renovar, avise 90 dias antes do fim do prazo. Se sair antes, há multa de 20% sobre o saldo das contribuições do período não cumprido, calculado pela média dos últimos 3 meses.",
  });
});

it('não inclui condições contratuais antigas nas perguntas ou respostas', () => {
  const { result } = renderHook(() => useFAQs());
  const forbiddenText = /5 anos|sem multa|sem fidelidade|cancelar quando quiser/i;

  for (const { question, answer } of result.current.faqs) {
    expect(question).not.toMatch(forbiddenText);
    expect(answer).not.toMatch(forbiddenText);
  }
});
