import { trackSimulationStart } from "./analytics-events";

type LeadEvent = "lead_submit_error" | "lead_validation_error" | "lead_cta_click" | "lead_form_open" | "lead_form_start" | "lead_error_whatsapp_click";

export type LeadPrefill = { telefone?: string; valorConta?: string };

export function trackLeadEvent(name: LeadEvent, source: string, invalidFields?: string[]) {
  if (typeof window === "undefined") return;
  (window as Window & { gtag?: (...args: unknown[]) => void }).gtag?.("event", name, {
    source,
    ...(invalidFields && { invalid_fields: invalidFields.join(",") }),
  });
}

export function openLeadForm(source: string, prefill: LeadPrefill = {}) {
  trackLeadEvent("lead_cta_click", source);
  trackSimulationStart(source);
  window.dispatchEvent(new CustomEvent("coesa:open-lead-form", { detail: { source, prefill } }));
}

export function parseLeadBill(value: string) {
  const clean = value.replace(/[^\d,.]/g, "");
  const normalized = clean.includes(",")
    ? clean.replace(/\./g, "").replace(",", ".")
    : /^\d{1,3}(\.\d{3})+$/.test(clean) ? clean.replace(/\./g, "") : clean;
  return normalized ? Number(normalized) : NaN;
}

export function formatLeadBill(value: string) {
  const amount = parseLeadBill(value);
  return Number.isFinite(amount) && amount > 0
    ? amount.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })
    : "";
}

export function formatLeadBillInput(value: string) {
  const clean = value.replace(/[^\d,.]/g, "");
  if (!clean) return "";
  const localized = !clean.includes(",") && /^\d+\.\d{1,2}$/.test(clean)
    ? clean.replace(".", ",") : clean;
  const [reais, cents = ""] = localized.split(",");
  const integer = Number(reais.replace(/\D/g, "")).toLocaleString("pt-BR");
  return `R$ ${integer}${localized.includes(",") ? `,${cents.replace(/\D/g, "").slice(0, 2)}` : ""}`;
}
