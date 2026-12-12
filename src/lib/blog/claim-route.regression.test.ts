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
import { getPublishedKeywords } from '@/lib/blog/supabase-blog';

const claimMock = vi.fn();

vi.mock('@/lib/blog/supabase-blog', () => ({
  claimBlogRunToday: () => claimMock(),
  insertArticle: vi.fn(),
  insertRunLog: vi.fn(),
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
const { resolveKeywordAndBriefStep } = await import('@/workflows/generate-article');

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

  it('usa a reserva aprovada quando o Google recusa a credencial e a reserva antiga está esgotada', async () => {
    vi.mocked(fetchTopKeyword).mockRejectedValue(new FatalError('gsc_invalid_grant_no_keyword'));
    await expect(resolveKeywordAndBriefStep()).resolves.toEqual({
      keyword: reserve.keyword, brief: reserve, usedEditorialReserve: true,
    });
    expect(getAvailableEditorialReserves).toHaveBeenCalledExactlyOnceWith(['pauta publicada']);
  });

  it('conserva a precedência da pauta planejada, do GSC e da reserva antiga', async () => {
    const planned = { ...reserve, keyword: 'pauta planejada' };
    vi.mocked(getNextPlannedEntry).mockResolvedValueOnce(planned);
    await expect(resolveKeywordAndBriefStep()).resolves.toEqual({
      keyword: planned.keyword, brief: planned, usedEditorialReserve: false,
    });
    expect(fetchTopKeyword).not.toHaveBeenCalled();
    vi.mocked(fetchTopKeyword).mockResolvedValueOnce('pauta do GSC').mockResolvedValueOnce('pauta antiga');
    await expect(resolveKeywordAndBriefStep()).resolves.toEqual({
      keyword: 'pauta do GSC', brief: null, usedEditorialReserve: false,
    });
    await expect(resolveKeywordAndBriefStep()).resolves.toEqual({
      keyword: 'pauta antiga', brief: null, usedEditorialReserve: false,
    });
    expect(getAvailableEditorialReserves).not.toHaveBeenCalled();
  });

  it('preserva a falha terminal original quando todas as fontes estão esgotadas', async () => {
    const failure = new FatalError('gsc_invalid_grant_no_keyword');
    vi.mocked(fetchTopKeyword).mockRejectedValue(failure);
    vi.mocked(getAvailableEditorialReserves).mockResolvedValue([]);
    await expect(resolveKeywordAndBriefStep()).rejects.toBe(failure);
  });

  it('consulta a reserva quando o Search Console não retorna pauta inédita', async () => {
    await expect(resolveKeywordAndBriefStep()).resolves.toEqual({
      keyword: reserve.keyword, brief: reserve, usedEditorialReserve: true,
    });
  });

  it('registra a decisão de origem quando o GSC devolve o mesmo termo de uma reserva', async () => {
    vi.mocked(fetchTopKeyword).mockResolvedValue(reserve.keyword);
    await expect(resolveKeywordAndBriefStep()).resolves.toEqual({
      keyword: reserve.keyword, brief: null, usedEditorialReserve: false,
    });
    expect(getAvailableEditorialReserves).not.toHaveBeenCalled();
  });

  it('mantém falhas inesperadas retentáveis sem mudar de fonte', async () => {
    const failure = new Error('unexpected');
    vi.mocked(fetchTopKeyword).mockRejectedValue(failure);
    await expect(resolveKeywordAndBriefStep()).rejects.toBe(failure);
    expect(getAvailableEditorialReserves).not.toHaveBeenCalled();
  });
});
