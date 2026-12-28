/** Sem a data no prompt o modelo adivinha o "hoje" e trata anúncios já feitos como futuros (artigo da bandeira verde, 28/12/2026). */
export function todayContext(now: Date = new Date()): string {
  const today = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'long', timeZone: 'America/Sao_Paulo' }).format(now);
  return `Hoje é ${today} (horário de Brasília). Datas anteriores a hoje já passaram: não trate como futuro um anúncio ou fato datado antes de hoje.`;
}
