'use client';
import { useState } from 'react';
import ArticleCard from './ArticleCard';
import type { ArticleSummary } from '@/lib/blog/supabase-blog';

interface BlogPaginationProps {
  articles: ArticleSummary[];
  pageSize: number;
  collectionUrl?: string;
}

export default function BlogPagination({ articles, pageSize, collectionUrl }: BlogPaginationProps) {
  const [page, setPage] = useState(1);
  const totalPages = Math.ceil(articles.length / pageSize);
  const visible = articles.slice((page - 1) * pageSize, page * pageSize);

  const firstCover = collectionUrl ? visible.findIndex(article => article.cover_url) : -1;
  const collection = collectionUrl && visible.length > 0 && {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    url: collectionUrl,
    mainEntity: {
      '@type': 'ItemList',
      itemListElement: visible.map(({ slug }, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        url: `${collectionUrl}/${slug}`,
      })),
    },
  };

  return (
    <>
      {collection && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(collection).replace(/</g, '\\u003c') }}
        />
      )}
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
        {visible.map((article, index) => (
          <ArticleCard key={article.slug} article={article} priority={index === firstCover} />
        ))}
      </div>

      {totalPages > 1 && (
        <div className="flex justify-center gap-2 mt-12">
          {Array.from({ length: totalPages }, (_, i) => i + 1).map(p => (
            <button
              key={p}
              onClick={() => setPage(p)}
              aria-label={`Página ${p}`}
              aria-current={p === page ? 'page' : undefined}
              className={`w-9 h-9 rounded-full text-sm font-mono transition-all ${
                p === page
                  ? 'bg-primary text-primary-foreground'
                  : 'border border-border text-muted-foreground hover:border-primary/40'
              }`}
            >
              {p}
            </button>
          ))}
        </div>
      )}
    </>
  );
}
