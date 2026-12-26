// Blog do coesaenergia.com.br: tabelas prefixadas coesa_* no schema public
// de um Supabase DEDICADO ao coesasolar (projeto sapsikmekwfwcnpyvzed,
// regiao sa-east-1 — Sao Paulo, menor latencia do Brasil). Ate 24/08/2026
// dividia banco com o CF Gauss (fvyknyvetpbxtdagrxqr) — desacoplado por
// decisao do dono (coesasolar nao tem nada a ver com cfgauss). Um projeto
// intermediario (pwxqcfmrmxmwxgqkvdui, us-east-2) existiu por ~1h antes
// de ser recriado na regiao certa. Schema, RPCs e os 6 artigos publicados
// foram migrados 1:1 e verificados por hash MD5; prefixo coesa_ mantido de
// proposito so pra nao precisar tocar em codigo.
//
// Escritas do pipeline (artigo diário + run log) usam RPCs server-only
// (coesa_blog_claim_run / coesa_blog_insert_article / coesa_blog_insert_run_log)
// executadas com service_role e revogadas de anon/authenticated. As funções são
// SECURITY INVOKER: não existe segredo/hash embutido nem bypass de RLS público.
// Novas tabelas (comentários, métricas, links, pauta, guest posts) são
// servidor-only: escrevem com service role via getServiceClient(), sempre
// atrás de rotas autenticadas (CRON_SECRET ou chave de API própria).
import { createClient } from '@supabase/supabase-js';
import { isBlockedSlug } from './blocked-articles';
import { normalizePublicDiscountDisplay } from '@/lib/public-discount';

const TABLES = {
  articles: 'coesa_articles',
  runLog: 'coesa_blog_run_log',
  runAttempts: 'coesa_blog_run_attempts',
} as const;

function getClient() {
  const url = process.env.BLOG_SUPABASE_URL!;
  const key = process.env.BLOG_SUPABASE_ANON_KEY!;
  return createClient(url, key, { auth: { persistSession: false } });
}

/** Cliente com service role — SOMENTE em código server (rotas de API/cron). */
export function getServiceClient() {
  const url = process.env.BLOG_SUPABASE_URL!;
  const key = process.env.BLOG_SUPABASE_SERVICE_ROLE_KEY!;
  return createClient(url, key, { auth: { persistSession: false } });
}

function getCronSecret(): string {
  return process.env.CRON_SECRET ?? '';
}

export interface Article {
  id: string;
  slug: string;
  title: string;
  page_title: string | null;
  meta_desc: string | null;
  content: string;
  cover_url: string | null;
  cover_alt: string | null;
  keyword: string | null;
  category: string | null;
  published_at: string;
  // Guest post (migration 008) — opcionais porque tabelas antigas podem não ter
  guest_author?: string | null;
  guest_bio?: string | null;
  guest_url?: string | null;
}

/** Campos leves para listagem — sem `content`, que pesa centenas de KB no ISR. */
export interface ArticleSummary {
  slug: string;
  title: string;
  meta_desc: string | null;
  cover_url: string | null;
  keyword: string | null;
  category: string | null;
  published_at: string;
}

function normalizeArticleSummary(article: ArticleSummary): ArticleSummary {
  return {
    ...article,
    title: normalizePublicDiscountDisplay(article.title),
    meta_desc: article.meta_desc ? normalizePublicDiscountDisplay(article.meta_desc) : null,
    keyword: article.keyword ? normalizePublicDiscountDisplay(article.keyword) : null,
  };
}

function normalizeArticle(article: Article): Article {
  return {
    ...normalizeArticleSummary(article),
    id: article.id,
    page_title: article.page_title ? normalizePublicDiscountDisplay(article.page_title) : null,
    content: normalizePublicDiscountDisplay(article.content),
    cover_alt: article.cover_alt ? normalizePublicDiscountDisplay(article.cover_alt) : null,
    guest_author: article.guest_author,
    guest_bio: article.guest_bio ? normalizePublicDiscountDisplay(article.guest_bio) : null,
    guest_url: article.guest_url,
  };
}

export interface InsertArticleInput {
  slug: string;
  title: string;
  page_title: string | null;
  meta_desc: string | null;
  content: string;
  cover_url: string | null;
  cover_alt: string | null;
  keyword: string | null;
  category: string | null;
  // Guest post (rota protegida por CRON_SECRET): quando presentes, o insert
  // usa service role direto em vez do RPC (byline de convidado).
  guest_author?: string | null;
  guest_bio?: string | null;
  guest_url?: string | null;
}

/** Resultado do claim do dia: distingue "pode publicar", "já publicou" e "claim falhou". */
export type BlogClaimResult = 'claimed' | 'already_run' | 'error';

/** Pura: interpreta a resposta do RPC de claim SEM confundir erro de infra com "já rodou hoje".
 *  REGRESSÃO 17/08/2026: um erro no coesa_blog_claim_run (RPC ausente/secret/transitório)
 *  virava `false` e a rota respondia 200 "already_run_today" — dia perdido em silêncio
 *  (sem artigo, sem run_log, sem erro). Agora erro vira 'error' e a rota responde 500.
 *
 *  REGRESSÃO 18/08/2026 (dia útil perdido): o MESMO buraco ainda existia para o caso
 *  em que o RPC responde sem erro mas devolve `data` nulo/não-booleano — o código antigo
 *  caía em `data === true ? ... : 'already_run'` e respondia 200 "already_run_today",
 *  pulando o dia em silêncio. Só `false` explícito significa "já rodou"; qualquer outro
 *  retorno inesperado agora vira 'error' (500, visível e re-tentável pelo cron das 13:30). */
export function interpretClaimResult(
  data: unknown,
  error: { message?: string } | null,
): BlogClaimResult {
  if (error) return 'error';
  if (data === true) return 'claimed';
  if (data === false) return 'already_run';
  return 'error';
}

/** Claims today's run before generation, preventing concurrent cron duplicates. */
export async function claimBlogRunToday(): Promise<BlogClaimResult> {
  const supabase = getServiceClient();
  const { data, error } = await supabase.rpc('coesa_blog_claim_run', {
    p_secret: getCronSecret(),
  });
  if (error) console.error('[claimBlogRunToday] RPC error:', error.message);
  return interpretClaimResult(data, error);
}

/** Marca a 1ª falha do dia como "já alertada" — atômico igual claimBlogRunToday, só
 *  devolve true na PRIMEIRA chamada (retries de cron do mesmo dia não reenviam alerta).
 *  Erro de RPC nunca deve bloquear o pipeline: devolve false (fail-closed pro alerta,
 *  fail-open pro pipeline — melhor perder um alerta do que travar a publicação). */
export async function markAlertedIfFirstFailureToday(): Promise<boolean> {
  const supabase = getServiceClient();
  const { data, error } = await supabase.rpc('coesa_blog_mark_alerted', {
    p_secret: getCronSecret(),
  });
  if (error) {
    console.error('[markAlertedIfFirstFailureToday] RPC error:', error.message);
    return false;
  }
  return data === true;
}

export async function readAllBlogRows<Row>(
  readPage: (from: number, to: number) => PromiseLike<{ data: Row[] | null; count: number | null; error: unknown }>,
  errorCode: string,
): Promise<Row[]> {
  const rows: Row[] = [];
  const pageSize = 500;
  for (;;) {
    const offset = rows.length;
    const { data, count, error } = await readPage(offset, offset + pageSize - 1);
    if (error || !data || count === null) throw new Error(errorCode);
    rows.push(...data);
    if (rows.length >= count) return rows;
    if (data.length === 0) throw new Error(errorCode);
  }
}

export async function getPublishedKeywords(signal?: AbortSignal): Promise<string[]> {
  const supabase = getServiceClient();
  const rows = await readAllBlogRows<{ keyword: string | null }>((from, to) => {
    const query = supabase.from(TABLES.articles)
      .select('keyword', { count: 'exact' })
      .eq('status', 'published')
      .order('id', { ascending: true })
      .range(from, to);
    return signal ? query.abortSignal(signal) : query;
  }, 'published_keywords_unavailable');
  return rows.map(row => row.keyword?.trim() ?? '').filter(Boolean);
}

export async function insertArticle(input: InsertArticleInput): Promise<string> {
  if (isBlockedSlug(input.slug)) throw new Error('blocked_slug');
  // Guest post: insert direto com service role (byline de convidado). A rota
  // /api/blog/guest-posts é protegida por CRON_SECRET — nunca rota pública.
  if (input.guest_author) {
    const supabase = getServiceClient();
    const candidates = [input.slug, `${input.slug}-2`, `${input.slug}-3`];
    for (const slug of candidates) {
      const { error } = await supabase
        .from(TABLES.articles)
        .insert({
          slug,
          title: input.title,
          page_title: input.page_title,
          meta_desc: input.meta_desc,
          content: input.content,
          cover_url: input.cover_url,
          cover_alt: input.cover_alt,
          keyword: input.keyword,
          category: input.category,
          guest_author: input.guest_author,
          guest_bio: input.guest_bio ?? null,
          guest_url: input.guest_url ?? null,
        });
      if (!error) return slug;
      if (error.code !== '23505') throw new Error(`Supabase insert error: ${error.message}`);
    }
    throw new Error('slug_collision');
  }

  const supabase = getServiceClient();
  const params = {
    p_secret: getCronSecret(),
    p_slug: input.slug,
    p_title: input.title,
    p_page_title: input.page_title,
    p_meta_desc: input.meta_desc,
    p_content: input.content,
    p_cover_url: input.cover_url,
    p_cover_alt: input.cover_alt,
    p_keyword: input.keyword,
    p_category: input.category,
  };
  let { data, error } = await supabase.rpc('coesa_blog_insert_article', params);
  if (error) throw new Error(`Supabase insert error: ${error.message}`);
  if (!data) {
    ({ data, error } = await supabase.rpc('coesa_blog_insert_article', {
      ...params,
      p_slug: `${input.slug}-${crypto.randomUUID().slice(0, 8)}`,
    }));
    if (error) throw new Error(`Supabase insert error: ${error.message}`);
  }
  if (!data) throw new Error('slug_collision');
  return data as string;
}

export async function insertRunLog(params: {
  keyword?: string;
  status: 'success' | 'error';
  error?: string;
}): Promise<void> {
  const supabase = getServiceClient();
  const { error } = await supabase.rpc('coesa_blog_insert_run_log', {
    p_secret: getCronSecret(),
    p_keyword: params.keyword ?? null,
    p_status: params.status,
    p_error: params.error ?? null,
  });
  if (error) console.error('[insertRunLog] RPC error:', error.message);
}

export type BlogAttemptStatus = 'already_run' | 'claim_error' | 'dispatch_error' | 'success' | 'error';

const ATTEMPT_SLOTS: Array<[number, string]> = [[6 * 60, '06h00'], [10 * 60 + 30, '10h30'], [15 * 60 + 50, '15h50']];
const ATTEMPT_SLOT_TOLERANCE_MIN = 20;
const ATTEMPT_ERROR_MAX = 1000;

export function attemptSlot(at: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(at);
  const hour = Number(parts.find(p => p.type === 'hour')?.value ?? '0');
  const minute = Number(parts.find(p => p.type === 'minute')?.value ?? '0');
  const total = hour * 60 + minute;
  const match = ATTEMPT_SLOTS.find(([slotMin]) => Math.abs(total - slotMin) <= ATTEMPT_SLOT_TOLERANCE_MIN);
  if (match) return match[1];
  return `avulso-${String(hour).padStart(2, '0')}h${String(minute).padStart(2, '0')}`;
}

export function sanitizeAttemptError(error: string | undefined | null): string | null {
  if (!error) return null;
  const redacted = error
    .replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer [oculto]')
    .replace(/\b(sk|rk|pk|or|sb)[-_][A-Za-z0-9_-]{12,}/g, '[oculto]')
    .replace(/eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]+/g, '[jwt oculto]')
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[email oculto]');
  return redacted.length > ATTEMPT_ERROR_MAX ? `${redacted.slice(0, ATTEMPT_ERROR_MAX - 3)}...` : redacted;
}

export async function startBlogAttempt(at: Date = new Date()): Promise<string | null> {
  try {
    const supabase = getServiceClient();
    const { data, error } = await supabase
      .from(TABLES.runAttempts)
      .insert({ slot: attemptSlot(at), status: 'running' })
      .select('id')
      .single();
    if (error) {
      console.error('[startBlogAttempt] insert error:', error.message);
      return null;
    }
    return (data as { id?: string } | null)?.id ?? null;
  } catch (err) {
    console.error('[startBlogAttempt] falhou:', err instanceof Error ? err.message : String(err));
    return null;
  }
}

export async function finishBlogAttempt(
  id: string | null | undefined,
  result: { status: BlogAttemptStatus; error?: string | null; keyword?: string | null; slug?: string | null; workflowRunId?: string | null },
): Promise<void> {
  if (!id) return;
  try {
    const supabase = getServiceClient();
    const { error } = await supabase
      .from(TABLES.runAttempts)
      .update({
        status: result.status,
        finished_at: new Date().toISOString(),
        error: sanitizeAttemptError(result.error),
        keyword: result.keyword ? result.keyword.slice(0, 300) : null,
        slug: result.slug ? result.slug.slice(0, 300) : null,
        ...(result.workflowRunId ? { workflow_run_id: result.workflowRunId.slice(0, 200) } : {}),
      })
      .eq('id', id);
    if (error) console.error('[finishBlogAttempt] update error:', error.message);
  } catch (err) {
    console.error('[finishBlogAttempt] falhou:', err instanceof Error ? err.message : String(err));
  }
}

export async function linkBlogAttemptWorkflow(id: string | null | undefined, workflowRunId: string): Promise<void> {
  if (!id) return;
  try {
    const supabase = getServiceClient();
    const { error } = await supabase
      .from(TABLES.runAttempts)
      .update({ workflow_run_id: workflowRunId.slice(0, 200) })
      .eq('id', id);
    if (error) console.error('[linkBlogAttemptWorkflow] update error:', error.message);
  } catch (err) {
    console.error('[linkBlogAttemptWorkflow] falhou:', err instanceof Error ? err.message : String(err));
  }
}

/** Candidatos de interlinkagem: slugs/títulos publicados para alimentar o prompt. */
export async function getLinkCandidates(): Promise<Array<{ slug: string; title: string }>> {
  const supabase = getClient();
  const { data } = await supabase
    .from(TABLES.articles)
    .select('slug, title')
    .eq('status', 'published')
    .order('published_at', { ascending: false })
    .limit(30);
  return ((data ?? []) as ArticleSummary[]).map(normalizeArticleSummary);
}

export async function getAllArticles(): Promise<ArticleSummary[]> {
  const supabase = getClient();
  const { data } = await supabase
    .from(TABLES.articles)
    .select('slug, title, meta_desc, cover_url, keyword, category, published_at')
    .eq('status', 'published')
    .order('published_at', { ascending: false });
  return ((data ?? []) as ArticleSummary[]).map(normalizeArticleSummary);
}

export async function getArticlesByCategory(category: string): Promise<ArticleSummary[]> {
  const supabase = getClient();
  const { data } = await supabase
    .from(TABLES.articles)
    .select('slug, title, meta_desc, cover_url, keyword, category, published_at')
    .eq('status', 'published')
    .eq('category', category)
    .order('published_at', { ascending: false });
  return data ?? [];
}

/** Slug + content de todos os publicados — usado na auditoria de links. */
export async function getAllArticleContents(): Promise<Array<{ slug: string; content: string }>> {
  const supabase = getClient();
  const { data } = await supabase
    .from(TABLES.articles)
    .select('slug, content')
    .eq('status', 'published');
  return data ?? [];
}

/** Checagem barata de existência (sem baixar content) — validação de comentários. */
export async function articleSlugExists(slug: string): Promise<boolean> {
  const supabase = getClient();
  const { data } = await supabase
    .from(TABLES.articles)
    .select('slug')
    .eq('slug', slug)
    .eq('status', 'published')
    .maybeSingle();
  return !!data;
}

export async function getArticleBySlug(slug: string): Promise<Article | null> {
  const supabase = getClient();
  const { data } = await supabase
    .from(TABLES.articles)
    .select('*')
    .eq('slug', slug)
    .eq('status', 'published')
    .single();
  return data ? normalizeArticle(data as Article) : null;
}

/** Upload genérico no bucket blog-covers (capa e imagens do corpo). */
export async function uploadImageToStorage(
  path: string,
  buffer: Buffer,
  contentType: string,
): Promise<string | null> {
  const supabase = getServiceClient();
  const { error } = await supabase.storage
    .from('blog-covers')
    .upload(path, buffer, { contentType, upsert: true });
  if (error) {
    console.error('[uploadImageToStorage] Storage error:', error.message);
    return null;
  }
  const { data } = supabase.storage.from('blog-covers').getPublicUrl(path);
  return data.publicUrl;
}
