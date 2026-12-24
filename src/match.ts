// Planejado × feito (24/12): qual atividade do dia corresponde a cada treino planejado.
// Antes casava a primeira da modalidade: em 23/12 a academia de 36 min foi para "Quadril e joelho 15′"
// e o "Peito + Tríceps 50′", que o Luca fez e marcou, ficou "não feito".
import { sportFits, type Sport } from './sports.ts';

export interface PlanLite { sport: Sport; min: number | null; titulo?: string | null; ticks?: number }
export interface ActLite { sport: Sport; min: number | null }

const isWalk = (t: string | null | undefined) => /caminhad/i.test(t ?? '');

/** Para cada planejado, o índice da atividade (ou null). Vence o par mais parecido: modalidade, exercícios marcados e duração. */
export function matchDay(plan: PlanLite[], acts: ActLite[]): (number | null)[] {
  const pairs: { p: number; a: number; c: number }[] = [];
  plan.forEach((p, i) => acts.forEach((a, j) => {
    const exact = sportFits(p.sport, a.sport, true);
    if (!exact && !sportFits(p.sport, a.sport, false) && !(isWalk(p.titulo) && a.sport === 'outro')) return;
    const dur = p.min && a.min ? Math.min(2, Math.abs(Math.log(a.min / p.min))) : 0.7;
    pairs.push({ p: i, a: j, c: (exact ? 0 : 10) + dur - ((p.ticks ?? 0) > 0 ? 5 : 0) + i * 1e-3 + j * 1e-4 });
  }));
  pairs.sort((x, y) => x.c - y.c);
  const out: (number | null)[] = plan.map(() => null), used = new Set<number>();
  for (const { p, a } of pairs) { if (out[p] != null || used.has(a)) continue; out[p] = a; used.add(a); }
  return out;
}
