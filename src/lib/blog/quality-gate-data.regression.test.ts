import { afterEach, describe, expect, it, vi } from 'vitest';

const createMock = vi.fn();

vi.mock('openai', () => ({
  default: class OpenAI {
    chat = { completions: { create: createMock } };
  },
}));

const { runQualityGate } = await import('./quality-gate');

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe('REGRESSÃO: o revisor automático recebe a data de hoje', () => {
  it('manda o dia da chamada na mensagem de sistema', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-29T12:00:00Z'));
    vi.stubEnv('COESASOLAR_OPENROUTER_API_KEY', 'test-key');
    createMock.mockResolvedValueOnce({ choices: [{ message: { content: '{}' } }] });

    await runQualityGate('# Artigo');

    expect(createMock.mock.calls[0][0].messages[0].content).toContain('Hoje é 29 de dezembro de 2026');
  });
});
