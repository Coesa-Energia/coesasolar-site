import { describe, expect, it } from 'vitest';
import { AUTOBLOG_PROFILE } from '@/lib/autoblog-profile';
import { reviewPublishedArticle } from './editorial-review';
import { inlineCtaBlock } from './image-body';

const words = (length: number) => Array(length).fill('palavra').join(' ');
const cover = 'https://example.com/capa.png';
const infographic = '![Energia — infográfico](https://example.com/artigo-infographic.webp)';
const firstImage = '![Imagem](https://example.com/artigo-body-1.webp)';

function markdown() {
  const sections = Array.from({ length: 8 }, (_, index) => [
    `## Seção ${index}`, words(480), `![Imagem](https://example.com/artigo-body-${index + 1}.webp)`,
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
    expect(reviewPublishedArticle(markdown().replace(firstImage, infographic), cover).images_passed).toBe(false);
    expect(reviewPublishedArticle(markdown().replace(firstImage, firstImage.replace('-body-1', '-body-2')), cover).images_passed).toBe(false);
    expect(reviewPublishedArticle(markdown(), null).images_passed).toBe(false);
  });

  it.each([AUTOBLOG_PROFILE.cta.url, 'https://coesaenergia.com.br/', 'https://coesasolar.com.br/'])(
    'retira a chamada para ação injetada em %s ao medir a seção', url => {
      const content = markdown().replace(words(480), words(399))
        .replace(firstImage, firstImage + '\n\n' + inlineCtaBlock({ ...AUTOBLOG_PROFILE.cta, url }));
      expect(reviewPublishedArticle(content, cover)).toMatchObject({
        sections_passed: false, images_passed: true,
      });
    },
  );

  it('distingue texto curto de FAQ fora da regra', () => {
    const lowText = markdown().replaceAll(words(480), words(400));
    expect(reviewPublishedArticle(lowText, cover)).toMatchObject({
      text_passed: false, sections_passed: true, faq_passed: true,
    });
    const lowFaq = markdown().replace(`### Pergunta 0\n\n${words(100)}`, `### Pergunta 0\n\n${words(99)}`);
    expect(reviewPublishedArticle(lowFaq, cover)).toMatchObject({
      text_passed: true, sections_passed: true, faq_passed: false,
    });
    const withInlineImage = lowFaq.replace(`### Pergunta 0\n\n${words(99)}`, `### Pergunta 0\n\n${words(99)} ${firstImage}`);
    const withImageBlock = lowFaq.replace(`### Pergunta 0\n\n${words(99)}`, `### Pergunta 0\n\n${words(99)}\n\n${firstImage}`);
    expect(reviewPublishedArticle(withInlineImage, cover).faq_passed).toBe(false);
    expect(reviewPublishedArticle(withImageBlock, cover).faq_passed).toBe(false);
  });

  it('usa a mesma contagem do gerador em respostas formatadas como lista', () => {
    const outOfRange = markdown().replace(`### Pergunta 0\n\n${words(100)}`, `### Pergunta 0\n\n- ${words(150)}`);
    const inRange = markdown().replace(`### Pergunta 0\n\n${words(100)}`, `### Pergunta 0\n\n- ${words(99)}`);
    expect(reviewPublishedArticle(outOfRange, cover).faq_passed).toBe(false);
    expect(reviewPublishedArticle(inRange, cover).faq_passed).toBe(true);
  });

  it('reprova conteúdo publicado vazio', () => {
    expect(reviewPublishedArticle('', cover)).toEqual({
      text_passed: false, images_passed: false, faq_passed: false, sections_passed: false,
    });
  });
});
