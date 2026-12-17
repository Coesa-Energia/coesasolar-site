import { fireEvent, render } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import BlogPagination from './BlogPagination';

const collectionUrl = 'https://coesaenergia.com.br/blog';
const articles = ['um', 'dois', 'tres'].map(slug => ({
  slug, title: slug, meta_desc: null, keyword: null, category: null,
  cover_url: '/' + slug + '.webp', published_at: '2026-12-01T12:00:00Z',
}));

describe('Listagem do blog', () => {
  it('prioriza a primeira capa no HTML inicial e mantém a seguinte sob demanda', () => {
    const html = renderToString(<BlogPagination articles={articles} pageSize={2} collectionUrl={collectionUrl} />);
    const doc = new DOMParser().parseFromString(html, 'text/html');
    expect([...doc.images].map(img => [img.getAttribute('loading'), img.getAttribute('fetchpriority')]))
      .toEqual([['eager', 'high'], ['lazy', null]]);
    expect(doc.images[0].getAttribute('src')).toBe('/um.webp');
    expect(doc.querySelector('script[type="application/ld+json"]')).not.toBeNull();
  });

  it('espelha os links da página ativa, inclusive quando falta a primeira capa', () => {
    const list = [{ ...articles[0], cover_url: null }, ...articles.slice(1)];
    const { container, getByLabelText } = render(<BlogPagination articles={list} pageSize={2} collectionUrl={collectionUrl} />);
    function check() {
      const data = JSON.parse(container.querySelector('script')!.textContent!);
      expect(data['@type']).toBe('CollectionPage');
      expect(data.mainEntity.itemListElement).toEqual([...container.querySelectorAll('a')].map((a, i) => ({
        '@type': 'ListItem', position: i + 1, url: new URL(a.getAttribute('href')!, collectionUrl).href,
      })));
      expect(container.querySelector('img')).toHaveAttribute('fetchpriority', 'high');
    }
    check();
    fireEvent.click(getByLabelText('Página 2'));
    check();
  });

  it('mantém caracteres especiais dentro do JSON na renderização inicial', () => {
    const list = [{ ...articles[0], slug: 'a</script>b' }];
    const html = renderToString(<BlogPagination articles={list} pageSize={2} collectionUrl={collectionUrl} />);
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const data = JSON.parse(doc.querySelector('script')!.textContent!);
    expect(data.mainEntity.itemListElement[0].url).toBe(collectionUrl + '/a</script>b');
  });

  it('preserva categorias e não publica listas vazias', () => {
    const category = renderToString(<BlogPagination articles={articles} pageSize={2} />);
    expect(category).not.toMatch(/ld\+json|fetchpriority|loading="eager"/i);
    expect(renderToString(<BlogPagination articles={[]} pageSize={2} collectionUrl={collectionUrl} />)).not.toContain('ld+json');
  });
});
