import { describe, it, expect, vi, beforeEach } from 'vitest';

type Row = Record<string, unknown>;

const db = {
  attempts: [] as Row[],
  runLog: new Map<string, Row>(),
  articles: [] as Row[],
  failInsert: false,
  today: '2026-12-14',
};

let idSeq = 0;

function fakeClient() {
  return {
    from(table: string) {
      return {
        insert(values: Row) {
          return {
            select() {
              return {
                async single() {
                  if (db.failInsert) return { data: null, error: { message: 'relation does not exist' } };
                  if (table !== 'coesa_blog_run_attempts') return { data: null, error: { message: `tabela inesperada ${table}` } };
                  idSeq += 1;
                  const row = { id: `att-${idSeq}`, run_date: db.today, started_at: new Date().toISOString(), finished_at: null, ...values };
                  db.attempts.push(row);
                  return { data: { id: row.id }, error: null };
                },
              };
            },
          };
        },
        update(values: Row) {
          return {
            async eq(column: string, value: unknown) {
              const row = db.attempts.find(r => r[column] === value);
              if (row) Object.assign(row, values);
              return { error: null };
            },
          };
        },
      };
    },
    async rpc(name: string, params: Row) {
      if (name === 'coesa_blog_claim_run') {
        const current = db.runLog.get(db.today);
        if (!current) {
          db.runLog.set(db.today, { status: 'running', error: null });
          return { data: true, error: null };
        }
        if (current.status === 'error') {
          db.runLog.set(db.today, { status: 'running', error: null });
          return { data: true, error: null };
        }
        return { data: false, error: null };
      }
      if (name === 'coesa_blog_insert_run_log') {
        const current = db.runLog.get(db.today);
        if (current?.status === 'running') {
          db.runLog.set(db.today, { status: params.p_status, error: params.p_error, keyword: params.p_keyword });
        }
        return { data: null, error: null };
      }
      if (name === 'coesa_blog_insert_article') {
        db.articles.push({ slug: params.p_slug, keyword: params.p_keyword });
        return { data: params.p_slug, error: null };
      }
      return { data: null, error: { message: `rpc inesperada ${name}` } };
    },
  };
}

vi.mock('@supabase/supabase-js', () => ({ createClient: vi.fn(() => fakeClient()) }));

const blog = await import('./supabase-blog');

const at = (iso: string) => new Date(iso);

async function trigger(when: Date, outcome: { fail?: string; publish?: string }) {
  const attemptId = await blog.startBlogAttempt(when);
  const claim = await blog.claimBlogRunToday();
  if (claim === 'already_run') {
    await blog.finishBlogAttempt(attemptId, { status: 'already_run' });
    return claim;
  }
  if (outcome.fail) {
    await blog.insertRunLog({ keyword: 'kw-teste', status: 'error', error: outcome.fail });
    await blog.finishBlogAttempt(attemptId, { status: 'error', error: outcome.fail, keyword: 'kw-teste' });
    return claim;
  }
  const slug = await blog.insertArticle({
    slug: outcome.publish ?? 'slug-teste', title: 'T', page_title: null, meta_desc: 'M', content: 'conteúdo',
    cover_url: null, cover_alt: null, keyword: 'kw-teste', category: null,
  });
  await blog.insertRunLog({ keyword: 'kw-teste', status: 'success' });
  await blog.finishBlogAttempt(attemptId, { status: 'success', keyword: 'kw-teste', slug });
  return claim;
}

describe('registro por tentativa do autoblog', () => {
  beforeEach(() => {
    db.attempts = [];
    db.runLog = new Map();
    db.articles = [];
    db.failInsert = false;
    idSeq = 0;
    process.env.BLOG_SUPABASE_URL = 'https://exemplo.supabase.co';
    process.env.BLOG_SUPABASE_SERVICE_ROLE_KEY = 'chave-de-teste';
    process.env.CRON_SECRET = 'segredo-de-teste';
  });

  it('3 disparos no mesmo dia geram 3 linhas e 1 artigo, e a falha das 06h continua provada', async () => {
    await trigger(at('2026-12-14T09:00:10Z'), { fail: 'unqualified_biphasic_50_kwh' });
    await trigger(at('2026-12-14T13:30:05Z'), { publish: 'artigo-do-dia' });
    await trigger(at('2026-12-14T18:50:07Z'), {});

    expect(db.articles).toHaveLength(1);
    expect(db.attempts).toHaveLength(3);
    expect(new Set(db.attempts.map(r => r.id)).size).toBe(3);
    expect(db.attempts.map(r => r.run_date)).toEqual([db.today, db.today, db.today]);
    expect(db.attempts.map(r => [r.slot, r.status])).toEqual([
      ['06h00', 'error'],
      ['10h30', 'success'],
      ['15h50', 'already_run'],
    ]);
    expect(db.attempts[0]).toMatchObject({ error: 'unqualified_biphasic_50_kwh', keyword: 'kw-teste', slug: null });
    expect(db.attempts[1]).toMatchObject({ slug: 'artigo-do-dia', error: null });
    expect(db.attempts.every(r => typeof r.finished_at === 'string')).toBe(true);
    expect(db.runLog.size).toBe(1);
    expect(db.runLog.get(db.today)).toMatchObject({ status: 'success', error: null });
  });

  it('falha ao gravar a tentativa não lança e não impede o claim', async () => {
    db.failInsert = true;
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const attemptId = await blog.startBlogAttempt(at('2026-12-14T09:00:00Z'));
    expect(attemptId).toBeNull();
    await expect(blog.finishBlogAttempt(attemptId, { status: 'error', error: 'x' })).resolves.toBeUndefined();
    await expect(blog.claimBlogRunToday()).resolves.toBe('claimed');
    errorSpy.mockRestore();
  });

  it('identifica o horário do cron em BRT e marca disparo fora de horário como avulso', () => {
    expect(blog.attemptSlot(at('2026-12-14T09:00:00Z'))).toBe('06h00');
    expect(blog.attemptSlot(at('2026-12-14T13:44:00Z'))).toBe('10h30');
    expect(blog.attemptSlot(at('2026-12-14T19:05:00Z'))).toBe('15h50');
    expect(blog.attemptSlot(at('2026-12-14T15:07:00Z'))).toBe('avulso-12h07');
  });

  it('erro gravado sai sem segredo, sem e-mail e com no máximo 1000 caracteres', () => {
    const sujo = 'falhou Bearer abc.def.ghi para fulano@exemplo.com com sk-or-v1-0123456789abcdef e '.concat('x'.repeat(2000));
    const limpo = blog.sanitizeAttemptError(sujo) ?? '';
    expect(limpo).not.toContain('abc.def.ghi');
    expect(limpo).not.toContain('fulano@exemplo.com');
    expect(limpo).not.toContain('0123456789abcdef');
    expect(limpo.length).toBeLessThanOrEqual(1000);
    expect(blog.sanitizeAttemptError(undefined)).toBeNull();
  });
});
