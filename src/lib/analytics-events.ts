export type BillRange =
  | "ate_300"
  | "300_500"
  | "500_1000"
  | "1000_1500"
  | "1500_2500"
  | "acima_2500";

type EventParams = {
  generate_lead: { form_id: "simulation_form"; source: string; uf?: "MG" };
  whatsapp_click: { link_position: string };
  simulation_complete: { valor_conta_faixa: BillRange; uf?: "MG" };
  simulation_start: { source?: string };
};

const MIN_SIMULATION_BILL = 300;

const startedSources = new Set<string | undefined>();
const completedRanges = new Set<BillRange>();

export function resetAnalyticsEventStateForTests() {
  startedSources.clear();
  completedRanges.clear();
}

export function getPageLocation({ origin, pathname } = window.location) {
  return origin + pathname;
}

export function getBillRange(value: number): BillRange | undefined {
  if (!Number.isFinite(value) || value <= 0) return;
  if (value <= 300) return "ate_300";
  if (value <= 500) return "300_500";
  if (value <= 1000) return "500_1000";
  if (value <= 1500) return "1000_1500";
  if (value <= 2500) return "1500_2500";
  return "acima_2500";
}

function getDistributorParams(distributor?: string): { uf?: "MG" } {
  return distributor === "CEMIG" || distributor === "Energisa MG" ? { uf: "MG" } : {};
}

function emitEvent<Name extends keyof EventParams>(name: Name, params: EventParams[Name]) {
  if (typeof window === "undefined") return false;
  const { gtag } = window as Window & { gtag?: (...args: unknown[]) => void };
  if (typeof gtag !== "function") return false;
  gtag("event", name, { ...params, page_location: getPageLocation() });
  return true;
}

export function trackGeneratedLead(source: string, distributor?: string) {
  emitEvent("generate_lead", {
    form_id: "simulation_form",
    source,
    ...getDistributorParams(distributor),
  });
}

export function trackWhatsAppClick(position: string) {
  emitEvent("whatsapp_click", { link_position: position });
}

export function trackSimulationStart(source?: string) {
  if (startedSources.has(source)) return;
  if (emitEvent("simulation_start", source ? { source } : {})) startedSources.add(source);
}

export function scheduleSimulationComplete(value: number, distributor?: string) {
  if (value < MIN_SIMULATION_BILL) return;

  const range = getBillRange(value);
  if (!range || completedRanges.has(range)) return;

  const timer = window.setTimeout(() => {
    if (completedRanges.has(range)) return;
    if (emitEvent("simulation_complete", {
      valor_conta_faixa: range,
      ...getDistributorParams(distributor),
    })) completedRanges.add(range);
  }, 1500);

  return () => window.clearTimeout(timer);
}
