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
  it("o remetente do alerta troca só o nome de exibição: endereço e domínio ficam", () => {
    const alerta = readFileSync(join(process.cwd(), "src/lib/blog/alert.ts"), "utf-8")
    expect(alerta).toContain("'COESA Energia Blog <alertas@coesaenergia.com.br>'")
  })
  it("brand.name (alternateName da home) e o twitter @CoesaSolar ficam, por decisão do Maestro", () => {
    expect(AUTOBLOG_PROFILE.brand.name).toBe("Coesa Solar")
    expect(readFileSync(join(process.cwd(), "src/app/layout.tsx"), "utf-8")).toContain('site: "@CoesaSolar"')
  })
})
