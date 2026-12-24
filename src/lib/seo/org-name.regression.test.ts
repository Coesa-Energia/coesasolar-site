import { describe, expect, it } from "vitest"
import { AUTOBLOG_PROFILE } from "@/lib/autoblog-profile"
import { buildHomeJsonLd } from "@/lib/seo/home-jsonld"
import { buildArticleSchema } from "@/lib/blog/schema"
import { GET } from "@/app/llms.txt/route"

describe("nome da organização no JSON-LD e no llms.txt", () => {
  it("home: WebSite.name vira COESA Energia; Organization.name e alternateName seguem como estavam", () => {
    const g = buildHomeJsonLd()["@graph"] as Array<Record<string, unknown>>
    expect(g.find(n => n["@type"] === "WebSite")?.name).toBe("COESA Energia")
    expect(g[0].name).toBe("COESA Energia Inteligente")
    expect(g[0].alternateName).toEqual(["Coesa Solar", "Coesa Energia"])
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
})
