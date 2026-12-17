// @vitest-environment node
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { unstable_getResponseFromNextConfig as respond } from 'next/experimental/testing/server'
import { describe, expect, it } from 'vitest'
import { buildLpRedirects, LP_PATHS } from './lp-redirects'

const config = readFileSync(join(__dirname, '../../../next.config.js'), 'utf-8')
const general = {
  source: '/:path((?!api/|\\.well-known/).*)',
  has: [{ type: 'host' as const, value: '(www\\.)?coesasolar\\.com\\.br|www\\.coesaenergia\\.com\\.br' }],
  destination: 'https://coesaenergia.com.br/:path',
  permanent: true,
}
const nextConfig = { redirects: async () => [...buildLpRedirects(), general] }
const QUERY = '?utm_source=google&utm_campaign=b2b&gclid=abc123'

describe('REGRESSÃO: /empresas, /comercios e /industrias davam 404', () => {
  it('next.config.js usa as regras antes da regra geral de domínio', () => {
    const position = config.indexOf('...buildLpRedirects(),')
    expect(position).toBeGreaterThan(-1)
    expect(position).toBeLessThan(config.indexOf("source: '/:path((?!api/"))
  })

  for (const host of ['coesaenergia.com.br', 'www.coesaenergia.com.br', 'coesasolar.com.br', 'www.coesasolar.com.br']) {
    for (const path of LP_PATHS) {
      for (const slash of ['', '/']) {
        it(`${host}/${path}${slash} chega na LP com os parâmetros`, async () => {
          let url = `https://${host}/${path}${slash}${QUERY}`
          if (slash) {
            const trimmed = await respond({ url, nextConfig })
            expect(trimmed.status).toBe(308)
            url = new URL(trimmed.headers.get('location') ?? '', url).toString()
            expect(url).toBe(`https://${host}/${path}${QUERY}`)
          }
          const response = await respond({ url, nextConfig })
          expect(response.status).toBe(307)
          const target = new URL(response.headers.get('location') ?? '')
          expect(target.origin + target.pathname).toBe(`https://lp.coesasolar.com.br/${path}/`)
          expect(target.search).toBe(QUERY)
        })
      }
    }
  }

  it('não pega caminhos parecidos', async () => {
    for (const path of ['/blog/energia-solar-assinatura-pequenas-empresas', '/empresas/outra', '/empresas-x']) {
      const response = await respond({ url: `https://coesaenergia.com.br${path}`, nextConfig })
      expect(response.headers.get('location')).toBeNull()
    }
  })
})
