import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { AUTOBLOG_PROFILE } from "@/lib/autoblog-profile"

const ARQUIVOS = [
  "src/app/layout.tsx",
  "src/app/not-found.tsx",
  "src/app/i/[codigo]/page.tsx",
  "src/app/energia-solar-por-assinatura-minas-gerais/page.tsx",
  "src/lib/blog/alert.ts",
  "src/lib/blog/deepseek.ts",
]

describe("marca pública: «Coesa Solar» sai dos textos que o público e o gerador veem", () => {
  for (const arquivo of ARQUIVOS) {
    it(`${arquivo} não tem «Coesa Solar»`, () => {
      expect(readFileSync(join(process.cwd(), arquivo), "utf-8")).not.toMatch(/Coesa Solar/i)
    })
  }
  it("os prompts do gerador usam o nome de exibição, não o brand.name antigo", () => {
    const prompts = readFileSync(join(process.cwd(), "src/lib/blog/deepseek.ts"), "utf-8")
    expect(prompts).not.toContain("${brand.name}")
    expect(prompts).toContain("${brand.orgName}")
  })
  it("o remetente do alerta troca só o nome de exibição (vem de brand.orgName): endereço e domínio ficam", () => {
    const alerta = readFileSync(join(process.cwd(), "src/lib/blog/alert.ts"), "utf-8")
    expect(alerta).toContain("`${AUTOBLOG_PROFILE.brand.orgName} Blog <alertas@coesaenergia.com.br>`")
  })
  it("os títulos de 404, /i e da LP vêm de brand.orgName, não de texto escrito à mão", () => {
    for (const arquivo of ["src/app/not-found.tsx", "src/app/i/[codigo]/page.tsx", "src/app/energia-solar-por-assinatura-minas-gerais/page.tsx"]) {
      expect(readFileSync(join(process.cwd(), arquivo), "utf-8"), arquivo).toContain("${AUTOBLOG_PROFILE.brand.orgName}")
    }
  })
  it("brand.name (alternateName da home) fica até o Maestro decidir", () => {
    expect(AUTOBLOG_PROFILE.brand.name).toBe("Coesa Solar")
  })
  it("a COESA não tem perfil no X (decisão do CMO, 24/12): sem twitter:site nem twitter:creator, mas o card segue", () => {
    for (const arquivo of ["src/app/layout.tsx", "src/app/blog/[slug]/page.tsx"]) {
      const txt = readFileSync(join(process.cwd(), arquivo), "utf-8")
      expect(txt, arquivo).not.toMatch(/@CoesaSolar/)
      expect(txt, arquivo).not.toMatch(/\b(site|creator):\s*["']@/)
      expect(txt, arquivo).toMatch(/card:\s*["']summary_large_image["']/)
    }
  })
})
