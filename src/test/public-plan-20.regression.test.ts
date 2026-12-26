import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  normalizePublicDiscountClaim,
  PUBLIC_DISCOUNT_LABEL,
  PUBLIC_DISCOUNT_PERCENT,
} from "@/lib/public-discount";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

describe("public 20% plan", () => {
  it("keeps the public plan and calculator fixed at 20%", () => {
    const plans = read("src/components/home/PlansSection.tsx");
    const calculator = read("src/components/home/EconomyCalculator.tsx");

    expect(PUBLIC_DISCOUNT_PERCENT).toBe(20);
    expect(PUBLIC_DISCOUNT_LABEL).toBe("20%");
    expect(normalizePublicDiscountClaim("Economize até 30 %")).toBe("Economize até 20%");
    expect(normalizePublicDiscountClaim("Economia de 15% a 30%")).toBe("Economia de até 20%");
    expect(plans).not.toContain("plans.map");
    expect(plans).not.toMatch(/15%|25%|30%/);
    expect(plans).not.toMatch(/>\s*Plano\s*</);
    expect(plans).not.toContain("Seu desconto é");
    expect(plans).toMatch(/Desconto\s*<span[^>]*>transparente:<\/span>/);
    expect(plans).toContain("Sem obras ou instalação de painéis");
    expect(plans).toContain("Sem investimento inicial");
    expect(calculator).toContain("calcular(valorNumerico, PUBLIC_DISCOUNT_PERCENT");
    expect(calculator).not.toContain("setDescontoSelecionado");
    expect(calculator).not.toContain("planOptions");
    expect(calculator).not.toMatch(/15%|25%|30%/);
  });

  it("keeps the 'até' when the stored text says até 30% (título, meta e corpo)", () => {
    expect(normalizePublicDiscountClaim("Economize até 30% na conta de luz")).toBe("Economize até 20% na conta de luz");
    expect(normalizePublicDiscountClaim("Até 30% de desconto na assinatura")).toBe("Até 20% de desconto na assinatura");
    expect(normalizePublicDiscountClaim("desconto de até 25% sobre a energia compensada")).toBe("desconto de até 20% sobre a energia compensada");
    expect(normalizePublicDiscountClaim("Desconto de 30% na energia")).toBe("Desconto de até 20% na energia");
    expect(normalizePublicDiscountClaim("de 15% a 30% de desconto")).toBe("de até 20% de desconto");
  });

  it("does not turn the public discount into a fixed promise and is idempotent", () => {
    const text = "Economize até 30% e tenha desconto de até 20% sobre a energia compensada";
    const once = normalizePublicDiscountClaim(text);
    expect(once).toBe("Economize até 20% e tenha desconto de até 20% sobre a energia compensada");
    expect(normalizePublicDiscountClaim(once)).toBe(once);
    expect(once).not.toMatch(/(?<!até )20%/);
    expect(normalizePublicDiscountClaim("A conta subiu 130% no ano")).toBe("A conta subiu 130% no ano");
  });

  it("preserves the qualified public description", () => {
    const description = "Desconto de até 20% sobre a energia compensada, conforme a proposta";
    expect(normalizePublicDiscountClaim(description)).toBe(description);
    expect(read("src/app/layout.tsx")).toContain(description);
    expect(read("src/lib/autoblog-profile.ts").toLowerCase()).toContain(description.toLowerCase());
  });

  it("removes legacy discounts from public-owned content", () => {
    const sources = [
      "src/app/layout.tsx",
      "src/components/blog/HomeBlogSection.tsx",
      "src/components/home/BenefitsSection.tsx",
      "src/components/home/EconomyCalculator.tsx",
      "src/components/home/HeroSection.tsx",
      "src/components/home/PlansSection.tsx",
      "src/hooks/useConfiguracoes.ts",
      "src/hooks/useFAQs.ts",
      "src/lib/autoblog-profile.ts",
      "src/lib/blog/supabase-blog.ts",
    ].map(read).join("\n");

    expect(sources).not.toMatch(/15%|25%|30%/);
    expect(sources).toContain("normalizePublicDiscountClaim(article.content)");
    expect(sources).not.toContain("slug: normalizePublicDiscountClaim");
  });
});
