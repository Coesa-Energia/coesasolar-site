import { describe, expect, it } from "vitest"
import { tabTitle } from "./tab-title"

describe("tabTitle", () => {
  it("acrescenta o sufixo uma vez", () => {
    expect(tabTitle("Guia", "COESA Energia")).toBe("Guia | COESA Energia")
  })
  it("não repete a marca que já vem no page_title", () => {
    expect(tabTitle("Energia solar segura | Coesa Solar | Coesa Solar", "COESA Energia")).toBe("Energia solar segura | COESA Energia")
    expect(tabTitle("Guia | COESA Energia", "COESA Energia")).toBe("Guia | COESA Energia")
  })
  it("mantém barra no meio do título", () => {
    expect(tabTitle("Solar | economia", "COESA Energia")).toBe("Solar | economia | COESA Energia")
  })
})
