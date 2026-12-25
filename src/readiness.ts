// Prontidão (04/11): "quão pronto acordei para hoje". Fixa na manhã, como o REC.
//
// REC = o corpo (HRV, FC de repouso, sono da noite, respiração, estresse) — estilo Recovery do Whoop.
// Prontidão = REC + o que o REC não vê, sempre contra o SEU normal:
//   - carga de 7 dias: Strain dos últimos 7 dias ÷ sua média semanal de 28 dias (razão aguda/crônica),
//     comparada com a distribuição dessa razão nos seus últimos 180 dias;
//   - treino de ontem: Strain de ontem contra os seus dias de treino dos últimos 120 dias;
//   - sono acumulado: dívida de sono de 14 dias (já é relativa à sua necessidade).
// Cada parte vira um z (positivo = ajuda, negativo = pesa), média ponderada, 100 × Φ(z) — mesma conta do REC.
// Tetos: Prontidão ≤ REC (08/12; antes REC + 15); ontem muito acima do seu treino típico (z ≥ 2) limita a Prontidão a 74 (60 antes da escala de 25/12) (como o "tempo de recuperação" da Garmin).
// Tudo usa dados até ONTEM (o treino de hoje só conta amanhã), então o número não muda ao longo do dia.
import { phi } from './rec.ts';
import { toShow, toRaw } from './scale.ts';

export const READY_DEFAULT = { corpo: 0.55, carga: 0.2, ontem: 0.1, sono: 0.15 } as const;
export type ReadyWeights = Record<keyof typeof READY_DEFAULT, number>;
/** Pesos em uso: o padrão ou os da recalibração (30/11), definidos pelo servidor a cada pedido. */
export let READY_WEIGHTS: ReadyWeights = { ...READY_DEFAULT };
export function setReadyWeights(w: ReadyWeights | null) { READY_WEIGHTS = w ? { ...w } : { ...READY_DEFAULT }; }
const CLAMP = 2.5;
// a média ponderada de partes pouco correlacionadas encolhe a escala; K devolve a dispersão do REC (backtest de 12 meses)
export const SPREAD = 1.3;
const CAP_Z = 2;
const CAP = toShow(60); // 60 na conta antiga ≈ 74 na tela
const clamp = (z: number) => Math.max(-CLAMP, Math.min(CLAMP, z));

/** Inverso de Φ por bisseção (precisão de 1e-6, suficiente para 0–100 com uma casa). */
export function phiInv(p: number) {
  const q = Math.min(0.9999, Math.max(0.0001, p));
  let lo = -6, hi = 6;
  for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (phi(m) < q) lo = m; else hi = m; }
  return (lo + hi) / 2;
}
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
const sd = (xs: number[]) => { const m = mean(xs); return Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / Math.max(1, xs.length - 1)); };

export interface ReadyPart { key: keyof typeof READY_DEFAULT; label: string; z: number | null; detail: string; dir: 'up' | 'down' | 'flat' | null }
export interface Readiness { score: number | null; parts: ReadyPart[]; cap: string | null }
/** Ajuste do dia (08/12): doença — marcada ("Doente") ou vista nos dados (padrão de doença nos sinais do REC). */
export interface ReadyFlags { sick?: 'marcado' | 'dados' | null }

/**
 * @param rec REC de hoje como aparece no app (escala de 25/12, 0–100) ou null
 * @param loads Strain diário contínuo até ONTEM (o último item é ontem), de preferência 220+ dias
 * @param debtH dívida de sono de 14 dias, em horas
 */
const PRE = new WeakMap<number[], number[]>();
/** `end`: índice do último dia a usar (ontem); padrão = fim do vetor. Permite calcular muitos dias sem copiar o vetor. */
export function readiness(rec: number | null, loads: number[], debtH: number | null, debtHist: number[] = [], K = SPREAD, end = loads.length - 1, flags: ReadyFlags = {}): Readiness {
  const parts: ReadyPart[] = [];
  const dir = (z: number | null) => (z == null ? null : z > 0.25 ? 'up' : z < -0.25 ? 'down' : 'flat');

  // corpo
  const zBody = rec == null ? null : phiInv(toRaw(rec) / 100); // z do corpo, sem o deslocamento da escala (25/12)
  parts.push({ key: 'corpo', label: 'Corpo (REC)', z: zBody, dir: dir(zBody), detail: rec == null ? 'sem REC hoje' : `REC ${Math.round(rec)}` });

  // carga de 7 dias × sua média de 4 semanas, contra o seu histórico dessa razão
  // somas acumuladas: cada razão sai em O(1) (o backtest de 12 meses roda no Worker gratuito)
  let pre = PRE.get(loads);
  if (!pre) { pre = [0]; for (const v of loads) pre.push(pre[pre.length - 1] + v); PRE.set(loads, pre); }
  const ratioAt = (end: number) => {
    if (end < 27) return null;
    const acute = pre[end + 1] - pre[end - 6];
    const chronic = (pre[end + 1] - pre[end - 27]) / 4;
    return chronic > 1 ? acute / chronic : null;
  };
  const last = end;
  const ratio = ratioAt(last);
  const hist: number[] = [];
  for (let i = Math.max(27, last - 180); i < last; i++) { const r = ratioAt(i); if (r != null) hist.push(r); }
  let zLoad: number | null = null, loadTxt = 'sem histórico de carga';
  if (ratio != null && hist.length >= 30) {
    const s = sd(hist) || 0.2;
    zLoad = clamp(-(ratio - mean(hist)) / s);
    const word = zLoad <= -1 ? 'bem mais pesada que o seu normal' : zLoad <= -0.4 ? 'mais pesada que o seu normal' : zLoad >= 1 ? 'bem mais leve que o seu normal' : zLoad >= 0.4 ? 'mais leve que o seu normal' : 'no seu normal';
    loadTxt = `${ratio.toFixed(2).replace('.', ',')}× a sua média de 4 semanas: ${word}`;
  }
  parts.push({ key: 'carga', label: 'Carga de 7 dias', z: zLoad, dir: dir(zLoad), detail: loadTxt });

  // treino de ontem contra os seus dias de treino
  const y = last >= 0 ? loads[last] : null;
  const trainDays = loads.slice(Math.max(0, last - 120), last).filter((v) => v > 0);
  let zY: number | null = null, yTxt = 'sem dado';
  if (y != null && trainDays.length >= 15) {
    if (y <= 0) { zY = 0.5; yTxt = 'descanso'; }
    else {
      const m = mean(trainDays), s = sd(trainDays) || m * 0.5;
      zY = clamp(-(y - m) / s);
      yTxt = `Strain ${Math.round(y)}; seu treino típico é ${Math.round(m)}`;
    }
  }
  parts.push({ key: 'ontem', label: 'Treino de ontem', z: zY, dir: dir(zY), detail: yTxt });

  // sono acumulado: dívida de hoje contra a SUA dívida típica (120 dias); sem histórico, escala fixa (2 h ≈ 0)
  const zS = debtH == null ? null : debtHist.length >= 30 ? clamp(-(debtH - mean(debtHist)) / (sd(debtHist) || 1)) : clamp(0.8 - 0.4 * debtH);
  const hm = (h: number) => { const m = Math.round(h * 60); return `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}`; };
  parts.push({ key: 'sono', label: 'Sono acumulado', z: zS, dir: dir(zS), detail: debtH == null ? 'sem dado' : debtH < 1 / 6 ? 'sem dívida de sono' : `dívida de ${hm(debtH)} em 14 dias` });

  // sem o corpo não há Prontidão (mesma regra do REC: traço)
  if (zBody == null) return { score: null, parts, cap: null };
  let { score, cap } = scoreFromParts(parts, rec, READY_WEIGHTS, K);
  // 11/12: doença não trava mais a Prontidão em 33 (o Luca quer ver o corpo evoluindo); ela segue o REC, que já cai com os sinais
  return { score, parts, cap };
}

/** Prontidão a partir das partes (z) com um conjunto de pesos: usada também na recalibração. */
export function scoreFromParts(parts: { key: keyof typeof READY_DEFAULT; z: number | null }[], rec: number | null, W: ReadyWeights, K = SPREAD) {
  let sw = 0, sz = 0;
  for (const p of parts) if (p.z != null) { sw += W[p.key]; sz += W[p.key] * p.z; }
  if (!sw) return { score: null, cap: null };
  let score = toShow(100 * phi((sz / sw) * K));
  let cap: string | null = null;
  const zY = parts.find((p) => p.key === 'ontem')?.z ?? null;
  if (zY != null && zY <= -CAP_Z && score > CAP) { score = CAP; cap = `Ontem foi bem acima do seu treino típico: a Prontidão fica no máximo em ${Math.round(CAP)}.`; }
  // 08/12: o corpo manda — a Prontidão nunca passa do REC; carga, treino de ontem e dívida de sono só puxam para baixo.
  // Backtest out/25–nov/26: o bônus de semana leve piorava a previsão do REC do dia seguinte (0,35 × 0,41 do REC sozinho).
  if (rec != null && score > rec) score = rec;
  score = Math.round(score * 10) / 10;
  return { score: rec != null && score > rec ? rec : score, cap }; // o arredondamento não pode passar do REC (75,46 → 75,5 → 76)
}
