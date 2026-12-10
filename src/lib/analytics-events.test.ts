import { afterEach, expect, it, vi } from "vitest";
import { getBillRange, getPageLocation, trackSimulationStart } from "./analytics-events";

afterEach(() => {
  vi.unstubAllGlobals();
  history.replaceState(null, "", "/");
});

it.each([
  [0, undefined],
  [-1, undefined],
  [Infinity, undefined],
  [300, "ate_300"],
  [300.01, "300_500"],
  [500, "300_500"],
  [500.01, "500_1000"],
  [1000, "500_1000"],
  [1000.01, "1000_1500"],
  [1500, "1000_1500"],
  [1500.01, "1500_2500"],
  [2500, "1500_2500"],
  [2500.01, "acima_2500"],
])("classifica o valor %s na faixa %s", (value, range) => {
  expect(getBillRange(value)).toBe(range);
});

it("remove query e hash da URL da página", () => {
  history.replaceState(null, "", "/simulacao?origem=teste#resultado");
  expect(getPageLocation()).toBe(location.origin + "/simulacao");
});

it("registra o início uma vez por origem, inclusive sem origem", () => {
  expect(() => trackSimulationStart("navbar")).not.toThrow();
  const gtag = vi.fn();
  vi.stubGlobal("gtag", gtag);

  for (const source of ["navbar", "final_cta", "navbar", undefined, "final_cta", undefined]) {
    trackSimulationStart(source);
  }

  const page_location = location.origin + "/";
  expect(gtag.mock.calls).toEqual([
    ["event", "simulation_start", { source: "navbar", page_location }],
    ["event", "simulation_start", { source: "final_cta", page_location }],
    ["event", "simulation_start", { page_location }],
  ]);
});
