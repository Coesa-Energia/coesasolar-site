import { fromMarkdown } from 'mdast-util-from-markdown';
import { AUTOBLOG_PROFILE } from '@/lib/autoblog-profile';
import {
  countWords, FAQ_ANSWER_MAX_WORDS, FAQ_ANSWER_MIN_WORDS, FAQ_COUNT,
  MAX_SECTIONS, MIN_ACCEPTABLE_ARTICLE_WORDS, MIN_SECTIONS, SECTION_WORD_MAX, SECTION_WORD_MIN,
} from './deepseek';
import { inlineCtaBlock } from './image-body';
import { countArticleWords } from './validate';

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

function isImage(node: MarkdownNode): boolean {
  if (node.type !== 'paragraph' || node.children.length !== 1) return false;
  const image = node.children[0];
  return image?.type === 'image' && Boolean(image.url.trim());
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
  const words = (nodes: MarkdownNode[]) => countWords(nodes.map(contentOf).join('\n'));
  const cta = AUTOBLOG_PROFILE.cta.url.trim() ? inlineCtaBlock(AUTOBLOG_PROFILE.cta) : null;
  const sectionCountPasses = sections.length >= MIN_SECTIONS && sections.length <= MAX_SECTIONS;

  return {
    text_passed: countArticleWords(content) >= MIN_ACCEPTABLE_ARTICLE_WORDS,
    images_passed: Boolean(cover?.trim()) && sectionCountPasses
      && sections.every(section => section.body.filter(isImage).length === 1),
    faq_passed: faq.length === FAQ_COUNT && faq.every(question => {
      const count = words(question.body);
      return Boolean(question.title) && count >= FAQ_ANSWER_MIN_WORDS && count <= FAQ_ANSWER_MAX_WORDS;
    }),
    sections_passed: sectionCountPasses && sections.every(section => {
      const count = words(section.body.filter(node => !isImage(node) && contentOf(node) !== cta));
      return Boolean(section.title) && count >= SECTION_WORD_MIN && count <= SECTION_WORD_MAX;
    }),
  };
}
