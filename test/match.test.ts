import { matchDay } from '../src/match.ts';
import { weightedRate, hrFromText } from '../src/planload.ts';
import { regularityScore } from '../src/sleep.ts';
const eq = (a: unknown, b: unknown, m: string) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m}: ${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`); };
const ok = (c: boolean, m: string) => { if (!c) throw new Error(m); };
// 23/12: 36 min de academia são do Peito + Tríceps marcado, não do Quadril de 15′
eq(matchDay([{ sport: 'academia', min: 15, titulo: 'Quadril' }, { sport: 'academia', min: 50, titulo: 'Peito', ticks: 7 }], [{ sport: 'academia', min: 36 }]), [null, 0], 'marcados');
eq(matchDay([{ sport: 'academia', min: 15 }, { sport: 'academia', min: 50 }], [{ sport: 'academia', min: 36 }]), [null, 0], 'duração');
eq(matchDay([{ sport: 'academia', min: 15 }, { sport: 'academia', min: 50 }], [{ sport: 'academia', min: 48 }, { sport: 'academia', min: 14 }]), [1, 0], 'dois');
eq(matchDay([{ sport: 'hyrox', min: 45 }], [{ sport: 'outro', min: 44 }]), [0], 'hyrox aceita outro');
eq(matchDay([{ sport: 'corrida', min: 45 }], [{ sport: 'outro', min: 44 }]), [null], 'corrida não aceita outro');
eq(matchDay([{ sport: 'corrida', min: 35, titulo: 'Caminhada inclinada' }], [{ sport: 'outro', min: 34 }]), [0], 'caminhada');
eq(matchDay([{ sport: 'corrida', min: 35 }, { sport: 'corrida', min: null }], [{ sport: 'corrida', min: 34 }]), [0, null], 'sem duração');
// taxa: sessões de duração parecida e recentes mandam
ok(weightedRate([{ r: 1, min: 60 }, { r: 1.1, min: 65 }, { r: 2, min: 180 }, { r: 2.1, min: 170 }], 60) < 1.2, 'taxa por duração');
eq(hrFromText("30–40' esteira a 10–12%, FC 125–140"), 132.5, 'FC do texto');
eq(hrFromText("30' leve"), null, 'sem FC');
// regularidade: uma noite fora não zera
const nt = (d: number, s = '23:00', e = '07:00', sd = d - 1) => ({ date: `2026-12-${String(d).padStart(2, '0')}`, sleep_h: 8, nap_h: null, sleep_start: `2026-12-${String(sd).padStart(2, '0')}T${s}`, sleep_end: `2026-12-${String(d).padStart(2, '0')}T${e}` });
const base = Array.from({ length: 14 }, (_, i) => nt(i + 2));
eq(regularityScore(base as any), 100, 'SRI idêntico');
const one = base.map((n, i) => (i === 6 ? nt(8, '04:00', '12:00', 8) : n));
const s1 = regularityScore(one as any)!; ok(s1 > 80 && s1 < 95, `SRI uma noite fora: ${s1}`);
eq(regularityScore(base.slice(0, 3) as any), null, 'SRI poucas noites');
console.log('OK casamento, Strain previsto e regularidade');
