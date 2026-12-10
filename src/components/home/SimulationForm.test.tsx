import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SimulationForm, simulationFormSchema } from "./SimulationForm";
import { resetAnalyticsEventStateForTests } from "@/lib/analytics-events";

const intersectionObserver = Object.getOwnPropertyDescriptor(globalThis, "IntersectionObserver");

beforeEach(resetAnalyticsEventStateForTests);

const validSubmission = {
  nome: "Maria Silva",
  telefone: "(31) 99999-9999",
  email: "maria@example.com",
  concessionaria: "CEMIG",
};

describe("SimulationForm", () => {
  it("aceita conta a partir de R$ 300 por mês", () => {
    expect(simulationFormSchema.safeParse({ ...validSubmission, valorConta: "R$ 299,99" }).success).toBe(false);
    expect(simulationFormSchema.safeParse({ ...validSubmission, valorConta: "R$ 300,00" }).success).toBe(true);
    expect(simulationFormSchema.safeParse({ ...validSubmission, valorConta: "R$ 300" }).success).toBe(true);
  });

  it("exige telefone com DDD e 10 ou 11 dígitos", () => {
    expect(simulationFormSchema.safeParse({ ...validSubmission, valorConta: "R$ 300,00", telefone: "(31) 123456" }).success).toBe(false);
    expect(simulationFormSchema.safeParse({ ...validSubmission, valorConta: "R$ 300,00", telefone: "(31) 3333-4444" }).success).toBe(true);
  });

  it.each([["CEMIG", true], ["Energisa MG", true], ["ENERGISA", false], ["Energisa MT", false], ["Coelba", false], ["CPFL Paulista", false]])(
    "valida a concessionária %s",
    (concessionaria, accepted) => {
      expect(simulationFormSchema.safeParse({ ...validSubmission, valorConta: "R$ 300", concessionaria }).success).toBe(accepted);
    },
  );

  it("orienta a seleção da concessionária quando o campo está vazio", () => {
    const result = simulationFormSchema.safeParse({ ...validSubmission, valorConta: "R$ 300,00", concessionaria: undefined });
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.flatten().fieldErrors.concessionaria).toEqual(["Selecione a concessionária"]);
  });
});

afterEach(() => {
  Reflect.deleteProperty(window, "gtag");
  vi.restoreAllMocks();
  if (intersectionObserver) Object.defineProperty(globalThis, "IntersectionObserver", intersectionObserver);
  else Reflect.deleteProperty(globalThis, "IntersectionObserver");
  Reflect.deleteProperty(HTMLElement.prototype, "scrollIntoView");
  history.replaceState(null, "", "/");
});

it.each([
  [200, true, ""],
  [200, false, ""],
  [502, true, ""],
  [200, true, "preenchido"],
])("valida o evento de lead com HTTP %s, sucesso %s e campo de proteção %j", async (status, success, website) => {
  const gtag = vi.fn();
  const response = Promise.withResolvers<Response>();
  const fetchMock = vi.fn(() => response.promise);
  Object.defineProperty(window, "gtag", { configurable: true, value: gtag });
  vi.spyOn(globalThis, "fetch").mockImplementation(fetchMock);
  Object.defineProperty(HTMLElement.prototype, "scrollIntoView", { configurable: true, value: vi.fn() });
  Object.defineProperty(globalThis, "IntersectionObserver", {
    configurable: true,
    value: class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  });
  history.replaceState(null, "", "/?origem=teste#simulacao");

  render(<SimulationForm source="hero_form" />);
  fireEvent.change(screen.getByLabelText("Nome completo"), { target: { value: validSubmission.nome } });
  fireEvent.change(screen.getByLabelText("Telefone (WhatsApp)"), { target: { value: validSubmission.telefone } });
  fireEvent.change(screen.getByLabelText("E-mail"), { target: { value: validSubmission.email } });
  fireEvent.change(screen.getByLabelText("Valor médio da conta"), { target: { value: "567,89" } });
  fireEvent.keyDown(screen.getByRole("combobox"), { key: "Enter" });
  fireEvent.click(await screen.findByRole("option", { name: "CEMIG" }));
  if (website) fireEvent.change(screen.getByLabelText("Website"), { target: { value: website } });
  fireEvent.click(screen.getByRole("button", { name: "Simular Economia" }));

  await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
  const leadCalls = () => gtag.mock.calls.filter(([, name]) => name === "generate_lead");
  expect(leadCalls()).toEqual([]);

  response.resolve(Response.json({ success }, { status }));
  if (status === 200 && success && website) {
    await waitFor(() => expect(screen.getByLabelText("Nome completo")).toHaveValue(""));
    expect(leadCalls()).toEqual([]);
  } else if (status === 200 && success) {
    await waitFor(() => expect(leadCalls()).toEqual([
      ["event", "generate_lead", {
        form_id: "simulation_form",
        source: "hero_form",
        uf: "MG",
        page_location: location.origin + "/",
      }],
    ]));
  } else {
    await waitFor(() => expect(gtag).toHaveBeenCalledWith("event", "lead_submit_error", { source: "hero_form" }));
    expect(leadCalls()).toEqual([]);
  }
});
