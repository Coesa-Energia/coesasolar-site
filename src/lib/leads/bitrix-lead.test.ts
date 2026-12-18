// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { guardarLeadPendente } from "./bitrix-lead";
import { POST } from "@/app/api/lead/route";

const redis = vi.hoisted(() => ({ incr: vi.fn(), expire: vi.fn(), multi: vi.fn(), set: vi.fn(), setPendente: vi.fn(), zadd: vi.fn(), exec: vi.fn() }));
vi.mock("@upstash/redis", () => ({ Redis: { fromEnv: () => redis } }));

const lead = { nome: "Maria Silva", telefone: "(31) 99999-8888", email: "maria@example.com", valorConta: "R$ 1.234,56", concessionaria: "CEMIG" };
const request = (body: unknown = lead) => new Request("http://localhost/api/lead", { method: "POST", body: JSON.stringify(body) });
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status });

beforeEach(() => {
  vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://redis.example.com");
  vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "token");
  redis.multi.mockReset().mockReturnValue({ set: redis.setPendente });
  redis.set.mockReset().mockResolvedValue("OK");
  redis.setPendente.mockReset().mockReturnValue(redis);
  redis.zadd.mockReset().mockReturnValue(redis);
  redis.exec.mockReset().mockResolvedValue(["OK", 1]);
  vi.stubEnv("BITRIX24_WEBHOOK_URL", "https://example.com/rest/1/token/");
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
  redis.incr.mockReset().mockResolvedValue(1);
  redis.expire.mockReset().mockResolvedValue(1);
});
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers(); });

it("guarda apenas um pendente para o mesmo telefone e e-mail normalizados", async () => {
  redis.set.mockResolvedValueOnce("OK").mockResolvedValueOnce(null);
  const chave = "lead-pendente-dedupe:ec9e57b167ac4ce0eccaeba1424703872280a0e0d6b86085dad75383af4368d8";

  expect(await guardarLeadPendente(lead, "crm_falhou")).toBe(true);
  expect(await guardarLeadPendente({ ...lead, telefone: "31999998888", email: "MARIA@EXAMPLE.COM" }, "crm_falhou")).toBe(true);
  expect(redis.set.mock.calls).toEqual([
    [chave, "1", { nx: true, ex: 600 }],
    [chave, "1", { nx: true, ex: 600 }],
  ]);
  expect(redis.exec).toHaveBeenCalledTimes(1);
});

describe("POST /api/lead", () => {
  describe("cópia em sombra para o AIOS", () => {
    const comAios = () => {
      vi.stubEnv("AIOS_ENTRADA_LEAD_URL", "https://aios.example.com/api/integracoes/entrada-lead");
      vi.stubEnv("AIOS_ENTRADA_LEAD_CHAVE", "chave-do-site");
    };

    it("depois de criar no Bitrix, manda ao AIOS o número do lead e os mesmos campos", async () => {
      comAios();
      const fetchMock = vi.fn().mockResolvedValueOnce(json({ result: {} })).mockResolvedValueOnce(json({ result: "123" })).mockResolvedValueOnce(json({ lead_id: 123 }));
      vi.stubGlobal("fetch", fetchMock);
      const response = await POST(request());
      expect(await response.json()).toEqual({ success: true, leadId: "123" });
      await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3));
      const [url, init] = fetchMock.mock.calls[2];
      expect(url).toBe("https://aios.example.com/api/integracoes/entrada-lead");
      expect(init.headers).toEqual({ "Content-Type": "application/json", Authorization: "Bearer chave-do-site" });
      const enviado = JSON.parse(init.body);
      expect(enviado.lead_id).toBe(123);
      expect(enviado.campos).toEqual(JSON.parse(fetchMock.mock.calls[1][1].body).fields);
    });

    it.each([
      ["o AIOS recusa", (f: ReturnType<typeof vi.fn>) => f.mockResolvedValueOnce(json({ error: "Não autorizado" }, 401))],
      ["o AIOS não responde", (f: ReturnType<typeof vi.fn>) => f.mockRejectedValueOnce(new Error("timeout"))],
    ])("quando %s, o visitante recebe o sucesso do mesmo jeito", async (_caso, falha) => {
      comAios();
      const fetchMock = vi.fn().mockResolvedValueOnce(json({ result: {} })).mockResolvedValueOnce(json({ result: 123 }));
      falha(fetchMock);
      vi.stubGlobal("fetch", fetchMock);
      const response = await POST(request());
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ success: true, leadId: 123 });
      await vi.waitFor(() => expect(console.warn).toHaveBeenCalled());
      expect(redis.multi).not.toHaveBeenCalled();
    });

    it("sem a URL ou a chave do AIOS, não manda cópia", async () => {
      vi.stubEnv("AIOS_ENTRADA_LEAD_URL", "https://aios.example.com/api/integracoes/entrada-lead");
      const fetchMock = vi.fn().mockResolvedValueOnce(json({ result: {} })).mockResolvedValueOnce(json({ result: 123 }));
      vi.stubGlobal("fetch", fetchMock);
      expect((await POST(request())).status).toBe(200);
      await new Promise((r) => setTimeout(r, 20));
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    it("se o Bitrix falha, não manda cópia ao AIOS", async () => {
      comAios();
      const fetchMock = vi.fn().mockResolvedValueOnce(json({ result: {} })).mockResolvedValueOnce(json({ error: "x" }, 500));
      vi.stubGlobal("fetch", fetchMock);
      expect((await POST(request())).status).toBe(502);
      await new Promise((r) => setTimeout(r, 20));
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });
  });

  it("envia o mapeamento ao Bitrix e resolve a concessionária", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(json({ result: { UF_CRM_1759750064: { items: [{ ID: "42", VALUE: "Cemig Distribuição" }] } } })).mockResolvedValueOnce(json({ result: 123 }));
    vi.stubGlobal("fetch", fetchMock);
    const response = await POST(request());
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ success: true, leadId: 123 });
    expect(redis.multi).not.toHaveBeenCalled();
    expect(fetchMock.mock.calls[1][0]).toBe("https://example.com/rest/1/token/crm.lead.add");
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({ fields: {
      TITLE: "[Site] Maria Silva", NAME: "Maria", LAST_NAME: "Silva",
      PHONE: [{ VALUE: "5531999998888", VALUE_TYPE: "WORK" }], EMAIL: [{ VALUE: "maria@example.com", VALUE_TYPE: "WORK" }],
      STATUS_ID: "UC_9SLRPP", SOURCE_ID: "WEB", COMMENTS: "Lead gerado pelo site COESA.\n\nValor da conta: R$ 1.234,56\nConcessionária: CEMIG",
      UF_CRM_1755817510: "1234.56|BRL", UF_CRM_1759750064: "42",
    } });
  });
  it.each(["sem correspondência", "consulta indisponível"])("envia sem concessionária quando %s", async (condition) => {
    const fetchMock = vi.fn();
    if (condition === "consulta indisponível") fetchMock.mockRejectedValueOnce(new Error("timeout"));
    else fetchMock.mockResolvedValueOnce(json({ result: { UF_CRM_1759750064: { items: [{ ID: "7", VALUE: "Outra" }] } } }));
    fetchMock.mockResolvedValueOnce(json({ result: "123" }));
    vi.stubGlobal("fetch", fetchMock);
    expect((await POST(request())).status).toBe(200);
    expect(JSON.parse(fetchMock.mock.calls[1][1].body).fields).not.toHaveProperty("UF_CRM_1759750064");
  });
  const utilities = [
    { ID: "1", VALUE: "CEMIG - MG" }, { ID: "2", VALUE: "Energisa MG" }, { ID: "3", VALUE: "Energisa Sul-Sudeste - MG/ES/RJ/SP" },
    { ID: "4", VALUE: "Energisa Mato Grosso - MT" }, { ID: "5", VALUE: "CPFL Paulista - SP" }, { ID: "6", VALUE: "Neoenergia Coelba - BA" },
    { ID: "7", VALUE: "OUTROS - ANOTAÇÃO" },
  ];
  it.each([["CEMIG", "1"], ["Energisa MG", "2"], ["  energisa   mato grosso ", "4"], ["Coelba", "6"], ["Outros", "7"], ["Energisa", undefined], ["Energisa Tocantins", undefined]])(
    "resolve a concessionária %s entre itens reais", async (concessionaria, expected) => {
      const fetchMock = vi.fn().mockResolvedValueOnce(json({ result: { UF_CRM_1759750064: { items: utilities } } })).mockResolvedValueOnce(json({ result: 1 }));
      vi.stubGlobal("fetch", fetchMock);
      expect((await POST(request({ ...lead, concessionaria }))).status).toBe(200);
      expect(JSON.parse(fetchMock.mock.calls[1][1].body).fields.UF_CRM_1759750064).toBe(expected);
    },
  );
  it("não associa outra distribuidora do mesmo grupo", async () => {
    const items = [{ ID: "1", VALUE: "CEMIG - MG" }, { ID: "2", VALUE: "Energisa MG" }];
    const fetchMock = vi.fn().mockResolvedValueOnce(json({ result: { UF_CRM_1759750064: { items } } })).mockResolvedValueOnce(json({ result: 1 }));
    vi.stubGlobal("fetch", fetchMock);
    expect((await POST(request({ ...lead, concessionaria: "Energisa Tocantins" }))).status).toBe(200);
    expect(JSON.parse(fetchMock.mock.calls[1][1].body).fields).not.toHaveProperty("UF_CRM_1759750064");
  });
  it.each([json({ error: "erro privado" }), json({ result: "abc" }), new Error("timeout")])("retorna erro genérico quando a criação falha", async (failure) => {
    const fetchMock = vi.fn().mockResolvedValueOnce(json({ result: {} }));
    if (failure instanceof Error) fetchMock.mockRejectedValueOnce(failure); else fetchMock.mockResolvedValueOnce(failure);
    vi.stubGlobal("fetch", fetchMock);
    const response = await POST(new Request("http://localhost/api/lead", {
      method: "POST",
      headers: { "x-forwarded-for": "203.0.113.7", "user-agent": "Navegador de teste" },
      body: JSON.stringify({ ...lead, website: "" }),
    }));
    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({
      success: false, error: "Não foi possível enviar a simulação", whatsapp: true,
    });
    const [chave, valor, opcoes] = redis.setPendente.mock.calls[0];
    const { criadoEm } = JSON.parse(valor);
    expect(chave).toMatch(/^lead-pendente:.+:[0-9a-f-]{36}$/);
    expect(chave).toContain(criadoEm);
    expect(opcoes).toEqual({ ex: 2592000 });
    expect(JSON.parse(valor)).toEqual({ ...lead, criadoEm, motivo: "crm_falhou", origem: "site" });
    expect(redis.zadd).toHaveBeenCalledWith("leads-pendentes", { score: Date.parse(criadoEm), member: chave });
  });
  it("rejeita dados inválidos antes de chamar o CRM", async () => {
    const fetchMock = vi.fn(); vi.stubGlobal("fetch", fetchMock);
    for (const body of [{ ...lead, nome: "A" }, { ...lead, telefone: "123" }, { ...lead, email: "inválido" }, { ...lead, valorConta: "" }, { ...lead, concessionaria: "" }]) {
      expect((await POST(request(body))).status).toBe(400);
    }
    expect(fetchMock).not.toHaveBeenCalled();
    expect(redis.multi).not.toHaveBeenCalled();
  });
  it("retorna erro quando o webhook não está configurado", async () => {
    vi.stubEnv("BITRIX24_WEBHOOK_URL", "");
    const response = await POST(request());
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({
      success: false, error: "Serviço de envio indisponível", whatsapp: true,
    });
    expect(JSON.parse(redis.setPendente.mock.calls[0][1]).motivo).toBe("crm_nao_configurado");
  });
  it.each(["falha de gravação", "sem configuração", "tempo limite"])("retorna erro genérico do CRM com Redis em %s", async (cenario) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(json({ result: {} })).mockRejectedValueOnce(new Error("timeout")));
    if (cenario === "falha de gravação") {
      redis.exec.mockRejectedValue(new Error(JSON.stringify(lead)));
    } else if (cenario === "sem configuração") {
      vi.stubEnv("UPSTASH_REDIS_REST_URL", "");
      vi.stubEnv("KV_REST_API_URL", "");
    } else {
      vi.useFakeTimers();
      redis.set.mockImplementation(() => new Promise((resolve) => setTimeout(() => resolve("OK"), 1_500)));
      redis.exec.mockReturnValue(new Promise(() => {}));
    }

    const resposta = POST(request());
    if (cenario === "tempo limite") await vi.advanceTimersByTimeAsync(2_000);
    const response = await resposta;
    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({
      success: false, error: "Não foi possível enviar a simulação", whatsapp: true,
    });
    expect(redis.exec).toHaveBeenCalledTimes(cenario === "sem configuração" ? 0 : 1);
    expect(vi.mocked(console.error).mock.calls).toEqual([
      ["Falha ao criar lead no CRM"],
      ["Falha ao guardar lead pendente"],
    ]);
  });

  describe("proteção contra abuso", () => {
    const success = () => vi.fn().mockResolvedValueOnce(json({ result: {} })).mockResolvedValueOnce(json({ result: 1 }));
    const fromIp = (ip: string) => new Request("http://localhost/api/lead", { method: "POST", body: JSON.stringify(lead), headers: { "x-forwarded-for": `${ip}, 10.0.0.1` } });

    it("conta envios por IP com janela fixa de 10 minutos", async () => {
      vi.stubGlobal("fetch", success());
      expect((await POST(fromIp("203.0.113.7"))).status).toBe(200);
      expect(redis.incr).toHaveBeenCalledWith("lead-rl:203.0.113.7");
      expect(redis.expire).toHaveBeenCalledWith("lead-rl:203.0.113.7", 600, "NX");
    });
    it("retorna 429 após o limite sem chamar o CRM", async () => {
      redis.incr.mockResolvedValue(6);
      const fetchMock = vi.fn(); vi.stubGlobal("fetch", fetchMock);
      const response = await POST(fromIp("203.0.113.7"));
      expect(response.status).toBe(429);
      expect(await response.json()).toEqual({ success: false, error: "Muitas tentativas. Tente novamente em alguns minutos." });
      expect(fetchMock).not.toHaveBeenCalled();
      expect(redis.multi).not.toHaveBeenCalled();
    });
    it("permite o envio quando o Redis falha", async () => {
      redis.incr.mockRejectedValue(new Error("redis fora do ar"));
      const fetchMock = success(); vi.stubGlobal("fetch", fetchMock);
      expect((await POST(fromIp("203.0.113.7"))).status).toBe(200);
      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(console.warn).toHaveBeenCalled();
    });
    it("permite o envio sem consultar o Redis quando ele não está configurado", async () => {
      vi.stubEnv("UPSTASH_REDIS_REST_URL", "");
      vi.stubEnv("KV_REST_API_URL", "");
      const fetchMock = success(); vi.stubGlobal("fetch", fetchMock);
      expect((await POST(fromIp("203.0.113.7"))).status).toBe(200);
      expect(redis.incr).not.toHaveBeenCalled();
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });
    it("responde sucesso ao honeypot preenchido sem chamar o CRM", async () => {
      const fetchMock = vi.fn(); vi.stubGlobal("fetch", fetchMock);
      const response = await POST(request({ ...lead, website: "https://spam.example" }));
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ success: true });
      expect(fetchMock).not.toHaveBeenCalled();
      expect(redis.multi).not.toHaveBeenCalled();
      expect(redis.incr).not.toHaveBeenCalled();
    });
    it("aceita o honeypot vazio enviado pelo formulário", async () => {
      const fetchMock = success(); vi.stubGlobal("fetch", fetchMock);
      expect(await (await POST(request({ ...lead, website: "" }))).json()).toEqual({ success: true, leadId: 1 });
    });
  });
});
