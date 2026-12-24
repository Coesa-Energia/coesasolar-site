// src/lib/blog/schema.ts
// JSON-LD dos artigos: BlogPosting + FAQPage (quando o formato do post é FAQ).
import type { Article } from './supabase-blog';
import { ORGANIZATION_ID } from '@/lib/seo/home-jsonld';

export interface BrandRef {
  name: string;
  orgName?: string;
  siteUrl: string;
  logoUrl: string;
}

export interface FaqEntry {
  question: string;
  answer: string;
}

export interface ArticleSchema {
  '@context': string;
  '@type': string;
  headline: string;
  description: string | null;
  image: string | null;
  datePublished: string;
  dateModified: string;
  author: { '@type': string; '@id': string; name: string; url: string };
  publisher: { '@type': string; '@id': string; name: string; url: string; logo: { '@type': string; url: string } };
  mainEntityOfPage: { '@type': string; '@id': string };
}

export interface FaqSchema {
  '@context': string;
  '@type': string;
  mainEntity: Array<{
    '@type': string;
    name: string;
    acceptedAnswer: { '@type': string; text: string };
  }>;
}

const MAX_ANSWER_CHARS = 500;

/** FAQPage não deve carregar markdown cru no rich snippet do Google. */
function stripMarkdown(s: string): string {
  return s
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[*_`#>|]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function buildArticleSchema(article: Article, brand: BrandRef): ArticleSchema {
  const published = new Date(article.published_at).toISOString();
  const orgName = brand.orgName ?? brand.name;
  return {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: article.title,
    description: article.meta_desc,
    image: article.cover_url,
    datePublished: published,
    dateModified: published,
    // @id liga autor/publisher à Organization declarada na home (entidade única).
    author: { '@type': 'Organization', '@id': ORGANIZATION_ID, name: orgName, url: brand.siteUrl },
    publisher: {
      '@type': 'Organization',
      '@id': ORGANIZATION_ID,
      name: orgName,
      url: brand.siteUrl,
      logo: { '@type': 'ImageObject', url: brand.logoUrl },
    },
    mainEntityOfPage: { '@type': 'WebPage', '@id': `${brand.siteUrl}/blog/${article.slug}` },
  };
}

/**
 * Extrai pares pergunta/resposta do FAQ. Resposta = texto até o próximo header.
 * Perguntas sem resposta são descartadas. Reconhece 2 formatos:
 * - Legado: H2 em forma de pergunta, solto no corpo (artigos publicados pelo motor antigo).
 * - Padrão cfgauss (checklist 25/08/2026, deepseek.ts:assembleArticleMarkdown): H2 fixo
 *   "## Perguntas Frequentes" seguido de um H3 por pergunta — sem isto, o novo motor por
 *   seções (sempre H3 dentro do bloco fixo) ficava invisível pro extrator, e o site parava
 *   de emitir o rich snippet FAQPage pra todo artigo novo.
 */
export function extractFaq(content: string): FaqEntry[] {
  const faq: FaqEntry[] = [];
  const legacyFaq: FaqEntry[] = [];
  let hasFaqSection = false;
  let current: FaqEntry | null = null;
  let inFaqSection = false;

  const flush = () => {
    if (current && current.answer.trim()) {
      const entries = inFaqSection ? faq : legacyFaq;
      entries.push({ question: stripMarkdown(current.question), answer: stripMarkdown(current.answer) });
    }
  };

  for (const line of content.split('\n')) {
    const h2 = line.match(/^##\s+(.+)$/);
    const h3 = line.match(/^###\s+(.+)$/);

    if (h2) {
      flush();
      const title = h2[1].trim();
      inFaqSection = /^perguntas frequentes$/i.test(title);
      hasFaqSection ||= inFaqSection;
      current = title.endsWith('?') ? { question: title, answer: '' } : null;
      continue;
    }
    if (h3) {
      flush();
      const title = h3[1].trim();
      current = inFaqSection && title.endsWith('?') ? { question: title, answer: '' } : null;
      continue;
    }
    if (/^#{1,6}\s/.test(line)) {
      flush();
      current = null;
      continue;
    }
    if (current && current.answer.length < MAX_ANSWER_CHARS) {
      const piece = line.trim();
      if (piece) current.answer += (current.answer ? ' ' : '') + piece;
    }
  }

  flush();
  return hasFaqSection ? faq : legacyFaq;
}

export interface BreadcrumbSchema {
  '@context': string;
  '@type': string;
  itemListElement: Array<{ '@type': string; position: number; name: string; item: string }>;
}

export function buildBreadcrumbSchema(items: Array<{ name: string; url: string }>): BreadcrumbSchema {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: item.name,
      item: item.url,
    })),
  };
}

export function buildFaqSchema(faq: FaqEntry[]): FaqSchema {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faq.map(f => ({
      '@type': 'Question',
      name: f.question,
      acceptedAnswer: { '@type': 'Answer', text: f.answer },
    })),
  };
}
