// Carga por minuto esperada de um treino planejado (24/12): mediana ponderada das sessões parecidas.
// Pesa mais quem tem duração parecida e é mais recente (meia-vida de 8 sessões). No histórico de 2026 o erro do
// Strain previsto caiu de 2,02 para 1,63 na bike e de 1,16 para 1,05 na natação; corrida e Hyrox ficaram iguais.
export interface RateRow { r: number; min: number; type?: string }

export function weightedRate(rows: RateRow[], min: number): number {
  const n = rows.length;
  const w = rows.map((x, i) => ({ r: x.r, w: Math.exp(-2 * Math.abs(Math.log(Math.max(1, x.min) / Math.max(1, min)))) * 0.5 ** ((n - 1 - i) / 8) })).sort((a, b) => a.r - b.r);
  const t = w.reduce((s, x) => s + x.w, 0);
  let c = 0;
  for (const x of w) { c += x.w; if (c >= t / 2) return x.r; }
  return w[w.length - 1].r;
}
/** Faixa de FC escrita no treino ("FC 125–140") → FC média esperada. */
export function hrFromText(t: string): number | null {
  const m = t.match(/FC\s*~?\s*(\d{2,3})\s*[–-]\s*(\d{2,3})/i);
  return m ? (Number(m[1]) + Number(m[2])) / 2 : null;
}
