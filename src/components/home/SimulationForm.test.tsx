import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import { resetAnalyticsEventStateForTests } from "@/lib/analytics-events";
import { SimulationForm, simulationFormSchema } from "./SimulationForm";

vi.mock("sonner", () => ({ toast: { error: vi.fn() } }));

const fetchMock = vi.fn();
const gtag = vi.fn();
const scrollIntoView = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "scrollIntoView");

beforeEach(() => {
  resetAnalyticsEventStateForTests();
  fetchMock.mockReset();
  gtag.mockClear();
  vi.mocked(toast.error).mockClear();
  vi.stubGlobal("fetch", fetchMock);
  vi.stubGlobal("gtag", gtag);
  vi.stubGlobal("IntersectionObserver", class {
    observe() {}
    unobserve() {}
    disconnect() {}
  });
  Object.defineProperty(HTMLElement.prototype, "scrollIntoView", { configurable: true, value: vi.fn() });
});

afterEach(() => {
  vi.unstubAllGlobals();
  if (scrollIntoView) Object.defineProperty(HTMLElement.prototype, "scrollIntoView", scrollIntoView);
  else Reflect.deleteProperty(HTMLElement.prototype, "scrollIntoView");
  history.replaceState(null, "", "/");
});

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

it.each([
  [200, true, ""],
  [200, false, ""],
  [502, true, ""],
  [200, true, "preenchido"],
])("valida o evento de lead com HTTP %s, sucesso %s e campo de proteção %j", async (status, success, website) => {
  const response = Promise.withResolvers<Response>();
  fetchMock.mockReturnValue(response.promise);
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

it("informa no analytics só os nomes dos campos com erro", async () => {
  render(<SimulationForm source="teste" />);
  fireEvent.change(screen.getByLabelText("Nome completo"), { target: { value: validSubmission.nome } });
  fireEvent.change(screen.getByLabelText("Telefone (WhatsApp)"), { target: { value: "31987" } });
  fireEvent.change(screen.getByLabelText("E-mail"), { target: { value: validSubmission.email } });
  fireEvent.change(screen.getByLabelText("Valor médio da conta"), { target: { value: "123,45" } });
  fireEvent.click(screen.getByRole("button", { name: "Simular Economia" }));

  const errorCalls = () => gtag.mock.calls.filter(([, name]) => name === "lead_validation_error");
  await waitFor(() => expect(errorCalls()).toEqual([
    ["event", "lead_validation_error", { source: "teste", invalid_fields: "concessionaria,telefone,valorConta" }],
  ]));
  expect(fetchMock).not.toHaveBeenCalled();
});

describe("envio da simulação", () => {
  const mensagemToast = "Não conseguimos enviar sua simulação agora. Fale com a gente no WhatsApp.";
  const mensagem = "Não conseguimos enviar sua simulação agora. Fale com a gente no WhatsApp que a equipe continua o atendimento.";

  function preencher(compact = false) {
    render(<SimulationForm compact={compact} source="teste" />);
    fireEvent.change(screen.getByLabelText("Nome completo"), { target: { value: validSubmission.nome } });
    fireEvent.change(screen.getByLabelText("Telefone (WhatsApp)"), { target: { value: validSubmission.telefone } });
    fireEvent.change(screen.getByLabelText("E-mail"), { target: { value: validSubmission.email } });
    fireEvent.change(screen.getByLabelText("Valor médio da conta"), { target: { value: "350" } });
    fireEvent.keyDown(screen.getByRole("combobox"), { key: "Enter" });
    fireEvent.click(screen.getByRole("option", { name: validSubmission.concessionaria }));
    return screen.getByRole("button", { name: "Simular Economia" });
  }

  it.each([false, true])("mostra o WhatsApp dentro do formulário após 502 (compacto: %s)", async (compact) => {
    fetchMock.mockResolvedValueOnce(Response.json({ success: false, whatsapp: true }, { status: 502 }));
    const enviar = preencher(compact);
    fireEvent.click(enviar);

    const alerta = await screen.findByRole("alert");
    const link = screen.getByRole("link", { name: "Falar no WhatsApp (abre em nova aba)" });
    expect(alerta).toHaveTextContent(mensagem);
    expect(toast.error).toHaveBeenCalledWith(mensagemToast);
    expect(screen.getByText("(abre em nova aba)")).toHaveClass("sr-only");
    expect(enviar.closest("form")).toContainElement(alerta);
    expect(enviar.closest("form")).toContainElement(link);
    const url = new URL((link as HTMLAnchorElement).href);
    expect(url.origin + url.pathname).toBe("https://wa.me/5531936185192");
    expect(url.searchParams.get("text")).toBe("Olá! Tentei fazer a simulação no site da COESA e deu erro. Pode me ajudar?");
    for (const valor of [validSubmission.nome, validSubmission.telefone, validSubmission.email]) {
      expect(decodeURIComponent(url.href)).not.toContain(valor);
    }
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
    fireEvent.click(link);
    expect(gtag).toHaveBeenCalledWith("event", "lead_error_whatsapp_click", { source: "teste" });
    expect(gtag).toHaveBeenCalledWith("event", "lead_submit_error", { source: "teste" });

    fetchMock.mockReturnValueOnce(new Promise(() => {}));
    fireEvent.click(enviar);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
  });

  it("mostra o alerta após falha de rede", async () => {
    fetchMock.mockRejectedValueOnce(new Error("Rede indisponível"));
    fireEvent.click(preencher());
    expect(await screen.findByRole("alert")).toHaveTextContent(mensagem);
    expect(toast.error).toHaveBeenCalledWith(mensagemToast);
  });

  it("mostra a confirmação de sucesso sem alerta de erro", async () => {
    fetchMock.mockResolvedValueOnce(Response.json({ success: true, leadId: 1 }));
    fireEvent.click(preencher());
    await waitFor(() => expect(gtag).toHaveBeenCalledWith("event", "generate_lead", {
      form_id: "simulation_form",
      source: "teste",
      uf: "MG",
      page_location: location.origin + "/",
    }));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
