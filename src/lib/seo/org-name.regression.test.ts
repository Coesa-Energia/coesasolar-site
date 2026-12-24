import { readdirSync, readFileSync, statSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { AUTOBLOG_PROFILE } from "@/lib/autoblog-profile"
import { buildHomeJsonLd } from "@/lib/seo/home-jsonld"
import { buildArticleSchema } from "@/lib/blog/schema"
import { GET } from "@/app/llms.txt/route"

describe("nome da organização no JSON-LD e no llms.txt", () => {
  it("home: Organization e WebSite viram COESA Energia e Coesa Solar fica em alternateName", () => {
    const g = buildHomeJsonLd()["@graph"] as Array<Record<string, unknown>>
    expect(g[0].name).toBe("COESA Energia")
    expect(g.find(n => n["@type"] === "WebSite")?.name).toBe("COESA Energia")
    expect(g[0].alternateName).toEqual(["Coesa Solar", "COESA Energia Inteligente"])
  })
  it("artigo: author e publisher usam COESA Energia", () => {
    const s = buildArticleSchema({ slug: "x", title: "T", meta_desc: "d", cover_url: null, published_at: "2026-12-01T12:00:00Z" } as never, AUTOBLOG_PROFILE.brand)
    expect(s.author.name).toBe("COESA Energia")
    expect(s.publisher.name).toBe("COESA Energia")
  })
  it("llms.txt abre com COESA Energia", async () => {
    const txt = await (await GET()).text()
    expect(txt.startsWith("# COESA Energia")).toBe(true)
  })
  it("brand.name do gerador não muda", () => {
    expect(AUTOBLOG_PROFILE.brand.name).toBe("Coesa Solar")
  })
  it("nenhuma fonte de JSON-LD do site traz «Coesa Solar» nem o nome antigo da organização", () => {
    const achados: string[] = []
    const varrer = (dir: string) => {
      for (const nome of readdirSync(dir)) {
        const p = join(dir, nome)
        if (statSync(p).isDirectory()) { varrer(p); continue }
        if (!/\.(ts|tsx)$/.test(nome) || /\.test\./.test(nome)) continue
        const txt = readFileSync(p, "utf-8").split("\n").filter(l => !/^\s*title:/.test(l)).join("\n")
        if (!/ld\+json|"@context"|'@context'/.test(txt)) continue
        achados.push(p)
        expect(txt, p).not.toMatch(/Coesa Solar/)
        expect(txt, p).not.toMatch(/name:\s*["']Coesa Energia["']/)
      }
    }
    varrer(join(process.cwd(), "src"))
    expect(achados.length).toBeGreaterThanOrEqual(6)
  })
})
