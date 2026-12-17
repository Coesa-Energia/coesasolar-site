// src/lib/blog/editorial-calendar.ts
// Calendário editorial no banco: pauta planejada TEM precedência sobre o seed
// rotativo — o dono agenda, o pipeline publica na data (se scheduled_date for
// hoje ou antes; data futura espera, e sem pauta planejada vale a reserva editorial).
import { getServiceClient, readAllBlogRows } from '@/lib/blog/supabase-blog';

import { isEligibleBlogKeyword } from './keyword-title';

const getClient = getServiceClient;

export interface EditorialBrief {
  relatedKeywords: string[];
  competitors: string[];
  attentionPoints: string;
}

export interface PlannedEntry extends EditorialBrief {
  keyword: string;
}

/** Linha planejada lida do banco (sem campos internos). */
interface PlannedRow {
  keyword: string;
  related_keywords: string[] | null;
  competitors: string[] | null;
  attention_points: string | null;
}

/** Pura: escolhe a pauta mais antiga (data ≤ hoje) entre as planejadas. */
export function pickPlannedKeyword(
  rows: Array<{ keyword: string; scheduled_date: string | null; status: string }>,
  today: string,
): string | null {
  const eligible = rows
    .filter(r => r.status === 'planned')
    .filter(r => !r.scheduled_date || r.scheduled_date <= today)
    .sort((a, b) => (a.scheduled_date ?? '9999').localeCompare(b.scheduled_date ?? '9999'));
  return eligible[0]?.keyword ?? null;
}

/** Pura: seção do prompt com a pauta do calendário. Vazia quando não há pauta. */
export function buildEditorialBriefSection(brief: EditorialBrief | null): string {
  if (!brief) return '';

  const parts: string[] = [];
  if (brief.relatedKeywords.length > 0) {
    parts.push(`Keywords relacionadas (use variações naturais no texto): ${brief.relatedKeywords.join(', ')}`);
  }
  if (brief.competitors.length > 0) {
    parts.push(`Concorrentes a superar em profundidade (sem citá-los): ${brief.competitors.join(', ')}`);
  }
  if (brief.attentionPoints.trim()) {
    parts.push(`Pontos de atenção do dono do blog: ${brief.attentionPoints.trim()}`);
  }
  if (parts.length === 0) return '';

  return `## PAUTA DO CALENDÁRIO (vinda do dono do blog — priorize estes pontos)
${parts.join('\n')}`;
}

function toBrief(row: PlannedRow): EditorialBrief {
  return {
    relatedKeywords: row.related_keywords ?? [],
    competitors: row.competitors ?? [],
    attentionPoints: row.attention_points ?? '',
  };
}

/** Próxima pauta planejada, inédita e elegível para a data. */
export async function getNextPlannedEntry(publishedKeywords: string[]): Promise<PlannedEntry | null> {
  const supabase = getClient();
  const today = new Date().toISOString().slice(0, 10);
  const rows = await readAllBlogRows<PlannedRow>((from, to) => supabase
    .from('coesa_editorial_calendar')
    .select('keyword, related_keywords, competitors, attention_points', { count: 'exact' })
    .eq('status', 'planned')
    .or(`scheduled_date.is.null,scheduled_date.lte.${today}`)
    .order('scheduled_date', { ascending: true })
    .order('id', { ascending: true })
    .range(from, to), 'editorial_planned_unavailable');

  const published = new Set(publishedKeywords.map(keyword => keyword.trim().toLowerCase()));
  const row = rows.find(entry =>
    !published.has(entry.keyword.trim().toLowerCase())
    && isEligibleBlogKeyword(entry.keyword, 'editorial-calendar/planned'),
  );
  return row ? { keyword: row.keyword, ...toBrief(row) } : null;
}

export async function getAvailableEditorialReserves(existingKeywords: string[], signal?: AbortSignal): Promise<PlannedEntry[]> {
  const today = new Date().toISOString().slice(0, 10);
  const client = getClient();
  const rows = await readAllBlogRows<PlannedRow>((from, to) => {
    const query = client.from('coesa_editorial_calendar')
      .select('keyword, related_keywords, competitors, attention_points', { count: 'exact' })
      .eq('status', 'reserve')
      .or(`scheduled_date.is.null,scheduled_date.lte.${today}`)
      .order('scheduled_date', { ascending: true, nullsFirst: false })
      .order('created_at', { ascending: true })
      .order('id', { ascending: true })
      .range(from, to);
    return signal ? query.abortSignal(signal) : query;
  }, 'editorial_reserve_unavailable');

  const seen = new Set(existingKeywords.map(keyword => keyword.trim().toLowerCase()));
  const entries: PlannedEntry[] = [];
  for (const row of rows) {
    const normalized = row.keyword.trim().toLowerCase();
    if (!normalized || seen.has(normalized) || !isEligibleBlogKeyword(row.keyword, 'editorial-calendar/reserve')) continue;
    seen.add(normalized);
    entries.push({ keyword: row.keyword, ...toBrief(row) });
  }
  return entries;
}

/** Marca a pauta como publicada, vinculando o slug do artigo. */
export async function markPublished(keyword: string, slug: string): Promise<void> {
  const supabase = getClient();
  const { error } = await supabase
    .from('coesa_editorial_calendar')
    .update({ status: 'published', article_slug: slug })
    .eq('keyword', keyword);
  if (error) console.warn('[editorial-calendar] markPublished:', error.message);
}

/** Guarda o outline validado (pipeline 2 etapas) na pauta — estrutura da pauta fica no banco. */
export async function saveOutlineStructure(keyword: string, outlineText: string): Promise<void> {
  const supabase = getClient();
  const { error } = await supabase
    .from('coesa_editorial_calendar')
    .update({ outline_structure: outlineText })
    .eq('keyword', keyword);
  if (error) console.warn('[editorial-calendar] saveOutlineStructure:', error.message);
}
