// Escala do REC e da Prontidão (25/12/2026, aprovada pelo Luca). Só a conversão para 0–100 mudou; sinais, pesos e bases são os mesmos.
//
// Antes: 100 × Φ(z), em que uma noite igual à média dava 50. Contra 33 notas "como me sinto" (18/11–24/12) a ORDEM dos dias
// estava boa (Spearman 0,66), mas a altura não: dias com nota 7–8 tinham REC médio 53, e dias com REC ≤ 12 tinham nota média 5.
// Agora: 100 × Φ(0,4 + k·z), com k = 1 acima do normal e 0,8 abaixo. Noite normal ≈ 66; quedas mais suaves.
//
// `rec_daily.rec` guarda a escala nova (a que aparece); `rec_daily.raw` guarda 100 × Φ(z), igual à referência em Python.
// Contas que dependem do valor antigo (peso do estado no Strain do dia, meta de Strain) voltam a ele com toRaw.
export const SHIFT = 0.4, LOW_K = 0.8;

function erf(x: number): number {
  // série de Taylor; |x| ≤ 4,5 aqui
  const ax = Math.abs(x);
  if (ax > 4.5) return x < 0 ? -1 : 1;
  let term = ax, sum = ax;
  for (let n = 1; n < 300; n++) { term *= -(ax * ax) / n; const add = term / (2 * n + 1); sum += add; if (Math.abs(add) < 1e-16) break; }
  const r = (2 / Math.sqrt(Math.PI)) * sum;
  return x < 0 ? -r : r;
}
const cdf = (z: number) => 0.5 * (1 + erf(z / Math.SQRT2));
const inv = (p: number) => {
  const q = Math.min(0.9999, Math.max(0.0001, p));
  let lo = -4, hi = 4;
  for (let i = 0; i < 50; i++) { const m = (lo + hi) / 2; if (cdf(m) < q) lo = m; else hi = m; }
  return (lo + hi) / 2;
};

/** 100 × Φ(z) (conta de antes) → número que aparece no app. */
export function toShow(raw: number): number {
  const z = inv(raw / 100);
  return 100 * cdf(SHIFT + (z < 0 ? LOW_K : 1) * z);
}
/** Número que aparece no app → 100 × Φ(z). */
export function toRaw(show: number): number {
  const y = inv(show / 100) - SHIFT;
  return 100 * cdf(y < 0 ? y / LOW_K : y);
}
