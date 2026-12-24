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
  it("troca a marca curta que o banco já traz (| Coesa | Coesa Solar)", () => {
    expect(tabTitle("Energia solar para restaurante | Coesa | Coesa Solar", "COESA Energia")).toBe("Energia solar para restaurante | COESA Energia")
    expect(tabTitle("Guia | COESA", "COESA Energia")).toBe("Guia | COESA Energia")
  })
  it("tira também «| COESA Energia Inteligente» do fim", () => {
    expect(tabTitle("Guia | COESA Energia Inteligente", "COESA Energia")).toBe("Guia | COESA Energia")
    expect(tabTitle("Guia | Coesa Solar | COESA Energia Inteligente", "COESA Energia")).toBe("Guia | COESA Energia")
  })
  it("mantém barra no meio do título", () => {
    expect(tabTitle("Solar | economia", "COESA Energia")).toBe("Solar | economia | COESA Energia")
  })
})
