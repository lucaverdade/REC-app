// Pace corrigido pelo calor (01/12). Regra prática usada por treinadores de corrida (Mark Hadley; também no Runalyze):
// soma da temperatura e do ponto de orvalho em °F → quanto o calor deixa o mesmo esforço mais lento.
// Pace corrigido = pace real ÷ (1 + piora): o pace que o mesmo esforço daria num dia neutro.
const STEPS: [number, number][] = [[100, 0], [110, 0.5], [120, 1], [130, 2], [140, 3], [150, 4.5], [160, 6], [170, 8], [180, 10]];
export function heatPct(tempC: number, dewC: number): number {
  const s = (tempC * 9) / 5 + 32 + (dewC * 9) / 5 + 32;
  if (s <= 100) return 0;
  let prev: [number, number] = [100, 0];
  for (const st of STEPS.slice(1)) {
    if (s <= st[0]) return Math.round((prev[1] + ((s - prev[0]) / (st[0] - prev[0])) * (st[1] - prev[1])) * 10) / 10;
    prev = st;
  }
  return 12; // acima de 180: correr forte não é recomendado; teto para a conta
}
/** pace em s/km → pace corrigido em s/km */
export const heatAdjPace = (paceS: number, pct: number) => paceS / (1 + pct / 100);
/** ponto de orvalho (Magnus) a partir de temperatura e umidade relativa */
export const dewPoint = (t: number, rh: number) => { const a = 17.62, b = 243.12, g = Math.log(Math.max(1, rh) / 100) + (a * t) / (b + t); return (b * g) / (a - g); };
