import { URL } from 'node:url';
import { fromMarkdown } from 'mdast-util-from-markdown';
import { AUTOBLOG_PROFILE } from '@/lib/autoblog-profile';
import {
  countWords, FAQ_ANSWER_MAX_WORDS, FAQ_ANSWER_MIN_WORDS, FAQ_COUNT,
  MAX_SECTIONS, MIN_ACCEPTABLE_ARTICLE_WORDS, MIN_SECTIONS, SECTION_WORD_MAX, SECTION_WORD_MIN,
} from './deepseek';
import { inlineCtaBlock, sectionImageFileName } from './image-body';
import { countArticleWords, stripMarkdownImages } from './validate';

type MarkdownNode = ReturnType<typeof fromMarkdown>['children'][number];
type MarkdownGroup = { title: string; body: MarkdownNode[] };

function groupsAtHeading(nodes: MarkdownNode[], depth: 2 | 3): MarkdownGroup[] {
  const groups: MarkdownGroup[] = [];
  for (const node of nodes) {
    if (node.type === 'heading' && node.depth === depth) {
      const title = node.children.map(child => child.type === 'text' ? child.value : '').join('');
      groups.push({ title: title.trim().toLowerCase(), body: [] });
    } else {
      groups.at(-1)?.body.push(node);
    }
  }
  return groups;
}

function standaloneImage(node: MarkdownNode) {
  if (node.type !== 'paragraph' || node.children.length !== 1) return undefined;
  const image = node.children[0];
  return image?.type === 'image' ? image : undefined;
}

function hasSectionImage(nodes: MarkdownNode[], index: number): boolean {
  const images = nodes.map(standaloneImage).filter(image => image);
  if (images.length !== 1 || !images[0]?.url.trim()) return false;
  const url = URL.parse(images[0].url, AUTOBLOG_PROFILE.brand.siteUrl);
  return url?.protocol === 'https:' && url.pathname.endsWith(sectionImageFileName('', index));
}

export function reviewPublishedArticle(content: string, cover: string | null) {
  const groups = groupsAtHeading(fromMarkdown(content).children, 2);
  const sections = groups.filter(group => group.title !== 'em resumo' && group.title !== 'perguntas frequentes');
  const faqGroups = groups.filter(group => group.title === 'perguntas frequentes');
  const faq = faqGroups.length === 1 ? groupsAtHeading(faqGroups[0].body, 3) : [];
  const contentOf = (node: MarkdownNode) => {
    const start = node.position?.start.offset;
    const end = node.position?.end.offset;
    return start === undefined || end === undefined ? '' : content.slice(start, end);
  };
  const inlineCtas = [AUTOBLOG_PROFILE.cta.url, 'https://coesaenergia.com.br/', 'https://coesasolar.com.br/']
    .filter(url => url.trim())
    .map(url => inlineCtaBlock({ ...AUTOBLOG_PROFILE.cta, url }));
  const editorialText = (nodes: MarkdownNode[]) => nodes.filter(node => !standaloneImage(node))
    .map(contentOf).filter(markdown => !inlineCtas.includes(markdown)).join('\n');
  const sectionCountPasses = sections.length >= MIN_SECTIONS && sections.length <= MAX_SECTIONS;

  return {
    text_passed: countArticleWords(content) >= MIN_ACCEPTABLE_ARTICLE_WORDS,
    images_passed: Boolean(cover?.trim()) && sectionCountPasses
      && sections.every((section, index) => hasSectionImage(section.body, index)),
    faq_passed: faq.length === FAQ_COUNT && faq.every(question => {
      const count = countWords(stripMarkdownImages(editorialText(question.body)));
      return Boolean(question.title) && count >= FAQ_ANSWER_MIN_WORDS && count <= FAQ_ANSWER_MAX_WORDS;
    }),
    sections_passed: sectionCountPasses && sections.every(section => {
      const count = countWords(editorialText(section.body));
      return Boolean(section.title) && count >= SECTION_WORD_MIN && count <= SECTION_WORD_MAX;
    }),
  };
}
