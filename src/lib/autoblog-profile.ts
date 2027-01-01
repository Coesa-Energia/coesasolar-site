/** Dados públicos da instalação. Nunca coloque chaves, tokens ou dados de clientes aqui. */
export const AUTOBLOG_PROFILE = {
  brand: {
    name: 'Coesa Solar',
    orgName: 'COESA Energia',
    siteUrl: 'https://coesaenergia.com.br',
    logoUrl: 'https://coesaenergia.com.br/favicon.png',
  },
  blog: {
    title: 'Blog | COESA Energia',
    titleSuffix: 'COESA Energia',
    description: 'Conteúdo prático sobre energia solar por assinatura: como funciona, quanto economiza e como escolher sem investimento inicial.',
    heading: 'Energia solar sem dor de cabeça',
    intro: 'Guias, comparativos e explicações para quem quer economizar na conta de luz sem obras, sem instalação e sem investimento.',
  },
  editorial: {
    businessDescription:
      'COESA — energia solar por assinatura em Minas Gerais com desconto de até 20% sobre a energia compensada, conforme a proposta. O primeiro desconto costuma aparecer em até 90 dias após a assinatura, conforme o cadastro na distribuidora e o ciclo de faturamento. A energia vem de usinas solares, sem investimento inicial, obras ou instalação própria. Contratação 100% digital.',
    audience:
      'donos de casa e pequenos empresários de Minas Gerais que querem reduzir o custo sem obra e sem investimento, com conta de luz relevante; atendimento sujeito à análise',
    // Persona: para QUEM se escreve (dores, contexto, decisões) — guia Neil/RD: persona antes da keyword.
    persona:
      'morador de Minas Gerais que já ouviu falar de energia solar mas acha que exige obra, telhado próprio ou dinheiro guardado — procura no Google se dá para economizar sem instalar nada, com conta de luz relevante; atendimento sujeito à análise',
    tone: 'claro, direto e acessível; sem jargão elétrico pesado; fala com quem não é técnico',
    // URL da newsletter — aparece no CTA fallback quando cta.url estiver vazio
    newsletterUrl: '',
    internalLinks: [
      {
        label: 'Simule sua economia',
        url: 'https://coesaenergia.com.br/',
        description: 'Simulador oficial da COESA para calcular o desconto na conta de luz',
      },
    ],
    // Categorias do blog: o LLM escolhe UMA por artigo (arquitetura da informação — RD)
    categories: [
      { slug: 'guias', label: 'Guias' },
      { slug: 'comparativos', label: 'Comparativos' },
      { slug: 'faq', label: 'FAQ' },
      { slug: 'economia', label: 'Economia' },
    ] as Array<{ slug: string; label: string }>,
    seedKeywords: [
      'energia solar por assinatura como funciona',
      'economizar na conta de luz sem instalação',
      'geração distribuída compartilhada vale a pena',
      'quanto economiza energia solar por assinatura',
      'energia solar sem investimento inicial',
      'desconto na conta de luz Minas Gerais',
      'energia solar por assinatura para apartamento alugado',
      'energia solar por assinatura para pequenos comércios',
      'energia solar por assinatura para condomínio',
      'energia solar por assinatura para restaurante',
      'energia solar por assinatura para padaria',
      'energia solar por assinatura para clínica',
      'energia solar por assinatura para escola',
      'energia solar por assinatura para supermercado',
      'energia solar por assinatura para oficina mecânica',
      'energia solar por assinatura para salão de beleza',
      'energia solar por assinatura para academia',
      'energia solar por assinatura para escritório',
      'energia solar por assinatura para imóvel alugado',
      'energia solar por assinatura tem taxa de adesão',
      'energia solar por assinatura funciona à noite',
      'energia solar por assinatura em dias de chuva',
      'energia solar por assinatura muda a instalação elétrica',
      'energia solar por assinatura precisa de placa no telhado',
      'energia solar por assinatura para baixa tensão',
      'como cancelar energia solar por assinatura',
      'quanto tempo demora o desconto da energia solar por assinatura',
      'energia solar por assinatura e bandeira tarifária',
      'energia solar por assinatura reduz quais itens da conta de luz',
    ],
  },
  cta: {
    title: 'Quer saber quanto você economiza?',
    subtitle: 'Simulação sem compromisso.',
    buttonLabel: 'Simular economia',
    url: 'https://coesaenergia.com.br/',
    // A/B de CTA: lista vazia = sem teste (usa title/subtitle/buttonLabel/url acima).
    // Com 2+ variantes, o sistema rotaciona por slug+semana (determinístico, sem
    // cookie) e mede os cliques por variante em /api/blog/metrics.
    variants: [] as Array<{ title: string; subtitle: string; buttonLabel: string; url: string }>,
  },
  theme: {
    // CTA em cor de contraste: primary forte sobre fundo claro converte mais (Neil Patel: +38%).
    primary: '#F97316',
    background: '#FFFFFF',
    foreground: '#1A1524',
    muted: '#5C5668',
    border: '#E7E3EE',
    card: '#FFFFFF',
    destructive: '#DC2626',
  },
  // Formulário de captura (aparece no fim do artigo e na listagem quando o plug está ativo)
  leadForm: {
    title: 'Receba os próximos guias de economia',
    subtitle: 'Conteúdo prático direto na sua caixa — sem spam.',
    buttonLabel: 'Receber conteúdo',
    successMessage: 'Pronto! Você receberá os próximos guias.',
  },
  integrations: {
    googleSearchConsoleEnabled: true, // ligado 02/09/2026 — GOOGLE_CLIENT_ID/SECRET/REFRESH_TOKEN configurados na Vercel
    imageGenerationEnabled: true,
    // GA4 do site inteiro (layout): o ID oficial da COESA Energia. Vazio desligaria
    // o gtag global — as métricas próprias (Redis/Upstash, ver src/lib/blog/metrics.ts)
    // continuam funcionando de forma independente.
    googleAnalyticsMeasurementId: 'G-TKZQ0VXJ61',
    // Opcional: gera outline validado antes do corpo (RD recomenda planejar antes de escrever).
    // Custo: 1 chamada extra de LLM por artigo.
    twoStageGenerationEnabled: false,
    // Captura de leads: entrega para um plug de CRM (nunca tabela própria).
    // destination 'trello' exige envs TRELLO_API_KEY, TRELLO_TOKEN, TRELLO_LIST_ID.
    leadCapture: {
      enabled: false,
      destination: 'trello',
    },
    // Divulgação pós-publish: cada canal é um plug ativo aqui.
    // 'telegram' (TELEGRAM_BOT_TOKEN + TELEGRAM_CHAT_ID),
    // 'email_digest' (EMAIL_DIGEST_WEBHOOK_URL — onde o MailMKT da família encaixa),
    // 'social_webhook' (SOCIAL_WEBHOOK_URL — entrega o post pronto p/ Zapier/n8n/Make).
    distribution: {
      enabled: false,
      channels: [] as string[],
    },
    // Mídia paga: hook reservado ("abrir a carteira"). Sem integração até o
    // dono escolher a plataforma — orçamento e canal viram config do perfil.
    paidPromotionEnabled: false,
    // Infográfico no fim do artigo (gpt-image-1 quadrado, sem texto).
    // Custo: 1 imagem extra por artigo — ligar junto com imageGenerationEnabled.
    infographicsEnabled: false,
  },
} as const;
