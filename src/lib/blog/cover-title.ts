export function labelFromSlug(slug: string): string {
  return slug
    .replace(/[^a-z0-9-]/gi, '')
    .split('-')
    .filter(Boolean)
    .map(word => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ')
    .slice(0, 90) || 'Energia Solar Inteligente';
}

function shorten(title: string): string {
  if (title.length <= 90) return title;
  return `${title.slice(0, 89).replace(/\s+\S*$/, '')}…`;
}

// O slug não tem acento: o título vem do artigo publicado e o slug fica só de reserva.
export async function coverTitle(slug: string): Promise<{ title: string; fromArticle: boolean }> {
  const fallback = { title: labelFromSlug(slug), fromArticle: false };
  const url = process.env.BLOG_SUPABASE_URL;
  const key = process.env.BLOG_SUPABASE_ANON_KEY;
  if (!url || !key || !/^[a-z0-9-]+$/i.test(slug)) return fallback;

  try {
    const response = await fetch(
      `${url}/rest/v1/coesa_articles?select=title&status=eq.published&limit=1&slug=eq.${slug}`,
      { headers: { apikey: key, Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(2000) },
    );
    if (!response.ok) return fallback;
    const rows = (await response.json()) as Array<{ title?: string | null }>;
    const title = rows[0]?.title?.trim();
    return title ? { title: shorten(title), fromArticle: true } : fallback;
  } catch {
    return fallback;
  }
}
