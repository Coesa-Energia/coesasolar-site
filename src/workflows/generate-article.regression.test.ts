// Testa os steps do workflow DIRETAMENTE, sem bundler: "use step"/"use
// workflow" são strings literais sem efeito em runtime de teste — as
// funções são chamáveis como funções JS comuns (mesmo padrão documentado
// pelo Workflow DevKit: "Steps are just functions; without the compiler,
// 'use step' is a no-op. Test them directly").
//
// Estes testes substituem a cobertura que route.regression.test.ts tinha
// antes da migração pro Workflow DevKit (13/09/2026) — os invariantes de
// negócio (piso de palavras, alerta na 1ª falha do dia, circuit breaker de
// saldo) migraram da rota síncrona pra dentro do workflow, mas continuam
// sendo os MESMOS invariantes, testados com os MESMOS valores reais.
import { describe, it, expect, vi, beforeEach, afterAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const insertArticle = vi.fn();
const insertRunLog = vi.fn();
const markAlertedIfFirstFailureToday = vi.fn();
const finishBlogAttempt = vi.fn();
vi.mock('@/lib/blog/supabase-blog', () => ({
  claimBlogRunToday: vi.fn(),
  insertArticle,
  insertRunLog,
  finishBlogAttempt,
  getPublishedKeywords: vi.fn(),
  getLinkCandidates: vi.fn(),
  markAlertedIfFirstFailureToday,
}));

const sendFailureAlertEmail = vi.fn().mockResolvedValue(undefined);
vi.mock('@/lib/blog/alert', () => ({ sendFailureAlertEmail }));

const checkOpenRouterBalance = vi.fn();
vi.mock('@/lib/blog/openrouter-budget', () => ({ checkOpenRouterBalance }));

const getNextPlannedEntry = vi.fn();
const getAvailableEditorialReserves = vi.fn();
const fetchTopKeyword = vi.fn();
const saveOutlineStructure = vi.fn();
vi.mock('@/lib/blog/editorial-calendar', () => ({
  getNextPlannedEntry,
  getAvailableEditorialReserves,
  markPublished: vi.fn(),
  saveOutlineStructure,
}));
vi.mock('@/lib/blog/gsc', () => ({ fetchTopKeyword }));
const regenerateSectionsWithFeedback = vi.fn();
const regenerateWithFeedback = vi.fn();
const assembleArticleMarkdown = vi.fn(() => 'conteúdo regenerado');
const generateArticleStructure = vi.fn();
const writeSection = vi.fn();
const buildArticleFromSections = vi.fn();
vi.mock('@/lib/blog/deepseek', () => ({
  generateArticleStructure,
  writeSection,
  enrichSectionBriefs: vi.fn((sections: unknown) => sections),
  buildArticleFromSections,
  assembleArticleMarkdown,
  regenerateWithFeedback,
  regenerateSectionsWithFeedback,
  injectSectionImages: vi.fn((content: string) => content),
  fixSimpleValidationIssues: vi.fn((article: unknown) => article),
}));
vi.mock('@/lib/blog/image-gen', () => ({
  generateAndUploadCover: vi.fn(),
  generateAndUploadBodyImages: vi.fn(),
  generateAndUploadInfographic: vi.fn(),
}));
vi.mock('@/lib/blog/image-body', () => ({
  injectInfographic: vi.fn((content: string) => content),
  injectInlineCtas: vi.fn((content: string) => content),
}));

const countArticleWords = vi.fn(() => 5000);
vi.mock('@/lib/blog/validate', () => ({
  countArticleWords,
  MIN_ACCEPTABLE_ARTICLE_WORDS: 4050,
  MIN_ARTICLE_WORDS: 4500,
  validateArticle: vi.fn(() => ({ ok: true, issues: [] })),
}));

const runQualityGateLoop = vi.fn();
vi.mock('@/lib/blog/quality-gate', () => ({ runQualityGateLoop }));

vi.mock('@/lib/blog/internal-links', () => ({ scoreInternalLinks: vi.fn(() => []) }));
vi.mock('@/lib/blog/distribution', () => ({ distributeArticle: vi.fn(), buildDistributionArticle: vi.fn() }));
const revalidatePath = vi.fn();
vi.mock('next/cache', () => ({ revalidatePath }));

const {
  checkBalanceStep,
  resolveKeywordAndBriefStep,
  qualityGateAndPublishStep,
  recordFailureStep,
  generateArticleWorkflow,
  generateStructureStep,
} = await import('./generate-article');

const ARTICLE_STUB = {
  title: 'T', slug: 'slug-ok', meta_desc: 'M', image_prompt: 'p', content: 'conteúdo',
  structure: {
    sections: [{ h2: 'Seção 1' }, { h2: 'Seção 2' }],
    faq: [], summary_bullets: [], title: 'T', page_title: 'T', slug: 'slug-ok', meta_desc: 'M',
    cover_image_prompt: 'p', cover_alt: null, category: null,
  },
  bodies: [], sectionImagePrompts: [], cover_alt: null, category: null,
} as unknown as Parameters<typeof qualityGateAndPublishStep>[1];

describe('resolveKeywordAndBriefStep', () => {
  const firstReserve = 'como projetar a economia com energia solar por assinatura para consumo sazonal';
  const makeReserve = (keyword: string) => ({
    keyword, relatedKeywords: [], competitors: [], attentionPoints: '',
  });
  const reserves = [
    firstReserve,
    'como comparar planos de energia solar para pequenos bares',
    'como pagar menos na conta de luz das lojas no verão',
    'como avaliar os créditos de energia solar para o comércio local',
    'como comparar diferentes ofertas de energia solar por assinatura para o seu comércio',
  ].map(makeReserve);

  it('pula a primeira reserva após esgotar pauta e GSC', async () => {
    getNextPlannedEntry.mockResolvedValueOnce(null);
    fetchTopKeyword.mockResolvedValueOnce(undefined);
    getAvailableEditorialReserves.mockResolvedValueOnce(reserves);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      expect(reserves.map(entry => entry.keyword.length)).toEqual([78, 57, 51, 63, 84]);
      await expect(resolveKeywordAndBriefStep()).resolves.toEqual({
        keyword: reserves[1]!.keyword,
        brief: reserves[1],
        usedEditorialReserve: true,
      });
      expect(warn).toHaveBeenCalledWith(expect.stringContaining(firstReserve));
    } finally {
      warn.mockRestore();
    }
  });

  it('pula uma reserva com promessa contratual e escolhe a próxima', async () => {
    const forbidden = makeReserve('energia solar sem fidelidade');
    const valid = reserves[1]!;
    getNextPlannedEntry.mockResolvedValueOnce(null);
    fetchTopKeyword.mockResolvedValueOnce(undefined);
    getAvailableEditorialReserves.mockResolvedValueOnce([forbidden, valid]);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      await expect(resolveKeywordAndBriefStep()).resolves.toEqual({
        keyword: valid.keyword, brief: valid, usedEditorialReserve: true,
      });
      expect(warn).toHaveBeenCalledWith(expect.stringContaining(forbidden.keyword));
    } finally {
      warn.mockRestore();
    }
  });

  it.each([
    [reserves[0]!.keyword, reserves[3]!.keyword],
    ['energia solar sem fidelidade', 'energia solar sem multa'],
  ])('ignora pauta %s e consulta GSC %s e segue para a reserva', async (planned, gsc) => {
    getNextPlannedEntry.mockResolvedValueOnce(makeReserve(planned));
    fetchTopKeyword.mockResolvedValueOnce(gsc);
    getAvailableEditorialReserves.mockResolvedValueOnce([reserves[2]]);
    await expect(resolveKeywordAndBriefStep()).resolves.toMatchObject({
      keyword: reserves[2]!.keyword, usedEditorialReserve: true,
    });
  });
});

describe('qualityGateAndPublishStep — promessas contratuais', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    runQualityGateLoop.mockImplementation(async (content: unknown) => ({ content, judged: { skipped: true } }));
    insertArticle.mockResolvedValue('slug-ok');
  });

  it.each([
    ['title', { title: 'Kw' }],
    ['page_title', { page_title: 'T' }],
    ['meta_desc', { meta_desc: 'Entenda como funciona a energia solar por assinatura da COESA e faça sua simulação.' }],
    ['cover_alt', { cover_alt: 'Painéis solares de uma usina da COESA' }],
  ])('troca a promessa em %s por um valor seguro e publica', async (field, esperado) => {
    const article = { ...ARTICLE_STUB, [field]: 'SEM FIDELIDADE' };
    await expect(qualityGateAndPublishStep('kw', article, 'conteúdo', null, [], null, null))
      .resolves.toEqual({ slug: 'slug-ok', warnings: [] });
    expect(insertArticle).toHaveBeenCalledWith(expect.objectContaining(esperado));
  });

  it('troca o slug com promessa pelo slug do título e publica', async () => {
    const article = { ...ARTICLE_STUB, slug: 'energia-solar-sem-multa' };
    await expect(qualityGateAndPublishStep('kw', article, 'conteúdo', null, [], null, null))
      .resolves.toEqual({ slug: 'slug-ok', warnings: [] });
    expect(insertArticle).toHaveBeenCalledWith(expect.objectContaining({ slug: 't' }));
  });

  it('título com prazo de contrato usa a palavra-chave limpa; palavra-chave suja usa o título seguro', async () => {
    const article = { ...ARTICLE_STUB, title: 'Contrato de 24 meses: vale a pena?' };
    await qualityGateAndPublishStep('economia na conta de luz', article, 'conteúdo', null, [], null, null);
    expect(insertArticle).toHaveBeenLastCalledWith(expect.objectContaining({ title: 'Economia na conta de luz' }));
    await qualityGateAndPublishStep('energia com multa', article, 'conteúdo', null, [], null, null);
    expect(insertArticle).toHaveBeenLastCalledWith(expect.objectContaining({ title: 'Energia solar por assinatura: como funciona' }));
  });

  it.each(['slug', 'title', 'page_title', 'meta_desc'])('limpa %s com promessa que aparece só depois do gate', async field => {
    runQualityGateLoop.mockResolvedValueOnce({
      content: { article: { ...ARTICLE_STUB, [field]: 'cancele-a-qualquer-momento' }, content: 'conteúdo' },
      judged: { skipped: true },
    });
    await expect(qualityGateAndPublishStep('kw', ARTICLE_STUB, 'conteúdo', null, [], null, null))
      .resolves.toEqual({ slug: 'slug-ok', warnings: [] });
    const gravado = insertArticle.mock.calls[0]![0] as Record<string, string>;
    expect(gravado[field]).not.toMatch(/cancele/i);
  });

  describe.each(['slug', 'title', 'page_title', 'meta_desc'])('travas editoriais em %s', field => {
    it.each([
      ['20% de desconto', 'fixed_discount_claim:20% de desconto'],
      ['nota interna', 'internal_note:nota interna'],
      ['Desconto de até 25% na energia', 'fixed_discount_claim:desconto de 20%'],
    ])('bloqueia %s antes do gate e na publicação', async (value, error) => {
      const article = { ...ARTICLE_STUB, [field]: field === 'slug' ? value.replaceAll(' ', '-') : value };
      await expect(qualityGateAndPublishStep('kw', article, 'conteúdo', null, [], null, null))
        .resolves.toEqual({ error });
      expect(runQualityGateLoop).not.toHaveBeenCalled();
      expect(insertArticle).not.toHaveBeenCalled();

      runQualityGateLoop.mockResolvedValueOnce({ content: { article, content: 'conteúdo' }, judged: { skipped: true } });
      await expect(qualityGateAndPublishStep('kw', ARTICLE_STUB, 'conteúdo', null, [], null, null))
        .resolves.toEqual({ error });
      expect(runQualityGateLoop).toHaveBeenCalledOnce();
      expect(insertArticle).not.toHaveBeenCalled();
    });
  });

  it.each([
    ['TODO: conferir fonte', 'internal_note:todo'],
    ['Bifásica | 50 kWh', 'unqualified_biphasic_50_kwh'],
    ['![Selo de qualidade](/foto.webp)', 'forbidden_image_claim:selo'],
    ['Desconto de até 25% na energia', 'fixed_discount_claim:desconto de 20%'],
    ['de 15% a 20% de desconto', 'fixed_discount_claim:20% sem até'],
  ])('bloqueia conteúdo final com %s', async (content, error) => {
    runQualityGateLoop.mockResolvedValueOnce({
      content: { article: ARTICLE_STUB, content },
      judged: { skipped: true },
    });
    await expect(qualityGateAndPublishStep('kw', ARTICLE_STUB, 'conteúdo', null, [], null, null))
      .resolves.toEqual({ error });
    expect(insertArticle).not.toHaveBeenCalled();
  });

  it('conserta «20% de desconto» para «até 20%» e publica', async () => {
    runQualityGateLoop.mockResolvedValueOnce({
      content: { article: ARTICLE_STUB, content: '20% de desconto' },
      judged: { skipped: true },
    });
    await expect(qualityGateAndPublishStep('kw', ARTICLE_STUB, 'conteúdo', null, [], null, null))
      .resolves.toEqual({ slug: 'slug-ok', warnings: [] });
    expect(insertArticle).toHaveBeenCalledWith(expect.objectContaining({ content: expect.stringContaining('até 20% de desconto') }));
  });

  it('troca «Coesa Solar» por «COESA» no texto e nos metadados, sem tocar no endereço dos links', async () => {
    const article = {
      ...ARTICLE_STUB,
      title: 'Coesa Solar: como funciona',
      page_title: 'Assinatura da Coesa Solar',
      meta_desc: 'Entenda a Coesa Solar.',
      cover_alt: 'Usina da Coesa Solar',
    };
    runQualityGateLoop.mockResolvedValueOnce({
      content: { article, content: 'Na Coesa Solar, veja [a busca da Coesa Solar](https://coesaenergia.com.br/?s=Coesa%20Solar).' },
      judged: { skipped: true },
    });
    await expect(qualityGateAndPublishStep('kw', article, 'conteúdo', null, [], null, null))
      .resolves.toEqual({ slug: 'slug-ok', warnings: [] });
    expect(insertArticle).toHaveBeenCalledWith(expect.objectContaining({
      title: 'COESA: como funciona',
      page_title: 'Assinatura da COESA',
      meta_desc: 'Entenda a COESA.',
      cover_alt: 'Usina da COESA',
      content: 'Na COESA, veja [a busca da COESA](https://coesaenergia.com.br/?s=Coesa%20Solar).',
    }));
  });

  it('bloqueia certificação no alt da capa', async () => {
    const article = { ...ARTICLE_STUB, cover_alt: 'Certificação oficial' };
    await expect(qualityGateAndPublishStep('kw', article, 'conteúdo', null, [], null, null))
      .resolves.toEqual({ error: 'forbidden_image_claim:certificacao' });
    expect(insertArticle).not.toHaveBeenCalled();
  });

  it('publica o conteúdo com ressalvas', async () => {
    const content = 'Bifásica a 3 fios | 50 kWh\n\nDesconto de até 20% sobre a energia compensada.';
    const article = { ...ARTICLE_STUB, meta_desc: 'Desconto de até 20% sobre a energia compensada.' };
    await expect(qualityGateAndPublishStep('kw', article, content, null, [], null, null))
      .resolves.toEqual({ slug: 'slug-ok', warnings: [] });
    expect(insertArticle).toHaveBeenCalledWith(expect.objectContaining({ content, meta_desc: article.meta_desc }));
  });

  it('regenera só a seção com promessa em tabela e, se a promessa persistir, troca a célula e publica', async () => {
    const { assembleArticleMarkdown: assemble } =
      await vi.importActual<typeof import('@/lib/blog/deepseek')>('@/lib/blog/deepseek');
    assembleArticleMarkdown.mockImplementation(assemble);
    const bodies = ['Seção válida', '| Plano | Cancele quando quiser |'];
    const content = assemble(ARTICLE_STUB.structure, bodies);
    const article = { ...ARTICLE_STUB, bodies, content };
    regenerateSectionsWithFeedback.mockResolvedValueOnce(bodies);
    try {
      await expect(qualityGateAndPublishStep('kw', article, content, null, [], null, null))
        .resolves.toEqual({ slug: 'slug-ok', warnings: [] });
    } finally {
      assembleArticleMarkdown.mockImplementation(() => 'conteúdo regenerado');
    }
    expect(regenerateSectionsWithFeedback).toHaveBeenCalledTimes(1);
    expect(regenerateSectionsWithFeedback).toHaveBeenCalledWith('kw', article.structure, bodies, [
      expect.objectContaining({
        severity: 'P0', section: 'Seção 2',
        fix_instruction: expect.stringContaining('As condições do plano são apresentadas na proposta, antes da assinatura.'),
      }),
    ]);
    expect(insertArticle).toHaveBeenCalledWith(expect.objectContaining({
      content: expect.stringContaining('| Consulte a proposta | Consulte a proposta |'),
    }));
  });

  it('frase do artigo da igreja: regenera a seção uma vez e, se repetir, a frase sai e entra a permitida', async () => {
    const { assembleArticleMarkdown: assemble } =
      await vi.importActual<typeof import('@/lib/blog/deepseek')>('@/lib/blog/deepseek');
    assembleArticleMarkdown.mockImplementation(assemble);
    const errada = 'Os planos com desconto têm fidelidade de 12 a 36 meses e multa em caso de saída antecipada.';
    const bodies = ['Seção válida.', `A igreja pode assinar. ${errada} Veja a simulação.`];
    const content = assemble(ARTICLE_STUB.structure, bodies);
    regenerateSectionsWithFeedback.mockResolvedValueOnce(bodies);
    try {
      await expect(qualityGateAndPublishStep('kw', { ...ARTICLE_STUB, bodies, content }, content, null, [], null, null))
        .resolves.toEqual({ slug: 'slug-ok', warnings: [] });
    } finally {
      assembleArticleMarkdown.mockImplementation(() => 'conteúdo regenerado');
    }
    expect(regenerateSectionsWithFeedback).toHaveBeenCalledTimes(1);
    const gravado = (insertArticle.mock.calls[0]![0] as { content: string }).content;
    expect(gravado).toContain('A igreja pode assinar. As condições do plano são apresentadas na proposta, antes da assinatura. Veja a simulação.');
    expect(gravado).not.toMatch(/fidelidade|multa|saída antecipada/i);
  });

  it('instrução de redação vazada: regenera a seção uma vez e, se repetir, o parágrafo sai junto com o título', async () => {
    const { assembleArticleMarkdown: assemble } =
      await vi.importActual<typeof import('@/lib/blog/deepseek')>('@/lib/blog/deepseek');
    assembleArticleMarkdown.mockImplementation(assemble);
    const vazada = 'Analise viabilidade econômica atual com tarifas em alta. Fale sobre o futuro da modalidade. Feche com CTA explícito.';
    const bodies = ['Seção válida, com texto de verdade para o leitor entender como funciona a energia solar por assinatura.', vazada];
    const content = assemble(ARTICLE_STUB.structure, bodies);
    regenerateSectionsWithFeedback.mockResolvedValueOnce(bodies);
    try {
      await expect(qualityGateAndPublishStep('kw', { ...ARTICLE_STUB, bodies, content }, content, null, [], null, null))
        .resolves.toEqual({ slug: 'slug-ok', warnings: [] });
    } finally {
      assembleArticleMarkdown.mockImplementation(() => 'conteúdo regenerado');
    }
    expect(regenerateSectionsWithFeedback).toHaveBeenCalledTimes(1);
    const gravado = (insertArticle.mock.calls[0]![0] as { content: string }).content;
    expect(gravado).toContain('## Seção 1');
    expect(gravado).not.toContain('## Seção 2');
    expect(gravado).not.toMatch(/Analise viabilidade|Feche com CTA/);
  });

  it('texto normal com «descreva» e «analise» falando com o leitor não é barrado nem regenerado', async () => {
    const { assembleArticleMarkdown: assemble } =
      await vi.importActual<typeof import('@/lib/blog/deepseek')>('@/lib/blog/deepseek');
    assembleArticleMarkdown.mockImplementation(assemble);
    const bodies = ['Analise sua conta de luz antes de contratar e descreva seu consumo no simulador para ver a economia.', 'Seção válida.'];
    const content = assemble(ARTICLE_STUB.structure, bodies);
    try {
      await expect(qualityGateAndPublishStep('kw', { ...ARTICLE_STUB, bodies, content }, content, null, [], null, null))
        .resolves.toEqual({ slug: 'slug-ok', warnings: [] });
    } finally {
      assembleArticleMarkdown.mockImplementation(() => 'conteúdo regenerado');
    }
    expect(regenerateSectionsWithFeedback).not.toHaveBeenCalled();
    const gravado = (insertArticle.mock.calls[0]![0] as { content: string }).content;
    expect(gravado).toContain('Analise sua conta de luz antes de contratar');
  });

  it('se a regeneração única limpar a seção, usa o texto novo sem a frase permitida', async () => {
    const { assembleArticleMarkdown: assemble } =
      await vi.importActual<typeof import('@/lib/blog/deepseek')>('@/lib/blog/deepseek');
    assembleArticleMarkdown.mockImplementation(assemble);
    const bodies = ['Seção válida.', 'Nosso plano tem renovação automática.'];
    const content = assemble(ARTICLE_STUB.structure, bodies);
    regenerateSectionsWithFeedback.mockResolvedValueOnce(['Seção válida.', 'Texto revisado e limpo.']);
    try {
      await expect(qualityGateAndPublishStep('kw', { ...ARTICLE_STUB, bodies, content }, content, null, [], null, null))
        .resolves.toEqual({ slug: 'slug-ok', warnings: [] });
    } finally {
      assembleArticleMarkdown.mockImplementation(() => 'conteúdo regenerado');
    }
    expect(regenerateSectionsWithFeedback).toHaveBeenCalledTimes(1);
    const gravado = (insertArticle.mock.calls[0]![0] as { content: string }).content;
    expect(gravado).toContain('Texto revisado e limpo.');
    expect(gravado).not.toContain('As condições do plano');
  });

  it('artigo limpo passa sem regeneração e sem a frase permitida', async () => {
    const { assembleArticleMarkdown: assemble } =
      await vi.importActual<typeof import('@/lib/blog/deepseek')>('@/lib/blog/deepseek');
    assembleArticleMarkdown.mockImplementation(assemble);
    const bodies = ['A energia solar por assinatura reduz a conta de luz.', 'O desconto é de até 20% sobre a energia compensada, conforme a proposta. Faça sua simulação.'];
    const content = assemble(ARTICLE_STUB.structure, bodies);
    try {
      await expect(qualityGateAndPublishStep('kw', { ...ARTICLE_STUB, bodies, content }, content, null, [], null, null))
        .resolves.toEqual({ slug: 'slug-ok', warnings: [] });
    } finally {
      assembleArticleMarkdown.mockImplementation(() => 'conteúdo regenerado');
    }
    expect(regenerateSectionsWithFeedback).not.toHaveBeenCalled();
    expect(insertArticle).toHaveBeenCalledWith(expect.objectContaining({ content }));
  });

  it('qualifica bifásica com 50 kWh sem nova chamada ao modelo e publica', async () => {
    const { assembleArticleMarkdown: assemble } =
      await vi.importActual<typeof import('@/lib/blog/deepseek')>('@/lib/blog/deepseek');
    assembleArticleMarkdown.mockImplementation(assemble);
    const bodies = ['Corpo válido.', 'A ligação bifásica cobra 50 kWh.'];
    const content = assemble(ARTICLE_STUB.structure, bodies);
    const article = { ...ARTICLE_STUB, bodies, content };
    try {
      await expect(qualityGateAndPublishStep('kw', article, content, null, [], null, null))
        .resolves.toEqual({ slug: 'slug-ok', warnings: [] });
    } finally {
      assembleArticleMarkdown.mockImplementation(() => 'conteúdo regenerado');
    }
    expect(regenerateSectionsWithFeedback).not.toHaveBeenCalled();
    expect(insertArticle).toHaveBeenCalledWith(expect.objectContaining({
      content: expect.stringContaining('A ligação bifásica a 3 condutores cobra 50 kWh.'),
    }));
  });

  it('pede correção da seção ambígua e bloqueia se a frase persistir', async () => {
    const { assembleArticleMarkdown: assemble } =
      await vi.importActual<typeof import('@/lib/blog/deepseek')>('@/lib/blog/deepseek');
    assembleArticleMarkdown.mockImplementation(assemble);
    const bodies = ['Corpo válido.', 'A ligação bifásica cobra 30 ou 50 kWh.'];
    const content = assemble(ARTICLE_STUB.structure, bodies);
    const article = { ...ARTICLE_STUB, bodies, content };
    regenerateSectionsWithFeedback.mockResolvedValueOnce(bodies);
    try {
      await expect(qualityGateAndPublishStep('kw', article, content, null, [], null, null))
        .resolves.toEqual({ error: 'unqualified_biphasic_50_kwh' });
    } finally {
      assembleArticleMarkdown.mockImplementation(() => 'conteúdo regenerado');
    }
    expect(regenerateSectionsWithFeedback).toHaveBeenCalledWith('kw', article.structure, bodies, [
      expect.objectContaining({ severity: 'P0', section: 'Seção 2', fix_instruction: expect.stringContaining('REN ANEEL 1.000/2021, art. 291') }),
    ]);
    expect(insertArticle).not.toHaveBeenCalled();
  });

  it('publica depois que a correção da seção ambígua qualifica a ligação', async () => {
    const { assembleArticleMarkdown: assemble } =
      await vi.importActual<typeof import('@/lib/blog/deepseek')>('@/lib/blog/deepseek');
    assembleArticleMarkdown.mockImplementation(assemble);
    const bodies = ['Corpo válido.', 'A ligação bifásica cobra 30 ou 50 kWh.'];
    const repaired = ['Corpo válido.', 'A bifásica a 2 condutores cobra 30 kWh e a bifásica a 3 condutores, 50 kWh.'];
    const content = assemble(ARTICLE_STUB.structure, bodies);
    regenerateSectionsWithFeedback.mockResolvedValueOnce(repaired);
    try {
      await expect(qualityGateAndPublishStep('kw', { ...ARTICLE_STUB, bodies, content }, content, null, [], null, null))
        .resolves.toEqual({ slug: 'slug-ok', warnings: [] });
    } finally {
      assembleArticleMarkdown.mockImplementation(() => 'conteúdo regenerado');
    }
    expect(insertArticle).toHaveBeenCalledWith(expect.objectContaining({ content: expect.stringContaining(repaired[1]!) }));
  });

  it('troca desconto fechado pela forma com até sem nova chamada ao modelo e publica', async () => {
    const { assembleArticleMarkdown: assemble } =
      await vi.importActual<typeof import('@/lib/blog/deepseek')>('@/lib/blog/deepseek');
    assembleArticleMarkdown.mockImplementation(assemble);
    const bodies = ['Corpo válido.', 'Assinantes têm desconto de 20% sobre a energia compensada.'];
    const content = assemble(ARTICLE_STUB.structure, bodies);
    try {
      await expect(qualityGateAndPublishStep('kw', { ...ARTICLE_STUB, bodies, content }, content, null, [], null, null))
        .resolves.toEqual({ slug: 'slug-ok', warnings: [] });
    } finally {
      assembleArticleMarkdown.mockImplementation(() => 'conteúdo regenerado');
    }
    expect(regenerateSectionsWithFeedback).not.toHaveBeenCalled();
    expect(insertArticle).toHaveBeenCalledWith(expect.objectContaining({
      content: expect.stringContaining('desconto de até 20% sobre a energia compensada'),
    }));
  });

  it('pede correção da seção com desconto ambíguo e bloqueia se persistir', async () => {
    const { assembleArticleMarkdown: assemble } =
      await vi.importActual<typeof import('@/lib/blog/deepseek')>('@/lib/blog/deepseek');
    assembleArticleMarkdown.mockImplementation(assemble);
    const bodies = ['Corpo válido.', 'Assinantes têm desconto de **20%** na energia.'];
    const content = assemble(ARTICLE_STUB.structure, bodies);
    regenerateSectionsWithFeedback.mockResolvedValueOnce(bodies);
    try {
      await expect(qualityGateAndPublishStep('kw', { ...ARTICLE_STUB, bodies, content }, content, null, [], null, null))
        .resolves.toEqual({ error: 'fixed_discount_claim:desconto de 20%' });
    } finally {
      assembleArticleMarkdown.mockImplementation(() => 'conteúdo regenerado');
    }
    expect(regenerateSectionsWithFeedback).toHaveBeenCalledWith('kw', ARTICLE_STUB.structure, bodies, [
      expect.objectContaining({ severity: 'P0', section: 'Seção 2', fix_instruction: expect.stringContaining('desconto de até 20% sobre a energia compensada') }),
    ]);
    expect(insertArticle).not.toHaveBeenCalled();
  });

  it('corrige bifásica e desconto no mesmo artigo e publica', async () => {
    const { assembleArticleMarkdown: assemble } =
      await vi.importActual<typeof import('@/lib/blog/deepseek')>('@/lib/blog/deepseek');
    assembleArticleMarkdown.mockImplementation(assemble);
    const bodies = ['A ligação bifásica cobra 50 kWh.', 'Economize 20% na energia compensada.'];
    const content = assemble(ARTICLE_STUB.structure, bodies);
    try {
      await expect(qualityGateAndPublishStep('kw', { ...ARTICLE_STUB, bodies, content }, content, null, [], null, null))
        .resolves.toEqual({ slug: 'slug-ok', warnings: [] });
    } finally {
      assembleArticleMarkdown.mockImplementation(() => 'conteúdo regenerado');
    }
    expect(regenerateSectionsWithFeedback).not.toHaveBeenCalled();
    expect(insertArticle).toHaveBeenCalledWith(expect.objectContaining({
      content: expect.stringMatching(/bifásica a 3 condutores cobra 50 kWh[\s\S]*Economize até 20%/),
    }));
  });

  describe.each([
    ['internal_note', 'Texto pronto. Nota interna: revisar valores.', 'internal_note:nota interna', 'nunca deixe nota interna'],
    ['internal_note:todo', 'TODO: conferir fonte da tarifa.', 'internal_note:todo', 'nunca deixe nota interna'],
    ['unqualified_biphasic_50_kwh', 'A ligação bifásica cobra 50 kWh.', undefined, 'bifásica a 3 condutores cobra 50 kWh'],
    ['unqualified_biphasic_50_kwh (ambíguo)', 'A ligação bifásica cobra 30 ou 50 kWh.', 'unqualified_biphasic_50_kwh', 'REN ANEEL 1.000/2021, art. 291'],
    ['forbidden_image_claim', '![Painel](/p.webp)\n_Selo de qualidade da usina_', 'forbidden_image_claim:selo', 'nunca cite selo'],
    ['fixed_discount_claim', 'Assinantes têm desconto de 20% na energia compensada.', undefined, 'desconto de até 20% na energia compensada'],
    ['fixed_discount_claim (ambíguo)', 'Assinantes têm desconto de **20%** na energia.', 'fixed_discount_claim:desconto de 20%', 'desconto de até 20% sobre a energia compensada'],
    ['forbidden_sales_cta', 'Simule sua economia grátis.', 'forbidden_sales_cta:gratis', 'Faça sua simulação'],
  ] as Array<[string, string, string | undefined, string]>)('trava %s', (_name, body, blockedError, expected) => {
    const run = async (regenerated: string) => {
      const { assembleArticleMarkdown: assemble } =
        await vi.importActual<typeof import('@/lib/blog/deepseek')>('@/lib/blog/deepseek');
      assembleArticleMarkdown.mockImplementation(assemble);
      const bodies = ['Corpo válido.', body];
      const content = assemble(ARTICLE_STUB.structure, bodies);
      regenerateSectionsWithFeedback.mockReset();
      regenerateSectionsWithFeedback.mockResolvedValueOnce(['Corpo válido.', regenerated]);
      try {
        return await qualityGateAndPublishStep('kw', { ...ARTICLE_STUB, bodies, content }, content, null, [], null, null);
      } finally {
        assembleArticleMarkdown.mockImplementation(() => 'conteúdo regenerado');
      }
    };

    if (blockedError) {
      it('regenera a seção uma vez com a regra da trava e bloqueia se persistir', async () => {
        await expect(run(body)).resolves.toEqual({ error: blockedError });
        expect(regenerateSectionsWithFeedback).toHaveBeenCalledTimes(1);
        expect(regenerateSectionsWithFeedback).toHaveBeenCalledWith('kw', ARTICLE_STUB.structure, expect.any(Array), [
          expect.objectContaining({ severity: 'P0', section: 'Seção 2', fix_instruction: expect.stringContaining(expected) }),
        ]);
        expect(insertArticle).not.toHaveBeenCalled();
      });

      it('publica quando a regeneração única limpa a seção', async () => {
        await expect(run('Texto revisado e sem pendências.')).resolves.toEqual({ slug: 'slug-ok', warnings: [] });
        expect(regenerateSectionsWithFeedback).toHaveBeenCalledTimes(1);
        expect(insertArticle).toHaveBeenCalledWith(expect.objectContaining({ content: expect.stringContaining('Texto revisado e sem pendências.') }));
      });
    } else {
      it('reescreve pela forma aprovada sem regeneração e publica', async () => {
        await expect(run(body)).resolves.toEqual({ slug: 'slug-ok', warnings: [] });
        expect(regenerateSectionsWithFeedback).not.toHaveBeenCalled();
        expect(insertArticle).toHaveBeenCalledWith(expect.objectContaining({ content: expect.stringContaining(expected) }));
      });
    }
  });

  it('aceita um rascunho sintético com as chamadas aprovadas', async () => {
    const content = '## Sua conta\n\nVeja como funciona.\n\n> **[Faça sua simulação](https://coesaenergia.com.br/)**\n\n## Próximo passo\n\n[Simular economia](https://coesaenergia.com.br/).';
    runQualityGateLoop.mockResolvedValueOnce({ content: { article: ARTICLE_STUB, content }, judged: { skipped: true } });
    await expect(qualityGateAndPublishStep('kw', ARTICLE_STUB, content, null, [], null, null))
      .resolves.toEqual({ slug: 'slug-ok', warnings: [] });
    expect(insertArticle).toHaveBeenCalledWith(expect.objectContaining({ content }));
  });

  it('soma todas as travas em no máximo uma regeneração extra', async () => {
    const { assembleArticleMarkdown: assemble } =
      await vi.importActual<typeof import('@/lib/blog/deepseek')>('@/lib/blog/deepseek');
    assembleArticleMarkdown.mockImplementation(assemble);
    const bodies = ['Nota interna: revisar.', 'A ligação bifásica cobra 30 ou 50 kWh.'];
    const content = assemble(ARTICLE_STUB.structure, bodies);
    regenerateSectionsWithFeedback.mockReset();
    regenerateSectionsWithFeedback.mockResolvedValueOnce(bodies);
    try {
      await expect(qualityGateAndPublishStep('kw', { ...ARTICLE_STUB, bodies, content }, content, null, [], null, null))
        .resolves.toEqual({ error: 'internal_note:nota interna' });
    } finally {
      assembleArticleMarkdown.mockImplementation(() => 'conteúdo regenerado');
    }
    expect(regenerateSectionsWithFeedback).toHaveBeenCalledTimes(1);
    expect(regenerateSectionsWithFeedback.mock.calls[0]![3]).toHaveLength(2);
  });

  afterAll(() => regenerateSectionsWithFeedback.mockReset());

  const claim = 'sem multa';
  it.each([
    ['H2', { sections: [{ ...ARTICLE_STUB.structure.sections[0]!, h2: claim }] }, '## Condições do plano'],
    ['bullet', { summary_bullets: [claim] }, '- As condições do plano são apresentadas na proposta, antes da assinatura.'],
    ['pergunta do FAQ', { faq: [{ question: claim, answer: 'Consulte o contrato.' }] }, '### Onde vejo as condições do plano?'],
    ['resposta do FAQ', { faq: [{ question: 'Quais são as condições?', answer: claim }] }, '### Quais são as condições?\n\nAs condições do plano são apresentadas na proposta, antes da assinatura.'],
  ] satisfies Array<[string, Partial<typeof ARTICLE_STUB.structure>, string]>)('troca a promessa em %s pela frase permitida e publica', async (_field, fields, esperado) => {
    const { assembleArticleMarkdown: assemble } =
      await vi.importActual<typeof import('@/lib/blog/deepseek')>('@/lib/blog/deepseek');
    assembleArticleMarkdown.mockImplementation(assemble);
    const structure = { ...ARTICLE_STUB.structure, ...fields };
    const bodies = ['Corpo válido da primeira seção.', 'Corpo válido da segunda seção.'];
    const content = assemble(structure, bodies);
    const article = { ...ARTICLE_STUB, structure, bodies, content };

    try {
      await expect(qualityGateAndPublishStep('kw', article, content, null, [], null, null))
        .resolves.toEqual({ slug: 'slug-ok', warnings: [] });
    } finally {
      assembleArticleMarkdown.mockImplementation(() => 'conteúdo regenerado');
    }
    expect(regenerateSectionsWithFeedback).not.toHaveBeenCalled();
    const gravado = (insertArticle.mock.calls[0]![0] as { content: string }).content;
    expect(gravado).toContain(esperado);
    expect(gravado).not.toMatch(/sem multa/i);
  });
});

describe('steps duráveis — estrutura e seções isoladas', () => {
  beforeEach(() => vi.clearAllMocks());

  it('persiste a estrutura antes de iniciar qualquer seção', async () => {
    generateArticleStructure.mockResolvedValue(ARTICLE_STUB.structure);
    saveOutlineStructure.mockResolvedValue(undefined);

    await expect(generateStructureStep('kw', [], null)).resolves.toEqual(ARTICLE_STUB.structure);

    expect(saveOutlineStructure).toHaveBeenCalledWith('kw', JSON.stringify(ARTICLE_STUB.structure));
    expect(writeSection).not.toHaveBeenCalled();
  });

  it('mantém steps separados e seções paralelas no source do workflow', () => {
    const source = readFileSync(join(process.cwd(), 'src/workflows/generate-article.ts'), 'utf8');

    expect(source).not.toContain('generateStructureAndSectionsStep');
    expect(source).toContain('generateStructureStep.maxRetries = 0');
    expect(source).toContain('writeSectionStep.maxRetries = 1');
    expect(source).toMatch(/Promise\.all\([\s\S]*writeSectionStep/);
  });
});

describe('checkBalanceStep — circuit breaker de saldo (REGRESSÃO 02/09/2026)', () => {
  beforeEach(() => vi.clearAllMocks());

  it('saldo baixo: lança openrouter_balance_low com o valor restante', async () => {
    checkOpenRouterBalance.mockResolvedValue({ ok: false, remaining: 0.42 });
    await expect(checkBalanceStep()).rejects.toThrow('openrouter_balance_low:$0.42');
  });

  it('saldo ok: resolve sem lançar', async () => {
    checkOpenRouterBalance.mockResolvedValue({ ok: true, remaining: 50 });
    await expect(checkBalanceStep()).resolves.toBeUndefined();
  });
});

// REGRESSÃO 02/09/2026 (achado real em produção): o gate exigia o piso EXATO de 4500
// palavras contra um total que é SOMA de 7-9 seções escritas "sem contar palavra"
// (instrução deliberada — contar produz prosa artificialmente inchada). Achado real:
// artigo com 4421/4500 (1,8% abaixo) derrubado e descartado inteiro. Tolerância de 10%
// no gate de PUBLICAÇÃO — decisão do dono, preservada na migração.
describe('qualityGateAndPublishStep — tolerância de 10% no piso de palavras', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    runQualityGateLoop.mockImplementation(async (initial: unknown) => ({
      content: initial,
      judged: { skipped: true, score: null, issues: [], categories: null },
      attempts: 0,
    }));
    insertArticle.mockResolvedValue('slug-ok');
    insertRunLog.mockResolvedValue(undefined);
    regenerateSectionsWithFeedback.mockResolvedValue([]);
  });

  it('4421 palavras (achado real, 1,8% abaixo de 4500) publica — dentro da tolerância', async () => {
    countArticleWords.mockReturnValueOnce(4421);
    const result = await qualityGateAndPublishStep('kw', ARTICLE_STUB, 'conteúdo', null, [], null, null);
    expect(result).toEqual({ slug: 'slug-ok', warnings: [] });
    expect(insertArticle).toHaveBeenCalled();
  });

  it('4050 palavras (exatamente 90% de 4500) publica — fronteira inclusiva', async () => {
    countArticleWords.mockReturnValueOnce(4050);
    const result = await qualityGateAndPublishStep('kw', ARTICLE_STUB, 'conteúdo', null, [], null, null);
    expect('slug' in result).toBe(true);
  });

  // DECISÃO DO DONO 14/09/2026: piso de palavras nunca mais bloqueia publicação (ver
  // REGRESSÃO 14/09/2026 abaixo) — mesmo sem melhora na regeneração extra, publica com
  // aviso em vez de reprovar o dia inteiro.
  it('4049 palavras (1 abaixo da fronteira de 90%), sem melhora na regeneração extra, PUBLICA com aviso', async () => {
    countArticleWords.mockReturnValueOnce(4049).mockReturnValueOnce(4049);
    const result = await qualityGateAndPublishStep('kw', ARTICLE_STUB, 'conteúdo', null, [], null, null);
    expect(result).toEqual({ slug: 'slug-ok', warnings: ['article_below_4050_words:4049'] });
    expect(insertArticle).toHaveBeenCalled();
  });
});

// REGRESSÃO 14/09/2026 (achado real em produção: 3826/4050): o gate de qualidade por LLM
// (runQualityGateLoop) nunca avalia tamanho — só pontua conteúdo/SEO/E-E-A-T/técnico/GEO.
// Antes deste fix, um artigo podia passar no gate de qualidade e ainda assim reprovar
// direto no piso de palavras, sem NUNCA tentar corrigir o próprio motivo da reprovação.
describe('qualityGateAndPublishStep — retry de tamanho quando o gate de qualidade passa mas o artigo sai curto (REGRESSÃO 14/09/2026)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    runQualityGateLoop.mockImplementation(async (initial: unknown) => ({
      content: initial,
      judged: { skipped: true, score: null, issues: [], categories: null },
      attempts: 0,
    }));
    insertArticle.mockResolvedValue('slug-ok');
    insertRunLog.mockResolvedValue(undefined);
    regenerateSectionsWithFeedback.mockResolvedValue([]);
  });

  it('artigo curto dispara UMA regeneração extra e publica se ela corrigir', async () => {
    countArticleWords.mockReturnValueOnce(3826).mockReturnValueOnce(4200);
    const result = await qualityGateAndPublishStep('kw', ARTICLE_STUB, 'conteúdo', null, [], null, null);
    expect(regenerateSectionsWithFeedback).toHaveBeenCalledTimes(1);
    expect(result).toEqual({ slug: 'slug-ok', warnings: [] });
  });

  // REGRESSÃO 14/09/2026 (2ª rodada — achado real de produção 3902/4050, DEPOIS do fix
  // acima já estar no ar): regenerateSectionsWithFeedback só regenera seções cujo
  // `issue.section` bate EXATAMENTE com um h2 da estrutura (findIndex por igualdade) — a
  // 1ª versão deste fix mandava `section: 'geral'`, que não casa com NENHUM h2 real; a
  // regeneração virava no-op silencioso (currentBodies inalterado) e o artigo continuava
  // curto. Esta issue trava que as issues sintéticas usam os h2 REAIS da estrutura.
  it('a issue sintética de expansão usa os h2 REAIS da estrutura, não um rótulo genérico', async () => {
    countArticleWords.mockReturnValueOnce(3826).mockReturnValueOnce(4200);
    await qualityGateAndPublishStep('kw', ARTICLE_STUB, 'conteúdo', null, [], null, null);
    const issuesPassadas = regenerateSectionsWithFeedback.mock.calls[0]?.[3];
    expect(issuesPassadas).toHaveLength(2);
    expect(issuesPassadas.map((i: { section: string }) => i.section)).toEqual(['Seção 1', 'Seção 2']);
  });

  // REGRESSÃO 14/09/2026 (3ª rodada — decisão do dono): reprovar o dia inteiro por causa de
  // uma métrica de tamanho, mesmo depois de já ter tentado corrigir, era o oposto da
  // garantia que o dono queria ("a publicação VAI SAIR todo dia"). Uma tentativa a mais é
  // best-effort; nunca é motivo pra bloquear. Publica com aviso mesmo sem melhora.
  it('se a regeneração extra ainda sair curta, PUBLICA com aviso — não bloqueia, não tenta infinitamente', async () => {
    countArticleWords.mockReturnValueOnce(3826).mockReturnValueOnce(3900);
    const result = await qualityGateAndPublishStep('kw', ARTICLE_STUB, 'conteúdo', null, [], null, null);
    expect(regenerateSectionsWithFeedback).toHaveBeenCalledTimes(1);
    expect(result).toEqual({ slug: 'slug-ok', warnings: ['article_below_4050_words:3900'] });
    expect(insertArticle).toHaveBeenCalled();
  });

  it('artigo já dentro do piso NÃO dispara regeneração extra', async () => {
    countArticleWords.mockReturnValueOnce(4200);
    const result = await qualityGateAndPublishStep('kw', ARTICLE_STUB, 'conteúdo', null, [], null, null);
    expect(regenerateSectionsWithFeedback).not.toHaveBeenCalled();
    expect(result).toEqual({ slug: 'slug-ok', warnings: [] });
  });

  // REGRESSÃO 14/09/2026 (garantia pedida pelo dono, verbatim: "eu quero o fix no código
  // garantido que a publicação VAI SAIR"): qualityGateAndPublishStep NUNCA retorna
  // `{ error }` por piso de palavras, nem no pior caso extremo — só publica com aviso.
  // Isso é o que garante que o dia nunca fica sem artigo por essa causa: `'error' in
  // result` é sempre falso aqui, então generateArticleWorkflow nunca cai no branch de
  // recordFailureStep/sendFailureAlertEmail por causa de tamanho.
  it('GARANTIA: mesmo com 100 palavras (bem abaixo do piso), publica — piso de palavras nunca bloqueia', async () => {
    countArticleWords.mockReturnValueOnce(100).mockReturnValueOnce(100);
    const result = await qualityGateAndPublishStep('kw', ARTICLE_STUB, 'conteúdo', null, [], null, null);
    expect('error' in result).toBe(false);
    expect(result).toEqual({ slug: 'slug-ok', warnings: ['article_below_4050_words:100'] });
    expect(insertArticle).toHaveBeenCalled();
  });
});

// REGRESSÃO 02/09/2026: falha só ficava visível no relatório do Sentinel do dia SEGUINTE.
// markAlertedIfFirstFailureToday é atômico: só true na 1ª falha do dia — retries de cron
// subsequentes no mesmo dia não devem reenviar o alerta.
describe('recordFailureStep — alerta em tempo real na 1ª falha do dia', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    insertRunLog.mockResolvedValue(undefined);
  });

  it('1ª falha do dia (RPC devolve true): dispara o alerta com o erro e a keyword certos', async () => {
    markAlertedIfFirstFailureToday.mockResolvedValue(true);
    await recordFailureStep('energia solar teste', 'deepseek_structure_failed');
    expect(sendFailureAlertEmail).toHaveBeenCalledWith(
      expect.objectContaining({ keyword: 'energia solar teste', error: 'deepseek_structure_failed' }),
    );
  });

  it('falha subsequente no mesmo dia (RPC devolve false): NÃO reenvia o alerta', async () => {
    markAlertedIfFirstFailureToday.mockResolvedValue(false);
    await recordFailureStep('energia solar teste', 'outro erro');
    expect(sendFailureAlertEmail).not.toHaveBeenCalled();
  });

  it('sempre grava insertRunLog com status error, mesmo antes de saber se é a 1ª falha', async () => {
    markAlertedIfFirstFailureToday.mockResolvedValue(false);
    await recordFailureStep('energia solar teste', 'algum erro');
    expect(insertRunLog).toHaveBeenCalledWith({ keyword: 'energia solar teste', status: 'error', error: 'algum erro' });
  });

  it('grava o erro na linha da própria tentativa', async () => {
    markAlertedIfFirstFailureToday.mockResolvedValue(false);
    finishBlogAttempt.mockResolvedValue(undefined);
    await recordFailureStep('energia solar teste', 'unqualified_biphasic_50_kwh', 'att-06h');
    expect(finishBlogAttempt).toHaveBeenCalledWith('att-06h', {
      status: 'error', error: 'unqualified_biphasic_50_kwh', keyword: 'energia solar teste',
    });
  });
});

// REGRESSÃO 14/09/2026 (achado da auditoria pedida pelo dono, "garantia irrestrita de
// publicação"): markPublishedStep/revalidateStep/distributeStep rodam DEPOIS de
// qualityGateAndPublishStep já ter inserido o artigo (coesa_articles) e gravado
// insertRunLog(success) — mas as 3 chamadas ficam dentro do MESMO try/catch do workflow.
// Se qualquer uma lançar (ex.: revalidatePath fora do contexto de request do Next.js —
// erro documentado do framework: "Invariant: static generation store missing"), o catch
// externo tratava isso como falha TOTAL do pipeline: recordFailureStep disparava um alerta
// de e-mail dizendo que o artigo NÃO publicou, quando na verdade já estava em produção.
// coesa_blog_insert_run_log (lida ao vivo no Supabase) só faz UPDATE quando status='running'
// — não sobrescreve um 'success' já gravado — mas coesa_blog_mark_alerted não tem essa
// mesma trava (só checa `alerted=false`), então o e-mail falso disparava mesmo assim.
describe('generateArticleWorkflow — passos pós-publicação não derrubam um artigo já publicado (REGRESSÃO 14/09/2026)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    checkOpenRouterBalance.mockResolvedValue({ ok: true, remaining: 50 });
    getNextPlannedEntry.mockResolvedValue({ keyword: 'kw-workflow-test' });
    generateArticleStructure.mockResolvedValue(ARTICLE_STUB.structure);
    writeSection.mockResolvedValue('corpo da seção');
    buildArticleFromSections.mockReturnValue(ARTICLE_STUB);
    runQualityGateLoop.mockImplementation(async (initial: unknown) => ({
      content: initial,
      judged: { skipped: true, score: null, issues: [], categories: null },
      attempts: 0,
    }));
    insertArticle.mockResolvedValue('slug-workflow-test');
    insertRunLog.mockResolvedValue(undefined);
    markAlertedIfFirstFailureToday.mockResolvedValue(false);
    saveOutlineStructure.mockResolvedValue(undefined);
  });

  it('revalidatePath falhando DEPOIS do artigo já inserido NÃO derruba a publicação nem dispara alerta falso', async () => {
    revalidatePath.mockImplementationOnce(() => {
      throw new Error('Invariant: static generation store missing in revalidatePath');
    });

    const result = await generateArticleWorkflow();

    expect(result).toEqual({ slug: 'slug-workflow-test', warnings: [] });
    expect(insertArticle).toHaveBeenCalled();
    expect(insertRunLog).toHaveBeenCalledWith({ keyword: 'kw-workflow-test', status: 'success' });
    expect(insertRunLog).not.toHaveBeenCalledWith(expect.objectContaining({ status: 'error' }));
    expect(sendFailureAlertEmail).not.toHaveBeenCalled();
  });

  it('caso positivo: sem falha nos passos pós-publicação, publica normalmente', async () => {
    finishBlogAttempt.mockResolvedValue(undefined);
    const result = await generateArticleWorkflow('att-10h30');
    expect(finishBlogAttempt).toHaveBeenCalledWith('att-10h30', {
      status: 'success', keyword: 'kw-workflow-test', slug: 'slug-workflow-test',
    });
    expect(result).toEqual({ slug: 'slug-workflow-test', warnings: [] });
    expect(generateArticleStructure).toHaveBeenCalledTimes(1);
    expect(writeSection).toHaveBeenCalledTimes(ARTICLE_STUB.structure.sections.length);
  });

  // REGRESSÃO 14/09/2026 (achado da 2ª passada da auditoria): published.warnings (o aviso de
  // piso de palavras do PR #76) era computado dentro de qualityGateAndPublishStep mas nunca
  // chegava ao retorno final de generateArticleWorkflow — só os warnings do checklist
  // on-page eram propagados. O artigo publicava certo, mas o aviso de tamanho desaparecia
  // silenciosamente pra quem consome o resultado (rota, e-mail, dashboard).
  it('aviso de piso de palavras chega até o retorno final do workflow, não só até qualityGateAndPublishStep', async () => {
    countArticleWords.mockReturnValueOnce(3900).mockReturnValueOnce(3900);
    const result = await generateArticleWorkflow();
    expect(result).toEqual({
      slug: 'slug-workflow-test',
      warnings: ['article_below_4050_words:3900'],
    });
  });
});
