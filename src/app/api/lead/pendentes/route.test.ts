import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DELETE, GET, HEAD, OPTIONS, PATCH, POST, PUT } from "./route";

const redis = vi.hoisted(() => ({
  zremrangebyscore: vi.fn(),
  zrange: vi.fn(),
  mget: vi.fn(),
  zrem: vi.fn(),
}));
vi.mock("@upstash/redis", () => ({ Redis: { fromEnv: () => redis } }));

const token = "t".repeat(32);
const agora = Date.parse("2026-12-10T12:00:00Z");
const request = (credencial?: string) => new Request("http://localhost/api/lead/pendentes", {
  headers: credencial ? { Authorization: `Bearer ${credencial}` } : {},
});
const lead = {
  nome: "Maria Silva", telefone: "31999998888", email: "maria@example.com",
  valorConta: "R$ 350", concessionaria: "CEMIG", criadoEm: "2026-12-10T11:00:00.000Z",
  motivo: "crm_falhou", origem: "site",
};

function verificarHeaders(response: Response) {
  expect(response.headers.get("Cache-Control")).toBe("no-store");
  expect(response.headers.get("X-Robots-Tag")).toBe("noindex");
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(Date, "now").mockReturnValue(agora);
  vi.stubEnv("LEADS_PENDENTES_TOKEN", token);
  vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://redis.example.com");
  vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "token");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("/api/lead/pendentes", () => {
  it.each([undefined, "curto"])("retorna 503 com token do servidor %s", async (configurado) => {
    vi.stubEnv("LEADS_PENDENTES_TOKEN", configurado);
    const response = await GET(request(token));
    expect(response.status).toBe(503);
    verificarHeaders(response);
    expect(redis.zrange).not.toHaveBeenCalled();
  });

  it.each([undefined, "x".repeat(32)])("retorna 401 com credencial %s", async (credencial) => {
    const response = await GET(request(credencial));
    expect(response.status).toBe(401);
    verificarHeaders(response);
    expect(redis.zrange).not.toHaveBeenCalled();
  });

  it("retorna 503 sem Redis configurado", async () => {
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "");
    vi.stubEnv("KV_REST_API_URL", "");
    const response = await GET(request(token));
    expect(response.status).toBe(503);
    verificarHeaders(response);
  });

  it("lista os leads mais recentes e limpa o índice", async () => {
    const chaves = ["lead-pendente:recente", "lead-pendente:expirado", "lead-pendente:antigo"];
    const antigo = { ...lead, criadoEm: "2026-12-09T11:00:00.000Z" };
    redis.zrange.mockResolvedValue(chaves);
    redis.mget.mockResolvedValue([lead, null, antigo]);
    const response = await GET(request(token));
    expect(response.status).toBe(200);
    verificarHeaders(response);
    expect(await response.json()).toEqual({
      total: 2,
      leads: [{ ...lead, chave: chaves[0] }, { ...antigo, chave: chaves[2] }],
    });
    expect(redis.zrange).toHaveBeenCalledWith("leads-pendentes", 0, 199, { rev: true });
    expect(redis.zrem).toHaveBeenCalledWith("leads-pendentes", chaves[1]);
    expect(redis.zremrangebyscore).toHaveBeenCalledWith("leads-pendentes", "-inf", agora - 2_592_000_001);
  });

  it("retorna 503 ao atingir o limite total de 5 segundos da consulta", async () => {
    vi.useFakeTimers();
    redis.zremrangebyscore.mockImplementation(() => new Promise((resolve) => setTimeout(() => resolve(0), 4_000)));
    redis.zrange.mockReturnValue(new Promise(() => {}));

    const resposta = GET(request(token));
    await vi.advanceTimersByTimeAsync(4_999);
    expect(redis.zrange).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);

    const response = await resposta;
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: "Serviço indisponível" });
    verificarHeaders(response);
  });

  it("busca mais registros quando um membro expirado ocupa vaga entre os 200 primeiros", async () => {
    const chaves = Array.from({ length: 200 }, (_, indice) => `lead-pendente:${indice}`);
    redis.zrange.mockResolvedValueOnce(chaves).mockResolvedValueOnce(["lead-pendente:200", "lead-pendente:201"]);
    redis.mget.mockResolvedValueOnce([null, ...chaves.slice(1).map(() => lead)]).mockResolvedValueOnce([lead, lead]);
    const response = await GET(request(token));
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(body.total).toBe(200);
    expect(body.leads.at(-1).chave).toBe("lead-pendente:200");
    expect(redis.zrange).toHaveBeenNthCalledWith(2, "leads-pendentes", 199, 398, { rev: true });
  });

  it.each([["POST", POST], ["HEAD", HEAD], ["OPTIONS", OPTIONS], ["PUT", PUT], ["PATCH", PATCH], ["DELETE", DELETE]])(
    "retorna 405 em %s",
    (_metodo, handler) => {
      const response = handler();
      expect(response.status).toBe(405);
      expect(response.headers.get("Allow")).toBe("GET");
      verificarHeaders(response);
    },
  );
});
