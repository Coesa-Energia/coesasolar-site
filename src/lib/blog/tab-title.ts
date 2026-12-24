const MARCAS_NO_FIM = /\s*\|\s*(?:Coesa Solar|COESA Energia Inteligente|COESA Energia|COESA)\s*$/i;

export function tabTitle(base: string, suffix: string): string {
  let t = base.trim();
  while (MARCAS_NO_FIM.test(t)) t = t.replace(MARCAS_NO_FIM, "");
  return `${t} | ${suffix}`;
}
