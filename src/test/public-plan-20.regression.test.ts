import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  normalizePublicDiscountClaim,
  normalizePublicDiscountDisplay,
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
    expect(normalizePublicDiscountClaim("Economize até 30 %")).toBe("Economize 20%");
    expect(normalizePublicDiscountClaim("Economia de 15% a 30%")).toBe("Economia 20%");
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

  it("display keeps the 'até' when the stored text says até 30% (título, meta e corpo)", () => {
    const d = normalizePublicDiscountDisplay;
    expect(d("Economize até 30 %")).toBe("Economize até 20%");
    expect(d("Economize até 30% na conta de luz")).toBe("Economize até 20% na conta de luz");
    expect(d("Até 30% de desconto na assinatura")).toBe("Até 20% de desconto na assinatura");
    expect(d("desconto de até 25% sobre a energia compensada")).toBe("desconto de até 20% sobre a energia compensada");
    expect(d("Desconto de 30% na energia")).toBe("Desconto de até 20% na energia");
    expect(d("de 15% a 30% de desconto")).toBe("de até 20% de desconto");
    expect(d("A conta subiu 130% no ano")).toBe("A conta subiu 130% no ano");
  });

  it("display is idempotent and never leaves 20% without 'até' from an old até 30%", () => {
    const once = normalizePublicDiscountDisplay("Economize até 30% e tenha desconto de até 20% sobre a energia compensada");
    expect(once).toBe("Economize até 20% e tenha desconto de até 20% sobre a energia compensada");
    expect(normalizePublicDiscountDisplay(once)).toBe(once);
    expect(once).not.toMatch(/(?<!até )20%/);
  });

  it("display leaves non-discount percentages alone (Fio B, ICMS, perdas, faixas)", () => {
    const d = normalizePublicDiscountDisplay;
    for (const text of [
      "| 2023 | 15% | 2024 | 30% |",
      "A alíquota de ICMS é de 25% em Minas Gerais.",
      "As perdas técnicas chegam a 15% da energia gerada.",
      "O rendimento ficou entre 10% a 15% ao ano.",
      "Pela Lei 14.300, o Fio B paga 30% a partir de 2025.",
      "A inflação de energia foi de até 30% no período.",
    ]) expect(d(text)).toBe(text);
    expect(d("Com a assinatura, o desconto de até 30% vale sobre a energia compensada. O ICMS é 25%.")).toBe(
      "Com a assinatura, o desconto de até 20% vale sobre a energia compensada. O ICMS é 25%.");
  });

  it("display handles 'entre X% e Y%' and does not end the sentence at a number's dot", () => {
    const d = normalizePublicDiscountDisplay;
    expect(d("Os descontos entre 15% e 20% variam")).toBe("Os descontos até 20% variam");
    expect(d("O desconto de 15% a 30% vale")).toBe("O desconto de até 20% vale");
    expect(d("Pela Lei 14.300 o desconto de 30% muda")).toBe("Pela Lei 14.300 o desconto de 30% muda");
    expect(d("Com R$ 1.000 de conta, o Fio B paga 30% do desconto")).toBe("Com R$ 1.000 de conta, o Fio B paga 30% do desconto");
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
    expect(sources).toContain("normalizePublicDiscountDisplay(article.content)");
    expect(sources).not.toContain("slug: normalizePublicDiscountDisplay");
  });
});
