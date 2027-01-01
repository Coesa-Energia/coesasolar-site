// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { coverTitle } from './cover-title';

const withEnv = () => {
  vi.stubEnv('BLOG_SUPABASE_URL', 'https://exemplo.invalid');
  vi.stubEnv('BLOG_SUPABASE_ANON_KEY', 'chave-ficticia');
};

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('título da capa de reserva', () => {
  it('usa o título publicado, com acento', async () => {
    withEnv();
    vi.stubGlobal('fetch', vi.fn(async () => Response.json([{ title: 'Economia e geração solar' }])));
    expect(await coverTitle('economia-e-geracao-solar')).toEqual({ title: 'Economia e geração solar', fromArticle: true });
  });

  it('cai no slug sem artigo, com erro ou sem configuração', async () => {
    const reserva = { title: 'Geracao Solar', fromArticle: false };
    expect(await coverTitle('geracao-solar')).toEqual(reserva);
    withEnv();
    vi.stubGlobal('fetch', vi.fn(async () => Response.json([])));
    expect(await coverTitle('geracao-solar')).toEqual(reserva);
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('rede'); }));
    expect(await coverTitle('geracao-solar')).toEqual(reserva);
  });

  it('não consulta com slug fora do padrão e corta título longo na palavra', async () => {
    withEnv();
    const fetcher = vi.fn(async () => Response.json([{ title: 'energia '.repeat(20) }]));
    vi.stubGlobal('fetch', fetcher);
    await coverTitle('a&select=*');
    expect(fetcher).not.toHaveBeenCalled();
    const { title } = await coverTitle('energia');
    expect(title.length).toBeLessThanOrEqual(90);
    expect(title.endsWith('energia…')).toBe(true);
  });
});
