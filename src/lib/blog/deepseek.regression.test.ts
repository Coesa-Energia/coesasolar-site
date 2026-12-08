// REGRESSÃO: regenerateWithFeedback (src/lib/blog/deepseek.ts) — usado como callback
// `regenerate` de runQualityGateLoop (quality-gate.ts), que NÃO tem try/catch em volta
// da chamada a `regenerate`. O contrato documentado é "o pipeline nunca quebra por
// causa do gate" — regenerateWithFeedback precisa engolir erro de rede/timeout do
// client OpenAI-compatible e devolver o artigo original, nunca propagar.
import { describe, it, expect, vi, beforeEach } from 'vitest';

const createMock = vi.fn();
const openAiOptions: Array<Record<string, unknown>> = [];

vi.mock('openai', () => ({
  default: class OpenAI {
    constructor(options: Record<string, unknown>) {
      openAiOptions.push(options);
    }
    chat = { completions: { create: createMock } };
  },
}));

const {
  regenerateWithFeedback,
  generateArticle,
  REQUIRED_FIELDS,
  isValidStructure,
  describeStructureInvalidity,
  titleContainsKeywordInOrder,
  parseStructure,
  writeSection,
  generateArticleWithSections,
  injectSectionImages,
  enrichSectionBriefs,
  fixSimpleValidationIssues,
  regenerateSectionsWithFeedback,
  assembleArticleMarkdown,
  buildArticleFromSections,
  generateArticleStructure,
  demoteStrayH2HeadingsInBody,
  FAQ_ANSWER_MIN_WORDS,
  FAQ_ANSWER_MAX_WORDS,
  SECTION_WORD_MIN,
  SECTION_WORD_MAX,
} = await import('./deepseek');

describe('buildArticleFromSections — montagem pura para steps duráveis', () => {
  it('preserva estrutura, corpos e prompts sem chamar provider', () => {
    const structure = {
      title: 'Título', page_title: 'Page', slug: 'slug', meta_desc: 'Meta',
      cover_image_prompt: 'cover', cover_alt: 'alt', category: 'guia',
      sections: [
        { h2: 'A', content_brief: 'a', word_target: 500, image_prompt: 'img-a' },
        { h2: 'B', content_brief: 'b', word_target: 500, image_prompt: 'img-b' },
      ],
      faq: [], summary_bullets: ['um', 'dois', 'três'],
    };
    const bodies = ['corpo A', 'corpo B'];

    const article = buildArticleFromSections(structure, bodies);

    expect(article.structure).toBe(structure);
    expect(article.bodies).toBe(bodies);
    expect(article.sectionImagePrompts).toEqual(['img-a', 'img-b']);
    expect(article.content).toContain('## A');
    expect(article.content).toContain('## B');
    expect(createMock).not.toHaveBeenCalled();
  });
});

// REGRESSÃO 17/09/2026: resposta de FAQ dentro do contrato real (100-150 palavras) — usada em
// todas as fixtures de estrutura "válida" deste arquivo. Uma resposta de 1-2 palavras (como
// antes) não passa mais em isValidStructure/generateArticleStructure depois do fix do bug de
// FAQ raso (artigo 02630ebf, 33-37 palavras por resposta em produção).
const VALID_FAQ_ANSWER =
  'Essa é uma resposta completa de FAQ usada nos testes de regressão para simular o texto ' +
  'final que a etapa de estrutura precisa produzir, já que não existe uma segunda chamada que ' +
  'expanda esse conteúdo depois, ao contrário do que acontece com o brief de cada seção do ' +
  'artigo. O texto cobre o contexto da pergunta, explica o raciocínio por trás da resposta com ' +
  'um exemplo prático do dia a dia do leitor, cita um número concreto para dar credibilidade e ' +
  'fecha reforçando o ponto central, sem enrolação e sem clichês, mantendo o tom direto e ' +
  'objetivo esperado de um conteúdo editorial publicado de verdade no blog da empresa.';

// REGRESSÃO 18/09/2026: corpo de seção dentro do contrato real (400-700 palavras, 402 aqui) —
// usado nos testes de writeSection abaixo. Um texto de 3-5 palavras (como antes) não passa mais
// na checagem de contagem real depois do fix do bug de seção curta/longa (artigo 6876c0fe, 8
// seções mas pelo menos uma fora de 400-700 — o mesmo defeito de word_target nunca conferido
// que já tinha sido fechado pro FAQ, ver VALID_FAQ_ANSWER acima).
const VALID_SECTION_BODY = `A escolha da placa solar certa começa pelo entendimento do consumo real da sua casa, não pela oferta mais barata que aparece primeiro na busca. Antes de comparar preços, pegue as últimas três contas de luz e calcule a média de kWh consumidos por mês. Esse número é a base de todo o dimensionamento do sistema — sem ele, qualquer orçamento vira só um chute.

Depois do consumo médio, o segundo fator decisivo é a eficiência do painel, medida em watts-pico por metro quadrado. Painéis monocristalinos costumam entregar mais energia numa área menor, o que importa muito quando o telhado disponível é pequeno ou tem sombreamento parcial em algum horário do dia. Painéis policristalinos, por outro lado, custam menos por watt instalado, mas exigem mais espaço para gerar a mesma quantidade de energia.

Um erro comum é comprar exatamente a potência da conta atual, sem margem para o futuro. Se você pretende trocar o carro por um elétrico, instalar ar-condicionado novo ou simplesmente espera que a família cresça, vale dimensionar o sistema com folga de 15% a 20% acima do consumo hoje. Essa margem custa pouco no orçamento inicial e evita um upgrade caro depois, que normalmente exige mexer de novo na estrutura do telhado.

A orientação e a inclinação do telhado também mudam a conta. No Brasil, telhados voltados para o norte geralmente captam mais sol ao longo do ano, mas painéis instalados para leste ou oeste ainda funcionam bem, só que com uma queda de produção que pode chegar a 10-15%. Um instalador sério sempre faz essa análise antes de fechar orçamento, usando ferramentas de simulação solar que consideram sombra de prédios vizinhos, árvores e até a curvatura do telhado.

Por fim, não esqueça da garantia. Os melhores fabricantes oferecem 25 anos de garantia de performance, com a promessa de que o painel ainda produz pelo menos 80% da capacidade original depois de duas décadas e meia de uso. Fornecedores sem histórico no mercado brasileiro costumam oferecer prazos menores ou letras miúdas que reduzem a cobertura real — vale sempre pedir o contrato completo antes de assinar qualquer proposta.

Vale também considerar o inversor, peça tão importante quanto o painel em si. Um inversor mal dimensionado limita a produção do sistema inteiro, mesmo com painéis de primeira linha instalados corretamente. Peça sempre a ficha técnica completa e compare a eficiência declarada entre pelo menos três marcas diferentes antes de decidir.`;

const ARTICLE = {
  title: 'Título original',
  slug: 'titulo-original',
  meta_desc: 'Meta original',
  image_prompt: 'prompt original',
  content: 'Conteúdo original do artigo.',
};

const ISSUES = [
  {
    severity: 'P1' as const,
    category: 'seo',
    section: 'h2',
    problem: 'fraco',
    fix_instruction: 'melhorar',
  },
];

beforeEach(() => {
  createMock.mockReset();
  openAiOptions.length = 0;
});

describe('REGRESSÃO: deepseek — regenerateWithFeedback nunca propaga erro (fail-open)', () => {
  it('client lança timeout na 1ª tentativa: devolve o artigo original, não propaga', async () => {
    createMock.mockRejectedValueOnce(new Error('Request timed out.'));

    const result = await regenerateWithFeedback(ARTICLE, ISSUES);

    expect(result).toEqual(ARTICLE);
    expect(createMock).toHaveBeenCalledTimes(1); // não insiste numa 2ª tentativa após erro de rede
  });

  it('client lança erro de rede: devolve o artigo original, não propaga', async () => {
    createMock.mockRejectedValueOnce(new Error('ECONNRESET'));

    const result = await regenerateWithFeedback(ARTICLE, ISSUES);

    expect(result).toEqual(ARTICLE);
  });

  it('REGRESSÃO: erro de rede na 1ª tentativa não deve logar a mensagem genérica de "falhou nas 2 tentativas" (só 1 tentativa ocorreu)', async () => {
    createMock.mockRejectedValueOnce(new Error('Request timed out.'));
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    await regenerateWithFeedback(ARTICLE, ISSUES);

    const messages = warnSpy.mock.calls.map(call => String(call[0]));
    expect(messages.some(m => m.includes('falhou nas 2 tentativas'))).toBe(false);
    expect(messages.some(m => m.includes('tentativa 1 falhou (erro de rede/timeout)'))).toBe(true);

    warnSpy.mockRestore();
  });

  it('caso positivo: resposta válida na 1ª tentativa retorna o artigo revisado', async () => {
    const revised = { ...ARTICLE, content: 'Conteúdo revisado.' };
    createMock.mockResolvedValueOnce({ choices: [{ message: { content: JSON.stringify(revised) } }] });

    const result = await regenerateWithFeedback(ARTICLE, ISSUES);

    expect(result).toEqual(revised);
    expect(createMock).toHaveBeenCalledTimes(1);
    expect(createMock).toHaveBeenCalledWith(expect.objectContaining({ user: 'coesasolar/blog/regenerate-feedback' }));
  });

  it('JSON inválido na 1ª tentativa, válido na 2ª: retenta e retorna o revisado', async () => {
    const revised = { ...ARTICLE, content: 'Conteúdo revisado na 2ª tentativa.' };
    createMock
      .mockResolvedValueOnce({ choices: [{ message: { content: 'isto não é JSON' } }] })
      .mockResolvedValueOnce({ choices: [{ message: { content: JSON.stringify(revised) } }] });

    const result = await regenerateWithFeedback(ARTICLE, ISSUES);

    expect(result).toEqual(revised);
    expect(createMock).toHaveBeenCalledTimes(2);
  });
});

describe('REGRESSÃO: deepseek — parseResponse valida sistematicamente TODOS os REQUIRED_FIELDS de ArticleContent', () => {
  // Causa raiz (rodadas 4 e 5 de revisão adversarial): parseResponse checava campo por
  // campo manualmente (`if (!parsed.title || !parsed.slug || ...)`), um `if` adicionado
  // a cada bug achado — primeiro faltou meta_desc (validateArticle chama
  // metaDesc.length/.trim() sem guard → TypeError cru), depois image_prompt (route.ts
  // interpola em template literals sem `?.` → STRING "undefined, ..." que passa pelo
  // guard `!prompt?.trim()` e dispara uma chamada paga ao gpt-image-1 com prompt lixo).
  // Fix: REQUIRED_FIELDS agora é uma lista central (exportada de deepseek.ts) e o teste
  // roda sobre ELA — se um novo campo obrigatório for adicionado à lista, este bloco
  // ganha cobertura automaticamente, sem precisar de mais um describe manual.
  const COMPLETE_JSON = {
    title: 'Como economizar energia solar',
    slug: 'como-economizar-energia-solar',
    meta_desc: 'Descubra como economizar com energia solar hoje mesmo',
    image_prompt: 'Photorealistic scene of solar panels on a residential roof, no text, 4k',
    content: 'Conteúdo completo do artigo sobre energia solar.',
  };

  it('REQUIRED_FIELDS cobre os 5 campos `string` (sem `?`) de ArticleContent', () => {
    // Trava a lista: se alguém remover um campo daqui sem querer, o teste denuncia.
    // page_title/cover_alt/category ficam de fora de propósito — têm `?` no tipo e
    // `?? null`/`if (x)` no ponto de uso downstream.
    expect(REQUIRED_FIELDS.sort()).toEqual(
      ['title', 'slug', 'meta_desc', 'image_prompt', 'content'].sort(),
    );
  });

  it.each(REQUIRED_FIELDS)(
    'campo obrigatório ausente ("%s"): 1ª tentativa é rejeitada, retenta e aceita a 2ª completa',
    async field => {
      const incomplete: Record<string, string> = { ...COMPLETE_JSON };
      delete incomplete[field];

      createMock
        .mockResolvedValueOnce({ choices: [{ message: { content: JSON.stringify(incomplete) } }] })
        .mockResolvedValueOnce({ choices: [{ message: { content: JSON.stringify(COMPLETE_JSON) } }] });

      const result = await generateArticle('energia solar residencial');

      expect(result).toEqual(COMPLETE_JSON);
      expect(createMock).toHaveBeenCalledTimes(2);
    },
  );

  it.each(REQUIRED_FIELDS)(
    'campo obrigatório vazio ("%s" = ""): tratado como ausente, mesma rejeição',
    async field => {
      const withEmptyField = { ...COMPLETE_JSON, [field]: '' };

      createMock
        .mockResolvedValueOnce({ choices: [{ message: { content: JSON.stringify(withEmptyField) } }] })
        .mockResolvedValueOnce({ choices: [{ message: { content: JSON.stringify(COMPLETE_JSON) } }] });

      const result = await generateArticle('energia solar residencial');

      expect(result).toEqual(COMPLETE_JSON);
      expect(createMock).toHaveBeenCalledTimes(2);
    },
  );

  it.each(REQUIRED_FIELDS)(
    'campo obrigatório ausente ("%s") nas 2 tentativas: lança deepseek_json_parse_failed (nunca devolve artigo incompleto)',
    async field => {
      const incomplete: Record<string, string> = { ...COMPLETE_JSON };
      delete incomplete[field];

      createMock
        .mockResolvedValueOnce({ choices: [{ message: { content: JSON.stringify(incomplete) } }] })
        .mockResolvedValueOnce({ choices: [{ message: { content: JSON.stringify(incomplete) } }] });

      await expect(generateArticle('energia solar residencial')).rejects.toThrow('deepseek_json_parse_failed');
      expect(createMock).toHaveBeenCalledTimes(2);
    },
  );

  it('caso positivo: JSON completo com todos os REQUIRED_FIELDS na 1ª tentativa é aceito direto', async () => {
    createMock.mockResolvedValueOnce({ choices: [{ message: { content: JSON.stringify(COMPLETE_JSON) } }] });

    const result = await generateArticle('energia solar residencial');

    expect(result).toEqual(COMPLETE_JSON);
    expect(createMock).toHaveBeenCalledTimes(1);
  });
});

describe('REGRESSÃO: deepseek — chamadas usam um model id ativo na DeepSeek, nunca o legado desativado', () => {
  // Causa raiz (rodada 6): a DeepSeek desativou os model ids 'deepseek-chat' e
  // 'deepseek-reasoner' em 2026-07-24 (anunciado 2026-04-24), substituídos por
  // 'deepseek-v4-flash' (não-thinking, mesma faixa de custo do antigo 'deepseek-chat')
  // e 'deepseek-v4-pro' (thinking, 3x o custo). generateArticle e askDeepseek (usado por
  // regenerateWithFeedback/generateArticleOutline/generateArticleFromOutline) ainda
  // chamavam com 'deepseek-chat' — desde a desativação, TODA chamada falha no provider,
  // quebrando a geração de artigo em produção sem nenhum sinal além do erro de rede.
  // Trava aqui: nunca o id legado, e usa o id de custo equivalente (flash, não pro).
  it('generateArticle chama o modelo DeepSeek exato via OpenRouter', async () => {
    createMock.mockResolvedValueOnce({ choices: [{ message: { content: JSON.stringify(ARTICLE) } }] });

    await generateArticle('energia solar residencial');

    expect(createMock).toHaveBeenCalledTimes(1);
    const callArgs = createMock.mock.calls[0][0];
    expect(callArgs.model).toBe('deepseek/deepseek-v4-flash-0731');
    expect(callArgs.model).not.toBe('deepseek-chat');
  });

  it('regenerateWithFeedback chama o modelo DeepSeek exato via OpenRouter', async () => {
    createMock.mockResolvedValueOnce({ choices: [{ message: { content: JSON.stringify(ARTICLE) } }] });

    await regenerateWithFeedback(ARTICLE, ISSUES);

    expect(createMock).toHaveBeenCalledTimes(1);
    const callArgs = createMock.mock.calls[0][0];
    expect(callArgs.model).toBe('deepseek/deepseek-v4-flash-0731');
    expect(callArgs.model).not.toBe('deepseek-chat');
  });
});

describe('REGRESSÃO checklist 25/08/2026: estrutura precisa de 7-9 seções e 7 FAQs (padrão cfgauss)', () => {
  const ESTRUTURA_VALIDA = {
    title: 'Como Escolher Placa Solar em 2026',
    page_title: 'Como Escolher Placa Solar 2026',
    slug: 'como-escolher-placa-solar',
    meta_desc: 'Descubra como escolher a placa solar certa e economize até R$ 400/mês',
    cover_image_prompt: 'Photorealistic solar panels on a Brazilian rooftop, no text',
    cover_alt: 'Placas solares em telhado residencial',
    category: 'guias',
    sections: Array.from({ length: 7 }, (_, i) => ({
      h2: `Seção ${i + 1}`,
      content_brief: 'Instrução de 150-200 palavras para o redator.',
      word_target: 650,
      image_prompt: 'Photorealistic detail shot, no text',
    })),
    faq: Array.from({ length: 7 }, (_, i) => ({ question: `Pergunta ${i + 1}?`, answer: VALID_FAQ_ANSWER })),
    summary_bullets: ['Bullet 1', 'Bullet 2', 'Bullet 3'],
  };

  it('estrutura com 7 seções e 7 FAQ é válida', () => {
    expect(isValidStructure(ESTRUTURA_VALIDA, 'placa solar')).toBe(true);
  });
  it('estrutura com 3 seções é inválida (mínimo 7)', () => {
    expect(isValidStructure({ ...ESTRUTURA_VALIDA, sections: ESTRUTURA_VALIDA.sections.slice(0, 3) }, 'placa solar')).toBe(false);
  });
  it('estrutura cuja soma dos alvos fica abaixo de 4.050 palavras é inválida', () => {
    const sections = ESTRUTURA_VALIDA.sections.map(section => ({ ...section, word_target: 500 }));
    expect(isValidStructure({ ...ESTRUTURA_VALIDA, sections }, 'placa solar')).toBe(false);
  });
  it('estrutura com 4.050 palavras-alvo é aceita na fronteira de -10%; 4.049 é rejeitada', () => {
    const atBoundary = ESTRUTURA_VALIDA.sections.map((section, i) => ({ ...section, word_target: i === 0 ? 450 : 600 }));
    const belowBoundary = atBoundary.map((section, i) => ({ ...section, word_target: i === 0 ? 449 : section.word_target }));
    expect(isValidStructure({ ...ESTRUTURA_VALIDA, sections: atBoundary }, 'placa solar')).toBe(true);
    expect(isValidStructure({ ...ESTRUTURA_VALIDA, sections: belowBoundary }, 'placa solar')).toBe(false);
  });
  it('estrutura com 10 seções é inválida (máximo 9)', () => {
    const extra = [...ESTRUTURA_VALIDA.sections, ESTRUTURA_VALIDA.sections[0]!, ESTRUTURA_VALIDA.sections[0]!, ESTRUTURA_VALIDA.sections[0]!];
    expect(isValidStructure({ ...ESTRUTURA_VALIDA, sections: extra }, 'placa solar')).toBe(false);
  });
  it('estrutura com 5 perguntas de FAQ é inválida (exatas 7)', () => {
    expect(isValidStructure({ ...ESTRUTURA_VALIDA, faq: ESTRUTURA_VALIDA.faq.slice(0, 5) }, 'placa solar')).toBe(false);
  });

  // REGRESSÃO 17/09/2026 (achado real em produção, artigo 02630ebf publicado 16/09 às 09:14):
  // STRUCTURE_SYSTEM_PROMPT pedia respostas de FAQ "CURTAS (20-40 palavras)" — herdado por
  // engano do padrão de content_brief das seções, que É só um brief expandido depois por
  // writeSection. O FAQ não tem essa segunda etapa: o `answer` da estrutura É o texto final
  // publicado. Resultado real: as 7 respostas do artigo saíram com 33-37 palavras, longe do
  // contrato documentado (100-150). isValidStructure/describeStructureInvalidity agora barram
  // isso na origem, antes de qualquer chamada de escrita de seção.
  it('estrutura com resposta de FAQ abaixo de 100 palavras é inválida', () => {
    const faqCurta = [
      { question: ESTRUTURA_VALIDA.faq[0]!.question, answer: 'Resposta curta de poucas palavras, bem abaixo do piso exigido pelo contrato.' },
      ...ESTRUTURA_VALIDA.faq.slice(1),
    ];
    expect(isValidStructure({ ...ESTRUTURA_VALIDA, faq: faqCurta }, 'placa solar')).toBe(false);
  });
  it('estrutura com resposta de FAQ acima de 150 palavras é inválida', () => {
    const faqLonga = [
      { question: ESTRUTURA_VALIDA.faq[0]!.question, answer: `${VALID_FAQ_ANSWER} ${VALID_FAQ_ANSWER}` },
      ...ESTRUTURA_VALIDA.faq.slice(1),
    ];
    expect(isValidStructure({ ...ESTRUTURA_VALIDA, faq: faqLonga }, 'placa solar')).toBe(false);
  });
  it('estrutura com resposta de FAQ nas fronteiras exatas de 100 e 150 palavras é válida', () => {
    const palavra = (n: number) => Array.from({ length: n }, () => 'palavra').join(' ');
    const faq100 = [
      { question: ESTRUTURA_VALIDA.faq[0]!.question, answer: palavra(FAQ_ANSWER_MIN_WORDS) },
      ...ESTRUTURA_VALIDA.faq.slice(1),
    ];
    const faq150 = [
      { question: ESTRUTURA_VALIDA.faq[0]!.question, answer: palavra(FAQ_ANSWER_MAX_WORDS) },
      ...ESTRUTURA_VALIDA.faq.slice(1),
    ];
    expect(isValidStructure({ ...ESTRUTURA_VALIDA, faq: faq100 }, 'placa solar')).toBe(true);
    expect(isValidStructure({ ...ESTRUTURA_VALIDA, faq: faq150 }, 'placa solar')).toBe(true);
  });
  it('describeStructureInvalidity: resposta de FAQ curta aponta a seção e a contagem de palavras', () => {
    const faqCurta = [
      { question: ESTRUTURA_VALIDA.faq[0]!.question, answer: 'Resposta muito curta.' },
      ...ESTRUTURA_VALIDA.faq.slice(1),
    ];
    const reasons = describeStructureInvalidity({ ...ESTRUTURA_VALIDA, faq: faqCurta }, 'placa solar');
    expect(reasons).toContain(`faq_0_answer_3_palavras_fora_de_${FAQ_ANSWER_MIN_WORDS}-${FAQ_ANSWER_MAX_WORDS}`);
  });
  it('recupera o título abreviado de uma keyword longa na primeira tentativa', async () => {
    const keyword = 'como comparar planos de energia solar para pequenos bares';
    createMock.mockResolvedValueOnce({ choices: [{ message: {
      content: JSON.stringify({ ...ESTRUTURA_VALIDA, title: 'Como comparar planos de energia solar' }),
    } }] });

    await expect(generateArticleStructure(keyword)).resolves.toMatchObject({
      title: 'Como comparar planos de energia solar para pequenos bares',
    });
    expect(createMock).toHaveBeenCalledTimes(1);
  });

  it('não substitui o título por uma keyword com promessa proibida', async () => {
    const keyword = 'como contratar energia solar sem fidelidade';
    createMock.mockResolvedValue({ choices: [{ message: {
      content: JSON.stringify({ ...ESTRUTURA_VALIDA, title: 'Como contratar energia solar' }),
    } }] });

    await expect(generateArticleStructure(keyword)).rejects.toThrow('deepseek_structure_failed');
  });

  it('estrutura sem a keyword no título é inválida', () => {
    expect(isValidStructure({ ...ESTRUTURA_VALIDA, title: 'Guia genérico sem o termo' }, 'placa solar')).toBe(false);
  });
  it('parseStructure: JSON malformado devolve null (nunca lança)', () => {
    expect(parseStructure('não é json')).toBeNull();
  });
  it('parseStructure: normaliza as chaves em português observadas no fallback GLM', () => {
    const { title, sections, faq, ...rest } = ESTRUTURA_VALIDA;
    const localizada = {
      ...rest,
      título: title,
      seções: sections,
      faq: faq.map(({ question, answer }) => ({ pergunta: question, resposta: answer })),
    };

    expect(parseStructure(JSON.stringify(localizada))).toEqual(ESTRUTURA_VALIDA);
  });

  // REGRESSÃO 02/09/2026: generateArticleStructure logava só "Estrutura inválida", sem dizer
  // qual regra falhou nem mostrar o texto bruto — impossível diagnosticar em produção se foi
  // content vazio (reasoning_content comendo o teto) ou uma violação de formato específica.
  it('describeStructureInvalidity: estrutura null (JSON.parse falhou) devolve motivo único', () => {
    expect(describeStructureInvalidity(null, 'placa solar')).toEqual(['json_parse_failed_or_null']);
  });
  it('describeStructureInvalidity: estrutura válida não devolve nenhum motivo', () => {
    expect(describeStructureInvalidity(ESTRUTURA_VALIDA, 'placa solar')).toEqual([]);
  });
  it('describeStructureInvalidity: título sem a keyword aponta o motivo exato', () => {
    expect(describeStructureInvalidity({ ...ESTRUTURA_VALIDA, title: 'Guia genérico' }, 'placa solar')).toContain('title_sem_keyword');
  });
  it('describeStructureInvalidity: poucas seções aponta contagem e faixa esperada', () => {
    const reasons = describeStructureInvalidity({ ...ESTRUTURA_VALIDA, sections: ESTRUTURA_VALIDA.sections.slice(0, 3) }, 'placa solar');
    expect(reasons).toContain('sections_count_3_fora_de_7-9');
  });
  it('describeStructureInvalidity: soma de word_target abaixo do piso aponta o total', () => {
    const sections = ESTRUTURA_VALIDA.sections.map(section => ({ ...section, word_target: 500 }));
    const reasons = describeStructureInvalidity({ ...ESTRUTURA_VALIDA, sections }, 'placa solar');
    expect(reasons).toContain('soma_word_target_3500_abaixo_de_4050');
  });
  it('describeStructureInvalidity: FAQ com contagem errada aponta o número recebido', () => {
    const reasons = describeStructureInvalidity({ ...ESTRUTURA_VALIDA, faq: ESTRUTURA_VALIDA.faq.slice(0, 5) }, 'placa solar');
    expect(reasons).toContain('faq_count_5_diferente_de_7');
  });
});

describe('REGRESSÃO checklist 25/08/2026: writeSection nunca depende do default de max_tokens da API', () => {
  it('max_tokens é explícito e proporcional ao word_target', async () => {
    createMock.mockResolvedValueOnce({ choices: [{ message: { content: VALID_SECTION_BODY } }] });
    await writeSection('placa solar', { h2: 'X', content_brief: 'brief', word_target: 600, image_prompt: 'p' }, 0, 8);
    const args = createMock.mock.calls[0][0];
    expect(args.max_tokens).toBeGreaterThanOrEqual(1200); // ~2 tokens/palavra PT-BR de folga
    expect(args.model).toBe('deepseek/deepseek-v4-flash-0731');
  });

  it('REGRESSÃO 25/08/2026 (achado E2E: 1 de 8 seções voltou vazia em produção): retenta 1x se vier vazio', async () => {
    createMock
      .mockResolvedValueOnce({ choices: [{ message: { content: '' } }] })
      .mockResolvedValueOnce({ choices: [{ message: { content: VALID_SECTION_BODY } }] });

    const body = await writeSection('placa solar', { h2: 'X', content_brief: 'brief', word_target: 600, image_prompt: 'p' }, 0, 8);

    expect(body).toBe(VALID_SECTION_BODY);
    expect(createMock).toHaveBeenCalledTimes(2);
  });

  it('REGRESSÃO Sentinel 29/09: vazio em TODAS as tentativas reprova o artigo, nunca publica o content_brief', async () => {
    createMock
      .mockResolvedValueOnce({ choices: [{ message: { content: '' } }] })
      .mockResolvedValueOnce({ choices: [{ message: { content: '' } }] })
      .mockResolvedValueOnce({ choices: [{ message: { content: '' } }] });

    await expect(writeSection('placa solar', { h2: 'X', content_brief: 'Instrução do brief como corpo mínimo.', word_target: 600, image_prompt: 'p' }, 0, 8))
      .rejects.toThrow(/falhou após 3 tentativas.*respostas vazias/i);
    expect(createMock).toHaveBeenCalledTimes(3);
  });

  // REGRESSÃO 14/09/2026 (achado real em produção): as 2 tentativas antigas (1x PRIMARY, 1x
  // FALLBACK) vieram AMBAS vazias pra mesma seção — HTTP 200 nas duas, sem exceção — e a
  // seção caiu no content_brief cru, derrubando o artigo do dia abaixo do piso de palavras.
  // writeSection ganhou uma 3ª tentativa, alternando PRIMARY/FALLBACK/PRIMARY (preserva o
  // "troca de provedor a cada falha" já testado acima) — este teste trava que ela existe e
  // recupera o corpo real em vez de desistir cedo demais.
  it('REGRESSÃO 14/09/2026: 3ª tentativa recupera quando as 2 primeiras vêm vazias', async () => {
    createMock
      .mockResolvedValueOnce({ choices: [{ message: { content: '' } }] })
      .mockResolvedValueOnce({ choices: [{ message: { content: '' } }] })
      .mockResolvedValueOnce({ choices: [{ message: { content: VALID_SECTION_BODY } }] });

    const body = await writeSection('placa solar', { h2: 'X', content_brief: 'brief', word_target: 600, image_prompt: 'p' }, 0, 8);

    expect(body).toBe(VALID_SECTION_BODY);
    expect(createMock).toHaveBeenCalledTimes(3);
    expect(createMock.mock.calls[0][0].model).toBe('deepseek/deepseek-v4-flash-0731');
    expect(createMock.mock.calls[1][0].model).toBe('z-ai/glm-5.3-flash');
    expect(createMock.mock.calls[2][0].model).toBe('deepseek/deepseek-v4-flash-0731');
    expect(createMock.mock.calls[0][0].reasoning_effort).toBe('none');
    expect(createMock.mock.calls[1][0].reasoning_effort).toBe('minimal');
    expect(createMock.mock.calls[2][0].reasoning_effort).toBe('none');
  });

  it('REGRESSÃO 11/09/2026: timeout troca de provedor sem retry interno do SDK', async () => {
    createMock
      .mockRejectedValueOnce(new Error('Request timed out.'))
      .mockResolvedValueOnce({ choices: [{ message: { content: VALID_SECTION_BODY } }] });

    const body = await writeSection('placa solar', { h2: 'X', content_brief: 'brief', word_target: 600, image_prompt: 'p' }, 0, 8);

    expect(body).toBe(VALID_SECTION_BODY);
    expect(createMock.mock.calls[1][0].model).toBe('z-ai/glm-5.3-flash');
    expect(openAiOptions.at(-1)).toMatchObject({ timeout: 90_000, maxRetries: 0 });
  });

  // REGRESSÃO 18/09/2026 (cs.22, ig-sentinel — artigo 6876c0fe publicado 17/09 09:03, 8 seções
  // mas pelo menos uma fora de 400-700 palavras): antes deste fix, qualquer texto NÃO-VAZIO
  // era aceito sem checar a contagem real — só "vazio" disparava retry. word_target é uma
  // instrução pro modelo ("escreva naturalmente"), nunca uma garantia.
  it('REGRESSÃO 18/09/2026 (cs.22): texto curto demais (não vazio) dispara retry, não é aceito de cara', async () => {
    const curto = 'Texto real, mas bem mais curto do que os 400 a 700 esperados pra seção.'; // ~13 palavras
    createMock
      .mockResolvedValueOnce({ choices: [{ message: { content: curto } }] })
      .mockResolvedValueOnce({ choices: [{ message: { content: VALID_SECTION_BODY } }] });

    const body = await writeSection('placa solar', { h2: 'X', content_brief: 'brief', word_target: 600, image_prompt: 'p' }, 0, 8);

    expect(body).toBe(VALID_SECTION_BODY);
    expect(createMock).toHaveBeenCalledTimes(2);
  });

  it('REGRESSÃO 18/09/2026 (cs.22): texto longo demais (>700 palavras) também dispara retry', async () => {
    const longo = Array.from({ length: 750 }, () => 'palavra').join(' ');
    createMock
      .mockResolvedValueOnce({ choices: [{ message: { content: longo } }] })
      .mockResolvedValueOnce({ choices: [{ message: { content: VALID_SECTION_BODY } }] });

    const body = await writeSection('placa solar', { h2: 'X', content_brief: 'brief', word_target: 600, image_prompt: 'p' }, 0, 8);

    expect(body).toBe(VALID_SECTION_BODY);
    expect(createMock).toHaveBeenCalledTimes(2);
  });

  it('REGRESSÃO 18/09/2026 (cs.22): o retry ganha uma dica com a contagem da tentativa anterior, não repete o prompt cego', async () => {
    const curto = 'Texto real, mas bem mais curto do que os 400 a 700 esperados pra seção.';
    createMock
      .mockResolvedValueOnce({ choices: [{ message: { content: curto } }] })
      .mockResolvedValueOnce({ choices: [{ message: { content: VALID_SECTION_BODY } }] });

    await writeSection('placa solar', { h2: 'X', content_brief: 'brief', word_target: 600, image_prompt: 'p' }, 0, 8);

    const secondCallUser = createMock.mock.calls[1][0].messages[1].content as string;
    expect(secondCallUser).toContain('curta demais');
    expect(secondCallUser).toMatch(/\b15\b/); // conta real da tentativa anterior
  });

  // REGRESSÃO Sentinel 29/09 (cs.22): aceitar a "mais próxima" ainda publica conteúdo que o
  // próprio produtor sabe estar fora do contrato. Depois dos retries, o artigo deve falhar.
  it('REGRESSÃO Sentinel 29/09 (cs.22): 3 tentativas fora da faixa reprovam o artigo', async () => {
    const curtissimo = Array.from({ length: 50 }, () => 'palavra').join(' '); // longe do meio (550)
    const maisProxima = Array.from({ length: 350 }, () => 'palavra').join(' '); // ainda inválida
    const longuissimo = Array.from({ length: 950 }, () => 'palavra').join(' '); // longe do meio
    createMock
      .mockResolvedValueOnce({ choices: [{ message: { content: curtissimo } }] })
      .mockResolvedValueOnce({ choices: [{ message: { content: maisProxima } }] })
      .mockResolvedValueOnce({ choices: [{ message: { content: longuissimo } }] });

    await expect(writeSection('placa solar', { h2: 'X', content_brief: 'Instrução do brief como corpo mínimo.', word_target: 600, image_prompt: 'p' }, 0, 8))
      .rejects.toThrow(/350 palavras na melhor tentativa.*esperado 400-700/i);
  });

  it('REGRESSÃO 18/09/2026: SECTION_WORD_MIN/MAX batem com o contrato do checklist (400-700)', () => {
    expect(SECTION_WORD_MIN).toBe(400);
    expect(SECTION_WORD_MAX).toBe(700);
  });
});

describe('REGRESSÃO 25/08/2026 (lapidação Task 6): generateArticleStructure nunca depende do default de max_tokens da API', () => {
  const ESTRUTURA_VALIDA_MAXTOKENS = {
    title: 'Como Escolher Placa Solar',
    page_title: 'Como Escolher Placa Solar',
    slug: 'como-escolher-placa-solar',
    meta_desc: 'meta',
    cover_image_prompt: 'cover',
    cover_alt: 'alt',
    category: 'guias',
    sections: Array.from({ length: 7 }, (_, i) => ({
      h2: `Seção ${i + 1}`, content_brief: 'brief', word_target: 650, image_prompt: 'p',
    })),
    faq: Array.from({ length: 7 }, (_, i) => ({ question: `P${i}?`, answer: VALID_FAQ_ANSWER })),
    summary_bullets: ['B1', 'B2', 'B3'],
  };

  it('max_tokens é explícito (9 seções + 7 FAQs correm o mesmo risco de truncamento que writeSection evita)', async () => {
    createMock.mockResolvedValueOnce({
      choices: [{ message: { content: JSON.stringify(ESTRUTURA_VALIDA_MAXTOKENS) } }],
    });

    await generateArticleStructure('placa solar');

    const args = createMock.mock.calls[0][0];
    expect(args.max_tokens).toBeGreaterThanOrEqual(4000); // generoso o bastante pra 9 seções + FAQ-7
    expect(args.model).toBe('deepseek/deepseek-v4-flash-0731');
    expect(args.response_format).toEqual({ type: 'json_object' });
    expect(args.reasoning_effort).toBe('none');
  });

  it('finish_reason=length fica explícito no log antes de lançar structure_failed', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    createMock.mockResolvedValue({
      choices: [{ finish_reason: 'length', message: { content: '{"sections":[' } }],
    });

    await expect(generateArticleStructure('placa solar')).rejects.toThrow('deepseek_structure_failed');
    expect(warnSpy.mock.calls.some((call) => String(call[0]).includes('truncada por max_tokens'))).toBe(true);
    warnSpy.mockRestore();
  });
});

describe('REGRESSÃO checklist 25/08/2026: montagem por seções (generateArticleWithSections)', () => {
  const ESTRUTURA_MONTAGEM = {
    title: 'Como Escolher Placa Solar em 2026',
    page_title: 'Como Escolher Placa Solar 2026',
    slug: 'como-escolher-placa-solar',
    meta_desc: 'Descubra como escolher a placa solar certa e economize até R$ 400/mês',
    cover_image_prompt: 'Photorealistic solar panels on a Brazilian rooftop, no text',
    cover_alt: 'Placas solares em telhado residencial',
    category: 'guias',
    sections: Array.from({ length: 7 }, (_, i) => ({
      h2: `Seção ${i + 1}`,
      content_brief: 'Instrução de 150-200 palavras para o redator.',
      word_target: 650,
      image_prompt: 'Photorealistic detail shot, no text',
    })),
    faq: Array.from({ length: 7 }, (_, i) => ({ question: `Pergunta ${i + 1}?`, answer: VALID_FAQ_ANSWER })),
    summary_bullets: ['Bullet 1', 'Bullet 2', 'Bullet 3'],
  };

  it('artigo montado tem 1 slot de imagem por seção + FAQ com 7 blocos', async () => {
    createMock
      .mockResolvedValueOnce({ choices: [{ message: { content: JSON.stringify(ESTRUTURA_MONTAGEM) } }] })
      .mockResolvedValue({ choices: [{ message: { content: VALID_SECTION_BODY } }] });

    const article = await generateArticleWithSections('placa solar');

    const slotCount = (article.content.match(/<!-- IMG_SLOT:\d+ -->/g) ?? []).length;
    expect(slotCount).toBe(ESTRUTURA_MONTAGEM.sections.length);
    expect(article.sectionImagePrompts).toHaveLength(ESTRUTURA_MONTAGEM.sections.length);
    expect(article.image_prompt).toBe(ESTRUTURA_MONTAGEM.cover_image_prompt);
    expect(article.content).toContain('## ' + ESTRUTURA_MONTAGEM.sections[0]!.h2);
    expect(article.content).toContain('## Perguntas Frequentes');
    expect((article.content.match(/^### /gm) ?? []).length).toBe(7);
  });

  it('REGRESSÃO 25/08/2026 (achado E2E): monta o H2 "Em resumo" com ≥3 bullets ANTES do FAQ — validateArticle exige isso e o motor por seções não gerava', async () => {
    createMock
      .mockResolvedValueOnce({ choices: [{ message: { content: JSON.stringify(ESTRUTURA_MONTAGEM) } }] })
      .mockResolvedValue({ choices: [{ message: { content: VALID_SECTION_BODY } }] });

    const article = await generateArticleWithSections('placa solar');

    expect(article.content).toContain('## Em resumo');
    const bulletCount = (article.content.match(/^- /gm) ?? []).length;
    expect(bulletCount).toBeGreaterThanOrEqual(3);
    expect(article.content.indexOf('## Em resumo')).toBeLessThan(article.content.indexOf('## Perguntas Frequentes'));
  });

  it('REGRESSÃO 29/09/2026: seção inválida após os retries aborta o artigo em vez de publicar o content_brief', async () => {
    createMock
      .mockResolvedValueOnce({ choices: [{ message: { content: JSON.stringify(ESTRUTURA_MONTAGEM) } }] })
      .mockResolvedValue({ choices: [{ message: { content: 'brief curto' } }] });

    await expect(generateArticleWithSections('placa solar'))
      .rejects.toThrow(/falhou após 3 tentativas.*esperado 400-700/i);
  });

  it('injectSectionImages: slot sem imagem correspondente (upload falhou) é removido, nunca publica placeholder cru', () => {
    const content = 'texto\n<!-- IMG_SLOT:0 -->\nmais texto\n<!-- IMG_SLOT:1 -->';
    const out = injectSectionImages(content, [{ url: 'https://x/a.webp', alt: 'a' }, null]);
    expect(out).toContain('![a](https://x/a.webp)');
    expect(out).not.toContain('IMG_SLOT');
  });
});

describe('REGRESSÃO 26/08/2026: seções não somam lotes sequenciais até o timeout da Vercel', () => {
  it('dispara todas as seções no mesmo Promise.all', async () => {
    const source = await import('node:fs/promises').then(fs =>
      fs.readFile(`${process.cwd()}/src/lib/blog/deepseek.ts`, 'utf8')
    );
    expect(source).toContain('structure.sections.map((section, index)');
    expect(source).not.toContain('i += 3');
  });
});

describe('REGRESSÃO checklist 25/08/2026: regenerateSectionsWithFeedback só reescreve seção com issue', () => {
  beforeEach(() => createMock.mockReset());

  const ESTRUTURA_3_SECOES = {
    title: 'Financiamento Solar 2026',
    page_title: 'Financiamento Solar',
    slug: 'financiamento-solar',
    meta_desc: 'meta',
    cover_image_prompt: 'cover',
    cover_alt: 'alt',
    category: 'guias',
    sections: [
      { h2: 'Seção 1', content_brief: 'brief 1', word_target: 400, image_prompt: 'p1' },
      { h2: 'Seção 2', content_brief: 'brief 2', word_target: 400, image_prompt: 'p2' },
      { h2: 'Seção 3', content_brief: 'brief 3', word_target: 400, image_prompt: 'p3' },
    ],
    faq: [],
    summary_bullets: ['Bullet 1', 'Bullet 2', 'Bullet 3'],
  };
  const BODIES_ATUAIS = ['Corpo original 1', 'Corpo original 2', 'Corpo original 3'];

  it('reescreve só a seção citada na issue, mantém as outras intactas', async () => {
    createMock.mockResolvedValueOnce({ choices: [{ message: { content: VALID_SECTION_BODY } }] });

    const novos = await regenerateSectionsWithFeedback('financiamento solar', ESTRUTURA_3_SECOES, BODIES_ATUAIS, [
      { severity: 'P1', category: 'seo', section: 'Seção 2', problem: 'fraco', fix_instruction: 'aprofundar' },
    ]);

    expect(novos[0]).toBe('Corpo original 1');
    expect(novos[1]).toBe(VALID_SECTION_BODY);
    expect(novos[2]).toBe('Corpo original 3');
    expect(createMock).toHaveBeenCalledTimes(1);
  });

  it('issue sem seção correspondente na estrutura: no-op, nunca chama a API', async () => {
    const novos = await regenerateSectionsWithFeedback('financiamento solar', ESTRUTURA_3_SECOES, BODIES_ATUAIS, [
      { severity: 'P1', category: 'seo', section: 'Seção inexistente', problem: 'x', fix_instruction: 'y' },
    ]);

    expect(novos).toBe(BODIES_ATUAIS);
    expect(createMock).not.toHaveBeenCalled();
  });

  it('regeneração da seção falha (erro de rede): mantém o corpo anterior daquela seção, não quebra', async () => {
    createMock.mockRejectedValueOnce(new Error('timeout'));

    const novos = await regenerateSectionsWithFeedback('financiamento solar', ESTRUTURA_3_SECOES, BODIES_ATUAIS, [
      { severity: 'P1', category: 'seo', section: 'Seção 1', problem: 'fraco', fix_instruction: 'aprofundar' },
    ]);

    expect(novos[0]).toBe('Corpo original 1'); // writeSection lança, catch mantém o anterior
    expect(novos[1]).toBe('Corpo original 2');
    expect(novos[2]).toBe('Corpo original 3');
  });
});

describe('REGRESSÃO checklist 25/08/2026: assembleArticleMarkdown é reusada por generateArticleWithSections e pelo re-montador do gate', () => {
  it('mesma saída para as mesmas structure+bodies (determinístico, sem chamada de rede)', () => {
    const structure = {
      title: 't', page_title: 't', slug: 's', meta_desc: 'm', cover_image_prompt: 'c',
      cover_alt: 'a', category: 'cat',
      sections: [{ h2: 'H2 único', content_brief: 'b', word_target: 100, image_prompt: 'p' }],
      faq: [{ question: 'Pergunta?', answer: VALID_FAQ_ANSWER }],
      summary_bullets: ['Bullet 1', 'Bullet 2', 'Bullet 3'],
    };
    const md1 = assembleArticleMarkdown(structure, ['corpo']);
    const md2 = assembleArticleMarkdown(structure, ['corpo']);
    expect(md1).toBe(md2);
    expect(md1).toContain('<!-- IMG_SLOT:0 -->');
    expect(md1).toContain('## Perguntas Frequentes');
  });
});

describe('REGRESSÃO 16/09/2026 (achado real em produção, artigo 712bbe6b — 16 H2s publicados contra o contrato de 7-9): demoteStrayH2HeadingsInBody', () => {
  it('rebaixa "## " solto no corpo pra "### " (sub-tema não pode virar seção nova)', () => {
    const body = 'Parágrafo normal.\n\n## Sub-tema que o modelo decidiu abrir\n\nMais texto.';
    expect(demoteStrayH2HeadingsInBody(body)).toBe(
      'Parágrafo normal.\n\n### Sub-tema que o modelo decidiu abrir\n\nMais texto.',
    );
  });

  it('nunca toca em H3/H4 já corretos (### e ####), só em H2 exato', () => {
    const body = '### Já é H3\n\n#### Já é H4\n\nTexto.';
    expect(demoteStrayH2HeadingsInBody(body)).toBe(body);
  });

  it('corpo sem heading nenhum passa inalterado', () => {
    const body = 'Só prosa, sem headings.';
    expect(demoteStrayH2HeadingsInBody(body)).toBe(body);
  });

  it('assembleArticleMarkdown nunca deixa passar H2 extra vindo do corpo de uma seção', () => {
    const structure = {
      title: 't', page_title: 't', slug: 's', meta_desc: 'm', cover_image_prompt: 'c',
      cover_alt: 'a', category: 'cat',
      sections: [{ h2: 'Diferença entre A e B', content_brief: 'b', word_target: 100, image_prompt: 'p' }],
      faq: [{ question: 'Pergunta?', answer: VALID_FAQ_ANSWER }],
      summary_bullets: ['Bullet 1', 'Bullet 2', 'Bullet 3'],
    };
    const bodyComH2Solto = 'Intro.\n\n## O custo inicial é a maior diferença\n\nDetalhe.';
    const md = assembleArticleMarkdown(structure, [bodyComH2Solto]);
    const h2Count = (md.match(/^##(?!#)\s/gm) ?? []).length;
    // Só os H2 estruturais: a seção real ("Diferença entre A e B"), "Em resumo" e "Perguntas Frequentes".
    expect(h2Count).toBe(3);
    expect(md).toContain('### O custo inicial é a maior diferença');
  });
});

describe('REGRESSÃO 25/08/2026 (achado E2E): enrichSectionBriefs injeta obrigações editoriais sem chamada de rede', () => {
  const SECOES_7 = Array.from({ length: 7 }, (_, i) => ({
    h2: `Seção ${i + 1}`, content_brief: `brief ${i + 1}`, word_target: 650, image_prompt: 'p',
  }));
  const LINKS = [{ label: 'Guia de instalação', url: '/blog/guia-instalacao' }];

  it('seção 0 ganha instrução de abrir com a keyword na 1ª frase', () => {
    const out = enrichSectionBriefs(SECOES_7, 'placa solar', LINKS);
    expect(out[0]!.content_brief).toContain('Abra a primeira frase já citando "placa solar"');
  });

  it('última seção ganha CTA de fechamento', () => {
    const out = enrichSectionBriefs(SECOES_7, 'placa solar', LINKS);
    expect(out[out.length - 1]!.content_brief).toContain('Feche com CTA explícito');
  });

  it('link interno só é injetado quando internalLinks não está vazio', () => {
    const comLink = enrichSectionBriefs(SECOES_7, 'placa solar', LINKS);
    const semLink = enrichSectionBriefs(SECOES_7, 'placa solar', []);
    expect(comLink[1]!.content_brief).toContain('/blog/guia-instalacao');
    expect(semLink.some(s => s.content_brief.includes('link interno'))).toBe(false);
  });

  it('link externo e citação são injetados em seções distintas do link interno e do CTA', () => {
    const out = enrichSectionBriefs(SECOES_7, 'placa solar', LINKS);
    expect(out[2]!.content_brief).toContain('link externo real');
    expect(out[3]!.content_brief).toContain('citação em blockquote');
  });

  it('lista vazia de seções: no-op, nunca lança', () => {
    expect(enrichSectionBriefs([], 'placa solar', LINKS)).toEqual([]);
  });

  it('não muta o array/objetos originais (cópia defensiva)', () => {
    const original = JSON.parse(JSON.stringify(SECOES_7));
    enrichSectionBriefs(SECOES_7, 'placa solar', LINKS);
    expect(SECOES_7).toEqual(original);
  });
});

describe('REGRESSÃO 25/08/2026 (achado E2E): fixSimpleValidationIssues corrige sem chamar o LLM de novo', () => {
  const ARTICLE_BASE = {
    title: 'Como Escolher Placa Solar',
    slug: 'como-escolher-placa-solar',
    meta_desc: 'Guia completo com critérios práticos para escolher',
    image_prompt: 'p',
    cover_alt: 'Painel solar instalado em telhado residencial',
    content: 'conteúdo',
  };

  it('meta_keyword: prepend a keyword quando ausente da meta_desc', () => {
    const fixed = fixSimpleValidationIssues(ARTICLE_BASE, 'placa solar', ['meta_keyword']);
    expect(fixed.meta_desc.toLowerCase()).toContain('placa solar');
    expect(fixed.meta_desc.length).toBeLessThanOrEqual(155);
  });

  it('cover_alt_keyword: acrescenta a keyword quando ausente do alt da capa', () => {
    const fixed = fixSimpleValidationIssues(ARTICLE_BASE, 'placa solar', ['cover_alt_keyword']);
    expect(fixed.cover_alt!.toLowerCase()).toContain('placa solar');
  });

  it('issue não coberta (ex.: citation_blocks): não mexe no artigo, nunca inventa conteúdo', () => {
    const fixed = fixSimpleValidationIssues(ARTICLE_BASE, 'placa solar', ['citation_blocks']);
    expect(fixed).toEqual(ARTICLE_BASE);
  });

  it('campo já correto: no-op, não duplica a keyword', () => {
    const jaCorreto = { ...ARTICLE_BASE, meta_desc: 'Placa solar: guia completo com critérios' };
    const fixed = fixSimpleValidationIssues(jaCorreto, 'placa solar', ['meta_keyword']);
    expect(fixed.meta_desc).toBe(jaCorreto.meta_desc); // já continha, condição não dispara
  });

  it('meta_desc muito longa após o fix é truncada em 155 chars', () => {
    const longa = { ...ARTICLE_BASE, meta_desc: 'x'.repeat(150) };
    const fixed = fixSimpleValidationIssues(longa, 'financiamento de energia solar residencial', ['meta_keyword']);
    expect(fixed.meta_desc.length).toBeLessThanOrEqual(155);
  });

  it('title_length: encurta no limite de palavra sem cortar a keyword inicial', () => {
    const fixed = fixSimpleValidationIssues(
      { ...ARTICLE_BASE, title: 'Energia solar por assinatura para imóveis alugados: economize 20%' },
      'energia solar por assinatura para imóveis alugados',
      ['title_length'],
    );
    expect(fixed.title).toBe('Energia solar por assinatura para imóveis alugados');
    expect(fixed.title.length).toBeLessThanOrEqual(60);
  });

  it('h2_keyword: inclui a keyword no primeiro H2 editorial', () => {
    const fixed = fixSimpleValidationIssues(
      { ...ARTICLE_BASE, content: '## Como funciona\n\nTexto\n\n## Em resumo\n\n- Item' },
      'energia solar por assinatura',
      ['h2_keyword'],
    );
    expect(fixed.content).toContain('## energia solar por assinatura: Como funciona');
  });
});

describe('REGRESSÃO 26/08/2026: isValidStructure aceita keyword separada por pontuação no título (pipeline preso no seed)', () => {
  const makeEstrutura = (title: string) => ({
    title,
    page_title: title,
    slug: 'geracao-distribuida-compartilhada-vale-a-pena',
    meta_desc: 'meta',
    cover_image_prompt: 'cover',
    cover_alt: 'alt',
    category: 'faq',
    sections: Array.from({ length: 7 }, (_, i) => ({
      h2: `Seção ${i + 1}`,
      content_brief: 'brief',
      word_target: 650,
      image_prompt: 'p',
    })),
    faq: Array.from({ length: 7 }, (_, i) => ({ question: `Pergunta ${i + 1}?`, answer: VALID_FAQ_ANSWER })),
    summary_bullets: ['Bullet 1', 'Bullet 2', 'Bullet 3'],
  });

  it('título com ":" separando a keyword ainda é aceito (pontuação não reprova)', () => {
    const estrutura = makeEstrutura('Geração Distribuída Compartilhada: Vale a Pena? Entenda os Custos');
    expect(isValidStructure(estrutura, 'geração distribuída compartilhada vale a pena')).toBe(true);
  });

  it('título sem a keyword (ordem quebrada) continua reprovado', () => {
    const estrutura = makeEstrutura('Vale a Pena Investir em Geração Compartilhada?');
    expect(isValidStructure(estrutura, 'geração distribuída compartilhada vale a pena')).toBe(false);
  });
});

// REGRESSÃO 02/09/2026 (achado real em produção): mesmo já tolerando pontuação (26/08), a
// comparação por substring contígua ainda reprovava título gramaticalmente correto com
// preposição natural intercalada — "luz EM Minas Gerais" vs keyword "luz Minas Gerais".
describe('REGRESSÃO 02/09/2026: titleContainsKeywordInOrder aceita palavra de ligação natural entre a keyword', () => {
  const makeEstrutura = (title: string) => ({
    title,
    page_title: title,
    slug: 'desconto-conta-de-luz-minas-gerais',
    meta_desc: 'meta',
    cover_image_prompt: 'cover',
    cover_alt: 'alt',
    category: 'faq',
    sections: Array.from({ length: 7 }, (_, i) => ({
      h2: `Seção ${i + 1}`, content_brief: 'brief', word_target: 650, image_prompt: 'p',
    })),
    faq: Array.from({ length: 7 }, (_, i) => ({ question: `Pergunta ${i + 1}?`, answer: VALID_FAQ_ANSWER })),
    summary_bullets: ['Bullet 1', 'Bullet 2', 'Bullet 3'],
  });

  it('achado real: "luz EM Minas Gerais" aceita a keyword "luz Minas Gerais" (preposição natural)', () => {
    expect(titleContainsKeywordInOrder('Desconto na conta de luz em Minas Gerais', 'desconto na conta de luz Minas Gerais')).toBe(true);
    expect(isValidStructure(makeEstrutura('Desconto na conta de luz em Minas Gerais: economize até 30%'), 'desconto na conta de luz Minas Gerais')).toBe(true);
  });

  it('palavra da keyword ausente (não é só preposição extra) continua reprovado', () => {
    expect(titleContainsKeywordInOrder('Desconto na conta de luz', 'desconto na conta de luz Minas Gerais')).toBe(false);
  });

  it('palavras da keyword fora de ordem continuam reprovadas', () => {
    expect(titleContainsKeywordInOrder('Minas Gerais: desconto na conta de luz', 'desconto na conta de luz Minas Gerais')).toBe(false);
  });

  it('keyword vazia sempre aceita (guarda de borda)', () => {
    expect(titleContainsKeywordInOrder('Qualquer título', '')).toBe(true);
  });
});

describe('REGRESSÃO 26/08/2026: generateArticleStructure dá feedback à 2ª tentativa em vez de repetir o mesmo prompt', () => {
  const makeEstrutura = (title: string) => ({
    title,
    page_title: title,
    slug: 'geracao-distribuida-compartilhada-vale-a-pena',
    meta_desc: 'meta',
    cover_image_prompt: 'cover',
    cover_alt: 'alt',
    category: 'faq',
    sections: Array.from({ length: 7 }, (_, i) => ({
      h2: `Seção ${i + 1}`,
      content_brief: 'brief',
      word_target: 650,
      image_prompt: 'p',
    })),
    faq: Array.from({ length: 7 }, (_, i) => ({ question: `Pergunta ${i + 1}?`, answer: VALID_FAQ_ANSWER })),
    summary_bullets: ['Bullet 1', 'Bullet 2', 'Bullet 3'],
  });

  it('2ª tentativa recebe instrução com a keyword exata quando a 1ª estrutura é rejeitada', async () => {
    const invalida = makeEstrutura('Vale a Pena Investir em Geração Compartilhada?');
    const valida = makeEstrutura('Geração Distribuída Compartilhada Vale a Pena? Entenda os Custos');
    createMock
      .mockResolvedValueOnce({ choices: [{ message: { content: JSON.stringify(invalida) } }] })
      .mockResolvedValueOnce({ choices: [{ message: { content: JSON.stringify(valida) } }] });

    const result = await generateArticleStructure('geração distribuída compartilhada vale a pena');

    expect(result.title).toBe('Geração Distribuída Compartilhada Vale a Pena? Entenda os Custos');
    expect(createMock).toHaveBeenCalledTimes(2);

    const firstUser = createMock.mock.calls[0][0].messages[1].content;
    const secondUser = createMock.mock.calls[1][0].messages[1].content;
    expect(firstUser).not.toContain('tentativa anterior foi rejeitada');
    expect(secondUser).toContain('tentativa anterior foi rejeitada');
    expect(secondUser).toContain('title_sem_keyword');
    expect(secondUser).toContain('geração distribuída compartilhada vale a pena');
  });

  it('desativa retry interno do SDK porque o loop externo já controla as tentativas', async () => {
    const valida = makeEstrutura('Geração Distribuída Compartilhada Vale a Pena? Entenda os Custos');
    createMock.mockResolvedValueOnce({ choices: [{ message: { content: JSON.stringify(valida) } }] });

    await generateArticleStructure('geração distribuída compartilhada vale a pena');

    expect(openAiOptions.at(-1)).toMatchObject({ timeout: 150_000, maxRetries: 0 });
  });

  it('timeout de estrutura avança no loop externo até o fallback responder', async () => {
    const valida = makeEstrutura('Geração Distribuída Compartilhada Vale a Pena? Entenda os Custos');
    createMock
      .mockRejectedValueOnce(new Error('Request timed out.'))
      .mockRejectedValueOnce(new Error('Request timed out.'))
      .mockResolvedValueOnce({ choices: [{ message: { content: JSON.stringify(valida) } }] });

    await expect(generateArticleStructure('geração distribuída compartilhada vale a pena')).resolves.toEqual(valida);
    expect(createMock).toHaveBeenCalledTimes(3);
    expect(createMock.mock.calls[2][0].model).toBe('z-ai/glm-5.3-flash');
  });
});

// REGRESSÃO 02/09/2026: as 2 primeiras tentativas usavam o MESMO modelo — um dia ruim do
// modelo principal (achado real: reasoning comendo o teto repetidamente) derrubava as 2
// igual. A 3ª tentativa agora troca de modelo (diversifica o risco em vez de repetir a
// mesma aposta).
describe('REGRESSÃO 02/09/2026: generateArticleStructure troca de modelo na 3ª tentativa (fallback)', () => {
  const makeEstrutura = (title: string) => ({
    title,
    page_title: title,
    slug: 'placa-solar',
    meta_desc: 'meta',
    cover_image_prompt: 'cover',
    cover_alt: 'alt',
    category: 'faq',
    sections: Array.from({ length: 7 }, (_, i) => ({
      h2: `Seção ${i + 1}`, content_brief: 'brief', word_target: 650, image_prompt: 'p',
    })),
    faq: Array.from({ length: 7 }, (_, i) => ({ question: `Pergunta ${i + 1}?`, answer: VALID_FAQ_ANSWER })),
    summary_bullets: ['Bullet 1', 'Bullet 2', 'Bullet 3'],
  });

  it('1ª e 2ª tentativa usam o modelo principal; a 3ª usa o fallback', async () => {
    const invalida = makeEstrutura('Guia genérico sem a keyword');
    const valida = makeEstrutura('Placa Solar: Guia Completo 2026');
    createMock
      .mockResolvedValueOnce({ choices: [{ message: { content: JSON.stringify(invalida) } }] })
      .mockResolvedValueOnce({ choices: [{ message: { content: JSON.stringify(invalida) } }] })
      .mockResolvedValueOnce({ choices: [{ message: { content: JSON.stringify(valida) } }] });

    const result = await generateArticleStructure('placa solar');

    expect(result.title).toBe('Placa Solar: Guia Completo 2026');
    expect(createMock).toHaveBeenCalledTimes(3);
    expect(createMock.mock.calls[0][0].model).toBe('deepseek/deepseek-v4-flash-0731');
    expect(createMock.mock.calls[1][0].model).toBe('deepseek/deepseek-v4-flash-0731');
    expect(createMock.mock.calls[2][0].model).toBe('z-ai/glm-5.3-flash');
  });

  it('desativa raciocínio no modelo principal e usa o mínimo obrigatório no fallback', async () => {
    const invalida = makeEstrutura('Guia genérico sem a keyword');
    const valida = makeEstrutura('Placa Solar: Guia Completo 2026');
    createMock
      .mockResolvedValueOnce({ choices: [{ message: { content: JSON.stringify(invalida) } }] })
      .mockResolvedValueOnce({ choices: [{ message: { content: JSON.stringify(invalida) } }] })
      .mockResolvedValueOnce({ choices: [{ message: { content: JSON.stringify(valida) } }] });

    await generateArticleStructure('placa solar');

    expect(createMock.mock.calls[0][0].reasoning_effort).toBe('none');
    expect(createMock.mock.calls[1][0].reasoning_effort).toBe('none');
    expect(createMock.mock.calls[2][0].reasoning_effort).toBe('minimal');
    expect(createMock.mock.calls[2][0].response_format).toEqual({ type: 'json_object' });
  });

  it('todas as 3 tentativas falham (mesmo com fallback): lança deepseek_structure_failed', async () => {
    const invalida = makeEstrutura('Guia genérico sem a keyword');
    createMock.mockResolvedValue({ choices: [{ message: { content: JSON.stringify(invalida) } }] });

    await expect(generateArticleStructure('placa solar')).rejects.toThrow('deepseek_structure_failed');
    expect(createMock).toHaveBeenCalledTimes(3);
  });
});

// REGRESSÃO 08/09/2026 (E2E real em produção — causa raiz de pipeline_deadline_exceeded):
// generateArticleStructure roda até 3 tentativas de até 150s cada sem NENHUMA noção do
// orçamento do pipeline. Log real: tentativa 1 completou em 60s com estrutura inválida
// (4 seções em vez de 7-9), a tentativa 2 começou e o deadline de 270s do pipeline
// estourou por dentro dela. hasBudget interrompe o loop ANTES de uma tentativa que não
// teria tempo de terminar, trocando "estoura o deadline sem diagnóstico" por
// "deepseek_structure_failed" rápido (já tratado pelo caller).
describe('REGRESSÃO 08/09/2026: generateArticleStructure para de tentar quando o orçamento acaba', () => {
  const invalida = {
    title: 'Guia genérico sem a keyword',
    page_title: 'x', slug: 'x', meta_desc: 'x', cover_image_prompt: 'x', cover_alt: 'x', category: 'faq',
    sections: [{ h2: 'Só uma seção', content_brief: 'brief', word_target: 350, image_prompt: 'p' }],
    faq: [{ question: 'Pergunta?', answer: VALID_FAQ_ANSWER }],
    summary_bullets: ['Bullet 1'],
  };

  it('orçamento já esgotado antes da 1ª tentativa: nem chama a API, lança deepseek_structure_failed', async () => {
    const hasBudget = () => false;

    await expect(generateArticleStructure('placa solar', [], null, hasBudget)).rejects.toThrow('deepseek_structure_failed');
    expect(createMock).not.toHaveBeenCalled();
  });

  it('orçamento acaba entre a 1ª e a 2ª tentativa: para em 1 chamada em vez de esgotar as 3', async () => {
    let budgetOk = true;
    const hasBudget = () => budgetOk;
    createMock.mockImplementationOnce(async () => {
      budgetOk = false; // esgota o orçamento durante a 1ª chamada, como no incidente real
      return { choices: [{ message: { content: JSON.stringify(invalida) } }] };
    });

    await expect(generateArticleStructure('placa solar', [], null, hasBudget)).rejects.toThrow('deepseek_structure_failed');
    expect(createMock).toHaveBeenCalledTimes(1); // nunca chega na 2ª/3ª tentativa sem orçamento
  });

  it('caso positivo: orçamento sempre disponível, comportamento idêntico ao default (sem hasBudget)', async () => {
    const valida = {
      title: 'Placa Solar: Guia Completo 2026', page_title: 'x', slug: 'x', meta_desc: 'x',
      cover_image_prompt: 'x', cover_alt: 'x', category: 'faq',
      sections: Array.from({ length: 7 }, (_, i) => ({ h2: `Seção ${i + 1}`, content_brief: 'brief', word_target: 650, image_prompt: 'p' })),
      faq: Array.from({ length: 7 }, (_, i) => ({ question: `Pergunta ${i + 1}?`, answer: VALID_FAQ_ANSWER })),
      summary_bullets: ['Bullet 1', 'Bullet 2', 'Bullet 3'],
    };
    createMock.mockResolvedValueOnce({ choices: [{ message: { content: JSON.stringify(valida) } }] });

    const result = await generateArticleStructure('placa solar', [], null, () => true);

    expect(result.title).toBe('Placa Solar: Guia Completo 2026');
    expect(createMock).toHaveBeenCalledTimes(1);
  });
});
