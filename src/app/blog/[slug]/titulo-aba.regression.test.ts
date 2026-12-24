import { describe, expect, it, vi } from "vitest"

vi.mock("@/lib/blog/supabase-blog", () => ({
  getArticleBySlug: async () => ({ slug: "x", title: "Título", page_title: null, meta_desc: "d", cover_url: null }),
  getAllArticles: async () => [],
}))

import { generateMetadata } from "./page"
import { metadata as blogMetadata } from "../page"

describe("título da aba do blog", () => {
  it("lista do blog termina em COESA Energia", () => {
    expect(blogMetadata.title).toBe("Blog | COESA Energia")
  })
  it("artigo termina em COESA Energia e mantém canonical", async () => {
    const m = await generateMetadata({ params: Promise.resolve({ slug: "x" }) })
    expect(m.title).toBe("Título | COESA Energia")
    expect(m.alternates?.canonical).toBe("https://coesaenergia.com.br/blog/x")
  })
})
