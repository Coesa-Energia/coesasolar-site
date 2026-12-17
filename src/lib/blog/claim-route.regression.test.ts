// REGRESSÃO 17/08/2026 (dia útil perdido em silêncio — ex.: 13/08 sem artigo):
// quando o claim do dia falhava (RPC coesa_blog_claim_run ausente/secret/transitório),
// a rota /api/blog/generate interpretava o erro como "já rodou hoje" e respondia
// 200 "already_run_today". O cron da Vercel via sucesso, não re-tentava e o dia útil
// ficava SEM artigo, SEM run_log e SEM sinal de erro. A rota agora distingue o erro
// e responde 500 "claim_failed", deixando a falha visível e re-tentável.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { FatalError } from 'workflow';
import { getNextPlannedEntry, getAvailableEditorialReserves } from '@/lib/blog/editorial-calendar';
import { fetchTopKeyword } from '@/lib/blog/gsc';
import { getPublishedKeywords, insertArticle, insertRunLog } from '@/lib/blog/supabase-blog';
import { checkOpenRouterBalance } from '@/lib/blog/openrouter-budget';
import { sendFailureAlertEmail } from '@/lib/blog/alert';

const claimMock = vi.fn();

vi.mock('@/lib/blog/supabase-blog', () => ({
  claimBlogRunToday: () => claimMock(),
  insertArticle: vi.fn(),
  insertRunLog: vi.fn().mockResolvedValue(undefined),
  getPublishedKeywords: vi.fn(),
  getLinkCandidates: vi.fn(),
  markAlertedIfFirstFailureToday: vi.fn().mockResolvedValue(true),
  startBlogAttempt: vi.fn().mockResolvedValue('att-claim'),
  finishBlogAttempt: vi.fn().mockResolvedValue(undefined),
  linkBlogAttemptWorkflow: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('@/lib/blog/alert', () => ({ sendFailureAlertEmail: vi.fn().mockResolvedValue(undefined) }));
vi.mock('@/lib/blog/openrouter-budget', () => ({ checkOpenRouterBalance: vi.fn().mockResolvedValue({ ok: true, remaining: 50 }) }));

vi.mock('@/lib/blog/editorial-calendar', () => ({
  getNextPlannedEntry: vi.fn(),
  getAvailableEditorialReserves: vi.fn(),
  markPublished: vi.fn(),
  saveOutlineStructure: vi.fn(),
}));

vi.mock('@/lib/blog/gsc', () => ({ fetchTopKeyword: vi.fn() }));

vi.mock('@/lib/blog/deepseek', () => ({
  generateArticleWithSections: vi.fn(),
  assembleArticleMarkdown: vi.fn(),
  regenerateSectionsWithFeedback: vi.fn(),
  injectSectionImages: vi.fn(),
  fixSimpleValidationIssues: vi.fn(),
}));

vi.mock('@/lib/blog/image-gen', () => ({
  generateAndUploadCover: vi.fn(),
  generateAndUploadBodyImages: vi.fn(),
  generateAndUploadInfographic: vi.fn(),
}));

vi.mock('@/lib/blog/image-body', () => ({
  injectInfographic: vi.fn(),
  injectInlineCtas: vi.fn(),
}));

vi.mock('@/lib/blog/validate', () => ({ validateArticle: vi.fn() }));
vi.mock('@/lib/blog/quality-gate', () => ({ runQualityGateLoop: vi.fn() }));
vi.mock('@/lib/blog/internal-links', () => ({ scoreInternalLinks: vi.fn() }));
vi.mock('@/lib/blog/distribution', () => ({
  distributeArticle: vi.fn(),
  buildDistributionArticle: vi.fn(),
}));
vi.mock('@/lib/autoblog-profile', () => ({ AUTOBLOG_PROFILE: {} }));

const { GET } = await import('@/app/api/blog/generate/route');
const { generateArticleWorkflow, resolveKeywordAndBriefStep } = await import('@/workflows/generate-article');

function authorizedRequest(): NextRequest {
  return new NextRequest('http://localhost/api/blog/generate', {
    headers: { authorization: 'Bearer test-secret' },
  });
}

describe('REGRESSÃO: /api/blog/generate não responde 200 "already_run_today" quando o claim falha', () => {
  beforeEach(() => {
    claimMock.mockReset();
    process.env.CRON_SECRET = 'test-secret';
  });

  it('claim com erro responde 500 (nunca 200) — dia útil não fica perdido em silêncio', async () => {
    claimMock.mockResolvedValue('error');

    const res = await GET(authorizedRequest());

    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'claim_failed' });
  });

  it('claim === already_run responde 200 already_run_today (no-op correto de dia já publicado)', async () => {
    claimMock.mockResolvedValue('already_run');

    const res = await GET(authorizedRequest());

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ message: 'already_run_today' });
  });

  it('sem Authorization válida responde 401 antes de qualquer claim', async () => {
    claimMock.mockResolvedValue('claimed');
    process.env.CRON_SECRET = 'test-secret';

    const res = await GET(new NextRequest('http://localhost/api/blog/generate'));

    expect(res.status).toBe(401);
    expect(claimMock).not.toHaveBeenCalled();
  });
});

describe('seleção de pauta com reserva editorial', () => {
  const reserve = { keyword: 'pauta de reserva', relatedKeywords: [], competitors: [], attentionPoints: '' };

  beforeEach(() => {
    vi.mocked(getNextPlannedEntry).mockReset().mockResolvedValue(null);
    vi.mocked(getPublishedKeywords).mockReset().mockResolvedValue(['pauta publicada']);
    vi.mocked(fetchTopKeyword).mockReset().mockResolvedValue(undefined);
    vi.mocked(getAvailableEditorialReserves).mockReset().mockResolvedValue([reserve]);
  });

  it('usa a reserva aprovada sem deixar erro do GSC interromper a seleção', async () => {
    vi.mocked(fetchTopKeyword).mockRejectedValue(new Error('GSC indisponível'));
    await expect(resolveKeywordAndBriefStep()).resolves.toEqual({
      keyword: reserve.keyword, brief: reserve, usedEditorialReserve: true,
    });
    expect(getAvailableEditorialReserves).toHaveBeenCalledExactlyOnceWith(['pauta publicada']);
    expect(fetchTopKeyword).not.toHaveBeenCalled();
  });

  it('prioriza a pauta planejada elegível e não consulta outras fontes', async () => {
    const planned = { ...reserve, keyword: 'pauta planejada' };
    vi.mocked(getNextPlannedEntry).mockResolvedValueOnce(planned);
    await expect(resolveKeywordAndBriefStep()).resolves.toEqual({
      keyword: planned.keyword, brief: planned, usedEditorialReserve: false,
    });
    expect(getNextPlannedEntry).toHaveBeenCalledExactlyOnceWith(['pauta publicada']);
    expect(fetchTopKeyword).not.toHaveBeenCalled();
    expect(getAvailableEditorialReserves).not.toHaveBeenCalled();
  });

  it('no cenário de 10/12, registra falta de pauta aprovada e para antes de gerar', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const invalid = [
        'como projetar a economia com energia solar por assinatura para consumo sazonal',
        'como avaliar os créditos de energia solar para o comércio local',
        'como comparar diferentes ofertas de energia solar por assinatura para o seu comércio',
      ];
      expect(invalid.map(keyword => keyword.length)).toEqual([78, 63, 84]);
      vi.mocked(getAvailableEditorialReserves).mockResolvedValue(invalid.map(keyword => ({ ...reserve, keyword })));
      vi.mocked(fetchTopKeyword).mockResolvedValue('sugestão inédita sem aval editorial');

      const reason = 'keyword_not_resolved: nenhuma pauta editorial aprovada elegível; reponha o calendário';
      await expect(resolveKeywordAndBriefStep()).rejects.toBeInstanceOf(FatalError);
      await expect(generateArticleWorkflow()).resolves.toEqual({ slug: null, error: reason });
      expect(insertRunLog).toHaveBeenCalledWith({ keyword: undefined, status: 'error', error: reason });
      expect(sendFailureAlertEmail).toHaveBeenCalledWith(expect.objectContaining({ error: reason }));
      expect(checkOpenRouterBalance).not.toHaveBeenCalled();
      expect(insertArticle).not.toHaveBeenCalled();
      expect(fetchTopKeyword).not.toHaveBeenCalled();
    } finally {
      warn.mockRestore();
      error.mockRestore();
    }
  });

  it('atribui origem e conserva briefing mesmo quando a mesma pauta poderia vir do GSC', async () => {
    vi.mocked(fetchTopKeyword).mockResolvedValue(reserve.keyword);
    await expect(resolveKeywordAndBriefStep()).resolves.toEqual({
      keyword: reserve.keyword, brief: reserve, usedEditorialReserve: true,
    });
    expect(fetchTopKeyword).not.toHaveBeenCalled();
  });

  it('não confunde indisponibilidade de leitura com estoque vazio', async () => {
    const failure = new Error('editorial_planned_unavailable');
    vi.mocked(getNextPlannedEntry).mockRejectedValueOnce(failure);
    await expect(resolveKeywordAndBriefStep()).rejects.toBe(failure);
    expect(getAvailableEditorialReserves).not.toHaveBeenCalled();

    const reserveFailure = new Error('editorial_reserve_unavailable');
    vi.mocked(getAvailableEditorialReserves).mockRejectedValueOnce(reserveFailure);
    await expect(resolveKeywordAndBriefStep()).rejects.toBe(reserveFailure);
  });
});
