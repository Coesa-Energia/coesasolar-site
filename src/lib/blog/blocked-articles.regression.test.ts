import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { createClient } from '@supabase/supabase-js'
import { isEligibleBlogKeyword } from './keyword-title'
import { insertArticle } from './supabase-blog'
import * as blocked from './blocked-articles'

vi.mock('@supabase/supabase-js', () => ({ createClient: vi.fn() }))

const SLUG = 'energia-solar-assinatura-fidelidade'

describe('REGRESSÃO: artigo de fidelidade tirado do ar', () => {
  it('next.config.js publica o redirect 301 do slug para a home', () => {
    const config = readFileSync(join(__dirname, '../../../next.config.js'), 'utf-8').replace(/\/\/[^\n]*/g, '')
    expect(config).toMatch(/\.\.\.buildBlockedRedirects\(\)/)
    expect(blocked.buildBlockedRedirects()).toContainEqual({ source: `/blog/${SLUG}`, destination: '/', statusCode: 301 })
  })

  it('a keyword do artigo e variações sobre fidelidade não entram na pauta', () => {
    for (const k of ['energia solar por assinatura tem fidelidade', 'Energia solar por assinatura tem fidelidade?', 'fidelidade energia solar assinatura']) {
      expect(isEligibleBlogKeyword(k, 'teste')).toBe(false)
    }
    expect(isEligibleBlogKeyword('créditos de energia na fatura cemig', 'teste')).toBe(true)
  })

  it('o slug bloqueado e suas variações de colisão não são gravados no banco', async () => {
    const rpc = vi.fn()
    const insert = vi.fn()
    vi.mocked(createClient).mockReturnValue({ rpc, from: vi.fn(() => ({ insert })) } as unknown as ReturnType<typeof createClient>)
    for (const slug of [SLUG, `${SLUG}-2`]) {
      await expect(insertArticle({ slug, title: 't', page_title: 't', meta_desc: 'm', content: 'c', cover_url: null, cover_alt: null, keyword: 'k', category: 'guias' } as unknown as Parameters<typeof insertArticle>[0])).rejects.toThrow('blocked_slug')
    }
    expect(rpc).not.toHaveBeenCalled()
    expect(insert).not.toHaveBeenCalled()
    expect(blocked.isBlockedSlug('energia-solar-assinatura-exige-fidelidade')).toBe(false)
  })
})
