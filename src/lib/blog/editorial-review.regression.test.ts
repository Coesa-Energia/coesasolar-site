import { describe, expect, it } from 'vitest';
import { AUTOBLOG_PROFILE } from '@/lib/autoblog-profile';
import { reviewPublishedArticle } from './editorial-review';
import { inlineCtaBlock } from './image-body';

const words = (length: number) => Array(length).fill('palavra').join(' ');
const cover = 'https://example.com/capa.png';
const infographic = '![Infográfico](https://example.com/info.png)';
const firstImage = '![Imagem](https://example.com/0.png)';

function markdown() {
  const sections = Array.from({ length: 8 }, (_, index) => [
    `## Seção ${index}`, words(480), `![Imagem](https://example.com/${index}.png)`,
  ].join('\n\n'));
  const faq = Array.from({ length: 7 }, (_, index) => `### Pergunta ${index}\n\n${words(100)}`);
  return [...sections, '## Em resumo', infographic, '## Perguntas Frequentes', ...faq].join('\n\n');
}

describe('revisão do Markdown já publicado', () => {
  it('ignora títulos falsos em blocos de código', () => {
    const fenced = '```md\n## Outro título\n## Outro título\n### Não é pergunta\n```';
    const content = markdown().replace(words(480), words(480) + '\n\n' + fenced);
    expect(reviewPublishedArticle(content, cover)).toEqual({
      text_passed: true, images_passed: true, faq_passed: true, sections_passed: true,
    });
  });

  it('não usa o infográfico para suprir uma imagem de seção ausente', () => {
    const content = markdown().replace(firstImage, '');
    expect(reviewPublishedArticle(content, cover)).toMatchObject({
      images_passed: false, sections_passed: true,
    });
    const emptyImage = markdown().replace(firstImage, '![Sem imagem]()');
    expect(reviewPublishedArticle(emptyImage, cover).images_passed).toBe(false);
    expect(reviewPublishedArticle(markdown(), null).images_passed).toBe(false);
  });

  it('retira a chamada para ação injetada ao medir o texto da seção', () => {
    const content = markdown().replace(words(480), words(399))
      .replace(firstImage, firstImage + '\n\n' + inlineCtaBlock(AUTOBLOG_PROFILE.cta));
    expect(reviewPublishedArticle(content, cover)).toMatchObject({
      sections_passed: false, images_passed: true,
    });
  });

  it('distingue texto curto de FAQ fora da regra', () => {
    const lowText = markdown().replaceAll(words(480), words(400));
    expect(reviewPublishedArticle(lowText, cover)).toMatchObject({
      text_passed: false, sections_passed: true, faq_passed: true,
    });
    const lowFaq = markdown().replace(`### Pergunta 0\n\n${words(100)}`, `### Pergunta 0\n\n${words(99)}`);
    expect(reviewPublishedArticle(lowFaq, cover)).toMatchObject({
      text_passed: true, sections_passed: true, faq_passed: false,
    });
  });

  it('reprova conteúdo publicado vazio', () => {
    expect(reviewPublishedArticle('', cover)).toEqual({
      text_passed: false, images_passed: false, faq_passed: false, sections_passed: false,
    });
  });
});
