import { createHash, timingSafeEqual } from "node:crypto";
import { listarLeadsPendentes } from "@/lib/leads/bitrix-lead";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const headers = {
  "Cache-Control": "no-store",
  "X-Robots-Tag": "noindex",
};

function hash(value: string) {
  return createHash("sha256").update(value).digest();
}

function indisponivel() {
  return Response.json({ error: "Serviço indisponível" }, { status: 503, headers });
}

export async function GET(request: Request) {
  const token = process.env.LEADS_PENDENTES_TOKEN?.trim();
  if (!token || token.length < 32) return indisponivel();

  const credencial = request.headers.get("Authorization")?.match(/^Bearer ([^\s]+)$/i)?.[1];
  if (!credencial || !timingSafeEqual(hash(credencial), hash(token))) {
    return Response.json({ error: "Não autorizado" }, { status: 401, headers });
  }

  try {
    const leads = await listarLeadsPendentes();
    if (!leads) return indisponivel();
    return Response.json({ total: leads.length, leads }, { headers });
  } catch {
    return indisponivel();
  }
}

function metodoNaoPermitido() {
  return new Response(null, { status: 405, headers: { ...headers, Allow: "GET" } });
}

export {
  metodoNaoPermitido as POST,
  metodoNaoPermitido as HEAD,
  metodoNaoPermitido as OPTIONS,
  metodoNaoPermitido as PUT,
  metodoNaoPermitido as PATCH,
  metodoNaoPermitido as DELETE,
};
