import { renderHook } from '@testing-library/react';
import { expect, it } from 'vitest';
import { useFAQs } from './useFAQs';

it('mostra onde ver as condições do contrato, sem prazo, aviso, multa, saída nem renovação', () => {
  const { result } = renderHook(() => useFAQs());

  expect(result.current.faqs).toContainEqual({
    question: "Onde vejo as condições do contrato?",
    answer: "As condições do plano são apresentadas na proposta, antes da assinatura.",
  });
  expect(result.current.faqs.some((f) => /Qual é o prazo do contrato/i.test(f.question))).toBe(false);
});

it('não inclui condições contratuais nas perguntas ou respostas', () => {
  const { result } = renderHook(() => useFAQs());
  const forbiddenText = /5 anos|sem multa|sem fidelidade|cancelar quando quiser|36 meses|12 a 36|multa|fidelidade|renovaç|aviso de 90|90 dias/i;

  for (const { question, answer } of result.current.faqs) {
    expect(question).not.toMatch(forbiddenText);
    expect(answer).not.toMatch(forbiddenText);
  }
});
