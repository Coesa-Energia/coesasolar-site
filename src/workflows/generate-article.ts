import { revalidatePath } from 'next/cache';
import { FatalError } from 'workflow';
import {
  claimBlogRunToday,
  insertArticle,
  insertRunLog,
  finishBlogAttempt,
  getPublishedKeywords,
  getLinkCandidates,
  markAlertedIfFirstFailureToday,
} from '@/lib/blog/supabase-blog';
import { sendFailureAlertEmail } from '@/lib/blog/alert';
import { getAvailableEditorialReserves, getNextPlannedEntry, markPublished, saveOutlineStructure, type EditorialBrief } from '@/lib/blog/editorial-calendar';
import { fetchTopKeyword } from '@/lib/blog/gsc';
import {
  generateArticleStructure,
  writeSection,
  enrichSectionBriefs,
  buildArticleFromSections,
  assembleArticleMarkdown,
  regenerateSectionsWithFeedback,
  injectSectionImages,
  fixSimpleValidationIssues,
  type ArticleContent,
  type ArticleStructure,
  type ArticleWithSections,
  type InternalLink,
} from '@/lib/blog/deepseek';
import { generateAndUploadCover, generateAndUploadBodyImages, generateAndUploadInfographic } from '@/lib/blog/image-gen';
import { injectInfographic, injectInlineCtas, type InlineCta } from '@/lib/blog/image-body';
import { countArticleWords, MIN_ACCEPTABLE_ARTICLE_WORDS, MIN_ARTICLE_WORDS, validateArticle } from '@/lib/blog/validate';
import { runQualityGateLoop, type QualityGateResult, type JudgeIssue } from '@/lib/blog/quality-gate';
import { checkOpenRouterBalance } from '@/lib/blog/openrouter-budget';
import { scoreInternalLinks } from '@/lib/blog/internal-links';
import { distributeArticle, buildDistributionArticle } from '@/lib/blog/distribution';
import {
  CONTRACT_HEADING,
  CONTRACT_QUESTION,
  CONTRACT_TERMS,
  findContractTerms,
  findForbiddenArticleContent,
  findInstructionLeak,
  findGuardError,
  qualifyContractClaims,
  qualifyBillingClaims,
  qualifyBrandName,
  qualifyFixedDiscount,
  qualifyMoneyExamples,
  qualifyPaidFloor,
  removerInstrucaoVazada,
  repairGuardedText,
  ruleForGuardError,
  type ContractCleanState,
} from '@/lib/blog/forbidden-claims';
import { normalizePublicDiscountClaim } from '@/lib/public-discount';
import { isEligibleBlogKeyword } from '@/lib/blog/keyword-title';
import { AUTOBLOG_PROFILE } from '@/lib/autoblog-profile';

export type GenerateArticleResult = { slug: string | null; warnings?: string[]; error?: string };

const SAFE_TITLE = 'Energia solar por assinatura: como funciona';
const SAFE_META_DESC = 'Entenda como funciona a energia solar por assinatura da COESA e faça sua simulação.';
const SAFE_COVER_ALT = 'Painéis solares de uma usina da COESA';
const SAFE_BULLET = 'Faça sua simulação para ver a proposta da COESA.';

const hasContractTerm = (value: string | null | undefined): boolean =>
  typeof value === 'string' && findContractTerms(normalizePublicDiscountClaim(value)).length > 0;

function slugFromTitle(title: string): string {
  return title.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);
}

function safeTitleFor(keyword: string): string {
  const clean = keyword.replace(/\s+/g, ' ').trim();
  if (!clean || clean.length > 60 || hasContractTerm(clean)) return SAFE_TITLE;
  return clean.charAt(0).toUpperCase() + clean.slice(1);
}

export function cleanContractMetadata(article: ArticleWithSections, keyword: string): ArticleWithSections {
  const { structure } = article;
  const dirty = [
    article.title, article.page_title, article.meta_desc, article.cover_alt, article.slug.replace(/-/g, ' '),
    structure.title, structure.page_title, structure.meta_desc, structure.cover_alt, structure.slug.replace(/-/g, ' '),
  ].some(hasContractTerm);
  if (!dirty) return article;
  const pick = (value: string | null | undefined, safe: string): string | null | undefined => (hasContractTerm(value) ? safe : value);
  const title = hasContractTerm(article.title) ? safeTitleFor(keyword) : article.title;
  const structureTitle = hasContractTerm(structure.title) ? safeTitleFor(keyword) : structure.title;
  const slug = hasContractTerm(article.slug.replace(/-/g, ' ')) ? slugFromTitle(title) : article.slug;
  const structureSlug = hasContractTerm(structure.slug.replace(/-/g, ' ')) ? slugFromTitle(structureTitle) : structure.slug;
  return {
    ...article,
    title,
    slug,
    page_title: hasContractTerm(article.page_title) ? title : article.page_title,
    meta_desc: pick(article.meta_desc, SAFE_META_DESC) as string,
    cover_alt: pick(article.cover_alt, SAFE_COVER_ALT),
    structure: {
      ...structure,
      title: structureTitle,
      slug: structureSlug,
      page_title: hasContractTerm(structure.page_title) ? structureTitle : structure.page_title,
      meta_desc: pick(structure.meta_desc, SAFE_META_DESC) as string,
      cover_alt: pick(structure.cover_alt, SAFE_COVER_ALT) as string | null,
    },
  };
}

export function cleanContractStructure(article: ArticleWithSections): ArticleWithSections {
  const state: ContractCleanState = { used: false };
  const clean = (text: string) => qualifyContractClaims(text, state);
  const { structure } = article;
  const bodies = article.bodies.map(body => clean(repairGuardedText(body, { contract: false })));
  const sections = structure.sections.map(section => (hasContractTerm(section.h2) ? { ...section, h2: CONTRACT_HEADING } : section));
  const faq = structure.faq.map(item => {
    if (hasContractTerm(item.question)) return { ...item, question: CONTRACT_QUESTION, answer: CONTRACT_TERMS };
    return { ...item, question: repairGuardedText(item.question, { contract: false }), answer: clean(repairGuardedText(item.answer, { contract: false })) };
  });
  const bullets = structure.summary_bullets.map(bullet => {
    const fixed = repairGuardedText(bullet, { contract: false });
    if (!hasContractTerm(fixed)) return fixed;
    if (state.used) return SAFE_BULLET;
    state.used = true;
    return CONTRACT_TERMS;
  });
  return { ...article, bodies, structure: { ...structure, sections, faq, summary_bullets: bullets } };
}


export async function checkBalanceStep(): Promise<void> {
  'use step';
  const balance = await checkOpenRouterBalance();
  if (!balance.ok) {
    throw new Error(`openrouter_balance_low:$${balance.remaining?.toFixed(2)}`);
  }
}

export async function resolveKeywordAndBriefStep(): Promise<{
  keyword: string;
  brief: EditorialBrief | null;
  usedEditorialReserve: boolean;
}> {
  'use step';
  try {
    const planned = await getNextPlannedEntry();
    if (planned?.keyword && isEligibleBlogKeyword(planned.keyword, 'workflow/planned')) return { keyword: planned.keyword, brief: planned, usedEditorialReserve: false };
  } catch (err) {
    console.warn('[workflow/generate-article] Calendário indisponível:', err);
  }

  const existingKeywords = await getPublishedKeywords();
  let rejectedGrant: FatalError | undefined;
  try {
    const keyword = await fetchTopKeyword(existingKeywords);
    if (keyword && isEligibleBlogKeyword(keyword, 'workflow/gsc')) return { keyword, brief: null, usedEditorialReserve: false };
  } catch (error) {
    if (!(error instanceof FatalError) || error.message !== 'gsc_invalid_grant_no_keyword') throw error;
    rejectedGrant = error;
  }

  const reserves = await getAvailableEditorialReserves(existingKeywords);
  const reserve = reserves.find(entry => isEligibleBlogKeyword(entry.keyword, 'workflow/reserve'));
  if (reserve) return { keyword: reserve.keyword, brief: reserve, usedEditorialReserve: true };
  throw rejectedGrant ?? new Error('keyword_not_resolved');
}

async function resolveInternalLinksStep(keyword: string): Promise<InternalLink[]> {
  'use step';
  const profileLinks: InternalLink[] = AUTOBLOG_PROFILE.editorial.internalLinks.map(l => ({
    label: l.label,
    url: l.url,
  }));
  let dynamicLinks: InternalLink[] = [];
  try {
    const profileUrls = new Set(profileLinks.map(l => l.url));
    dynamicLinks = scoreInternalLinks(keyword, await getLinkCandidates())
      .filter(l => !profileUrls.has(l.url));
  } catch (err) {
    console.warn('[workflow/generate-article] Interlinkagem indisponível:', err);
  }
  return [...profileLinks, ...dynamicLinks];
}

export async function generateStructureStep(
  keyword: string,
  internalLinks: InternalLink[],
  brief: EditorialBrief | null,
): Promise<ArticleStructure> {
  'use step';
  const rawStructure = await generateArticleStructure(keyword, internalLinks, brief);
  const structure: ArticleStructure = {
    ...rawStructure,
    sections: enrichSectionBriefs(rawStructure.sections, keyword, internalLinks),
  };
  await saveOutlineStructure(keyword, JSON.stringify(structure)).catch(() => {});
  return structure;
}
generateStructureStep.maxRetries = 0;

export async function writeSectionStep(
  keyword: string,
  section: ArticleStructure['sections'][number],
  index: number,
  total: number,
): Promise<string> {
  'use step';
  return writeSection(keyword, section, index, total);
}
writeSectionStep.maxRetries = 1;

async function generateCoverStep(prompt: string, slug: string): Promise<string | null> {
  'use step';
  return generateAndUploadCover(prompt, slug);
}

async function generateBodyImagesStep(prompts: string[], slug: string, keyword: string): Promise<Array<{ url: string; alt: string } | null>> {
  'use step';
  return generateAndUploadBodyImages(prompts, slug, keyword);
}

async function generateInfographicStep(prompt: string, slug: string): Promise<string | null> {
  'use step';
  return generateAndUploadInfographic(prompt, slug);
}

export async function qualityGateAndPublishStep(
  keyword: string,
  article: ArticleWithSections,
  contentWithCtas: string,
  coverUrl: string | null,
  sectionImages: Array<{ url: string; alt: string } | null>,
  infographicUrl: string | null,
  cta: InlineCta | null,
): Promise<{ slug: string; warnings: string[] } | { error: string }> {
  'use step';
  type GateContent = { article: ArticleWithSections; content: string };

  const rebuildContent = (a: ArticleWithSections): GateContent => {
    const newContent = assembleArticleMarkdown(a.structure, a.bodies);
    const regenBody = injectSectionImages(newContent, sectionImages);
    const regenWithInfographic = injectInfographic(
      regenBody,
      infographicUrl ? { url: infographicUrl, alt: `${keyword} — infográfico` } : null,
    );
    return { article: { ...a, content: newContent }, content: injectInlineCtas(regenWithInfographic, cta) };
  };

  const regenerateWithIssues = async ({ article: a }: GateContent, issues: JudgeIssue[]): Promise<GateContent> => {
    const bodies = await regenerateSectionsWithFeedback(keyword, a.structure, a.bodies, issues);
    return rebuildContent({ ...a, bodies });
  };

  const metadataError = (a: ArticleWithSections): string | undefined => {
    const coverAlt = normalizePublicDiscountClaim(a.cover_alt ?? '');
    const fields = [
      ...[a.slug.replace(/-/g, ' '), a.title, a.page_title, a.meta_desc]
        .map(field => normalizePublicDiscountClaim(field ?? '')),
      coverAlt,
    ];
    const [claim] = fields.flatMap(findContractTerms);
    if (claim) return `forbidden_contract_claim:${claim}`;

    for (const field of fields) {
      const error = findForbiddenArticleContent(field);
      if (error) return error;
    }
    return findForbiddenArticleContent('', coverAlt);
  };
  const startArticle = cleanContractMetadata(article, keyword);
  const initialMetadataError = metadataError(startArticle);
  if (initialMetadataError) return { error: initialMetadataError };

  const gateResult = await runQualityGateLoop<GateContent>(
    { article: startArticle, content: contentWithCtas },
    ({ article: a, content }) => `# ${a.title}\n\nMeta description: ${a.meta_desc}\n\n${content}`,
    (content, issues) => {
      console.warn('[workflow/generate-article] Quality gate abaixo de 90 — regenerando:', issues);
      return regenerateWithIssues(content, issues);
    },
  );

  let finalContent = gateResult.content;
  if (!gateResult.judged.skipped) {
    console.warn(`[workflow/generate-article] Quality gate score final: ${gateResult.judged.score}`);
  }

  let finalWordCount = countArticleWords(finalContent.content);
  if (finalWordCount < MIN_ACCEPTABLE_ARTICLE_WORDS) {
    console.warn(`[workflow/generate-article] Artigo com ${finalWordCount} palavras (piso ${MIN_ACCEPTABLE_ARTICLE_WORDS}) — regenerando com pedido de expansão.`);
    const expandAllSections: JudgeIssue[] = finalContent.article.structure.sections.map(s => ({
      severity: 'P0',
      category: 'content_quality',
      section: s.h2,
      problem: `Artigo com ${finalWordCount} palavras no total, abaixo do piso de ${MIN_ACCEPTABLE_ARTICLE_WORDS}.`,
      fix_instruction: `Expanda esta seção com mais profundidade, exemplos e detalhes práticos — contribua para o artigo somar pelo menos ${MIN_ARTICLE_WORDS} palavras no total, sem redundância nem enrolação.`,
    }));
    finalContent = await regenerateWithIssues(finalContent, expandAllSections);
    finalWordCount = countArticleWords(finalContent.content);
  }

  if (findGuardError(finalContent.content)) {
    const repair = (gate: GateContent, contract: boolean): GateContent => {
      const { article: a } = gate;
      const fixed: ArticleWithSections = contract
        ? cleanContractStructure(a)
        : {
          ...a,
          bodies: a.bodies.map(body => repairGuardedText(body, { contract: false })),
          structure: {
            ...a.structure,
            faq: a.structure.faq.map(f => ({
              ...f,
              question: repairGuardedText(f.question, { contract: false }),
              answer: repairGuardedText(f.answer, { contract: false }),
            })),
            summary_bullets: a.structure.summary_bullets.map(bullet => repairGuardedText(bullet, { contract: false })),
          },
        };
      const changed = JSON.stringify([fixed.bodies, fixed.structure.sections, fixed.structure.faq, fixed.structure.summary_bullets])
        !== JSON.stringify([a.bodies, a.structure.sections, a.structure.faq, a.structure.summary_bullets]);
      return changed ? rebuildContent(fixed) : gate;
    };
    finalContent = repair(finalContent, false);
    const { article: current } = finalContent;
    const issues: JudgeIssue[] = current.structure.sections.flatMap((section, index) => {
      const error = findGuardError(current.bodies[index] ?? '');
      return error
        ? [{ severity: 'P0', category: 'content_quality', section: section.h2, problem: `Trava editorial: ${error}.`, fix_instruction: ruleForGuardError(error) }]
        : [];
    });
    if (issues.length > 0) finalContent = await regenerateWithIssues(finalContent, issues);
    finalContent = repair(finalContent, true);
    finalWordCount = countArticleWords(finalContent.content);
  }

  if (findInstructionLeak(finalContent.content).length > 0) {
    finalContent = { ...finalContent, content: removerInstrucaoVazada(finalContent.content) };
  }
  finalContent = { ...finalContent, content: qualifyBrandName(qualifyMoneyExamples(qualifyPaidFloor(qualifyBillingClaims(qualifyFixedDiscount(finalContent.content))))) };

  if (findContractTerms(finalContent.content).length > 0) {
    finalContent = { ...finalContent, content: qualifyContractClaims(finalContent.content) };
  }
  const [remainingClaim] = findContractTerms(finalContent.content);
  if (remainingClaim) return { error: `forbidden_contract_claim:${remainingClaim}` };

  const cleanedArticle = cleanContractMetadata(finalContent.article, keyword);
  const finalArticle: ArticleWithSections = {
    ...cleanedArticle,
    title: qualifyBrandName(cleanedArticle.title),
    page_title: cleanedArticle.page_title == null ? cleanedArticle.page_title : qualifyBrandName(cleanedArticle.page_title),
    meta_desc: qualifyBrandName(cleanedArticle.meta_desc),
    cover_alt: cleanedArticle.cover_alt == null ? cleanedArticle.cover_alt : qualifyBrandName(cleanedArticle.cover_alt),
  };
  const finalContentWithCtas = finalContent.content;
  const warnings: string[] = [];
  if (finalWordCount < MIN_ACCEPTABLE_ARTICLE_WORDS) {
    const warning = `article_below_${MIN_ACCEPTABLE_ARTICLE_WORDS}_words:${finalWordCount}`;
    console.warn(`[workflow/generate-article] Publicando mesmo assim com ${finalWordCount} palavras (piso ${MIN_ACCEPTABLE_ARTICLE_WORDS}) — piso de palavras não bloqueia mais publicação.`);
    warnings.push(warning);
  }

  const finalMetadataError = metadataError(finalArticle);
  if (finalMetadataError) return { error: finalMetadataError };

  const contentError = findForbiddenArticleContent(normalizePublicDiscountClaim(finalContentWithCtas));
  if (contentError) return { error: contentError };

  const finalSlug = await insertArticle({
    slug: finalArticle.slug,
    title: finalArticle.title,
    page_title: finalArticle.page_title ?? null,
    meta_desc: finalArticle.meta_desc,
    content: finalContentWithCtas,
    cover_url: coverUrl,
    cover_alt: finalArticle.cover_alt ?? null,
    keyword,
    category: finalArticle.category ?? null,
  });

  await insertRunLog({ keyword, status: 'success' });

  return { slug: finalSlug, warnings };
}
qualityGateAndPublishStep.maxRetries = 0;

async function markPublishedStep(keyword: string, slug: string): Promise<void> {
  'use step';
  await markPublished(keyword, slug);
}

async function revalidateStep(slug: string, category: string | null | undefined): Promise<void> {
  'use step';
  revalidatePath('/blog');
  revalidatePath(`/blog/${slug}`);
  revalidatePath('/sitemap.xml');
  if (category) revalidatePath(`/categoria/${category}`);
}

async function distributeStep(
  article: { title: string; page_title: string | null; keyword: string },
  slug: string,
): Promise<void> {
  'use step';
  const distConfig = AUTOBLOG_PROFILE.integrations.distribution;
  if (!distConfig.enabled || distConfig.channels.length === 0) return;
  try {
    const results = await distributeArticle(
      buildDistributionArticle({
        title: article.title,
        pageTitle: article.page_title,
        slug,
        metaDesc: '',
        keyword: article.keyword,
      }),
      [...distConfig.channels],
    );
    for (const result of results) {
      if (!result.ok) {
        console.warn(`[workflow/generate-article] Divulgação '${result.channel}' falhou:`, result.error);
      }
    }
  } catch (err) {
    console.warn('[workflow/generate-article] Divulgação indisponível:', err);
  }
}

export async function recordFailureStep(
  keyword: string | undefined,
  errorMsg: string,
  attemptId?: string | null,
): Promise<void> {
  'use step';
  await insertRunLog({ keyword, status: 'error', error: errorMsg }).catch(() => {});
  try {
    await finishBlogAttempt(attemptId, { status: 'error', error: errorMsg, keyword });
  } catch (err) {
    console.warn('[workflow/generate-article] Registro da tentativa falhou:', err);
  }
  const isFirstFailureToday = await markAlertedIfFirstFailureToday().catch(() => false);
  if (isFirstFailureToday) {
    const runDate = new Date().toISOString().slice(0, 10);
    await sendFailureAlertEmail({ keyword, error: errorMsg, runDate }).catch(() => {});
  }
}


export async function recordSuccessStep(attemptId: string | null | undefined, keyword: string, slug: string): Promise<void> {
  'use step';
  try {
    await finishBlogAttempt(attemptId, { status: 'success', keyword, slug });
  } catch (err) {
    console.warn('[workflow/generate-article] Registro da tentativa falhou:', err);
  }
}

export async function generateArticleWorkflow(attemptId: string | null = null): Promise<GenerateArticleResult> {
  'use workflow';

  let keyword: string | undefined;

  try {
    await checkBalanceStep();

    const resolved = await resolveKeywordAndBriefStep();
    keyword = resolved.keyword;
    const kw = resolved.keyword;

    const internalLinks = await resolveInternalLinksStep(kw);

    const structure = await generateStructureStep(kw, internalLinks, resolved.brief);
    const bodies = await Promise.all(
      structure.sections.map((section, index) =>
        writeSectionStep(kw, section, index, structure.sections.length),
      ),
    );
    let article = buildArticleFromSections(structure, bodies);

    const validate = (a: ArticleContent) =>
      validateArticle({
        keyword: kw,
        title: a.title,
        pageTitle: a.page_title ?? null,
        metaDesc: a.meta_desc,
        content: a.content,
        siteUrl: AUTOBLOG_PROFILE.brand.siteUrl,
        ctaUrl: AUTOBLOG_PROFILE.cta.url,
        coverAlt: a.cover_alt ?? null,
        category: a.category ?? null,
        allowedCategories: AUTOBLOG_PROFILE.editorial.categories.map(c => c.slug),
      });
    let report = validate(article);
    if (!report.ok) {
      console.warn('[workflow/generate-article] Checklist on-page falhou — aplicando fix determinístico:', report.issues);
      article = { ...article, ...fixSimpleValidationIssues(article, kw, report.issues.map(i => i.rule)) };
      report = validate(article);
    }
    const warnings = report.ok ? [] : report.issues;

    const coverUrl = await generateCoverStep(article.image_prompt, article.slug);
    const sectionImages = await generateBodyImagesStep(article.sectionImagePrompts, article.slug, kw);
    const contentWithImages = injectSectionImages(article.content, sectionImages);

    const infographicUrl = await generateInfographicStep(article.image_prompt, article.slug);
    const contentWithInfographic = injectInfographic(
      contentWithImages,
      infographicUrl ? { url: infographicUrl, alt: `${kw} — infográfico` } : null,
    );

    const cta = AUTOBLOG_PROFILE.cta.url.trim()
      ? { ...AUTOBLOG_PROFILE.cta, title: 'Faça sua simulação' }
      : null;
    const contentWithCtas = injectInlineCtas(contentWithInfographic, cta);

    const published = await qualityGateAndPublishStep(kw, article, contentWithCtas, coverUrl, sectionImages, infographicUrl, cta);
    if ('error' in published) {
      await recordFailureStep(kw, published.error, attemptId);
      return { slug: null, error: published.error };
    }

    try {
      await recordSuccessStep(attemptId, kw, published.slug);
    } catch (err) {
      console.warn('[workflow/generate-article] Registro da tentativa falhou (artigo já está no ar):', err);
    }

    try {
      await markPublishedStep(kw, published.slug);
      await revalidateStep(published.slug, article.category);
      await distributeStep({ title: article.title, page_title: article.page_title ?? null, keyword: kw }, published.slug);
    } catch (err) {
      console.warn('[workflow/generate-article] Passo pós-publicação falhou (artigo já está no ar, não bloqueia):', err);
    }

    if (warnings.length) {
      console.warn('[workflow/generate-article] Publicado com ressalvas do checklist:', warnings);
    }

    return { slug: published.slug, warnings: [...warnings.map(w => w.message), ...published.warnings] };
  } catch (err) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    console.error('[workflow/generate-article] Pipeline falhou:', errorMsg);
    await recordFailureStep(keyword, errorMsg, attemptId);
    return { slug: null, error: errorMsg };
  }
}
