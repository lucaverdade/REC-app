import { analyzeExperiment, type ExpDay } from '../src/experiment.ts';
let fail = 0; const ok = (c: boolean, m: string) => { if (!c) { fail++; console.log('FALHA', m); } };
const addD = (iso: string, n: number) => { const t = new Date(iso + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
// 4 semanas antes com álcool 2×/semana e HRV ~80 ± 8; 14 dias sem álcool com HRV ~92
let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 - 0.5; };
const days: ExpDay[] = [];
for (let k = -28; k < 14; k++) {
  const date = addD('2026-12-01', k), during = k >= 0;
  const tags = !during && k % 4 === 0 ? ['alcool'] : during && k === 5 ? ['alcool'] : [];
  days.push({ date, tags, load: 40 + rnd() * 20, next: { rec: (during ? 62 : 50) + rnd() * 20, hrv: (during ? 92 : 80) + rnd() * 16, rhr: 47 + rnd() * 3, sleep: 7.3 + rnd() } });
}
const r = analyzeExperiment({ habit: 'alcool', mode: 'evitar', start: '2026-12-01', days: 14 }, days, '2026-12-15');
const hrv = r.metrics.find((m) => m.k === 'hrv')!;
ok(r.status === 'fim' && r.elapsed === 14, 'fim');
ok(r.keptN === 13 && r.broke.length === 1, 'cumprimento');
ok(hrv.verdict === 'melhor', `HRV melhor (${hrv.diff?.toFixed(1)} ± ${hrv.se?.toFixed(1)})`);
ok(r.metrics.find((m) => m.k === 'rhr')!.verdict === 'igual', 'FC igual');
const mid = analyzeExperiment({ habit: 'alcool', mode: 'evitar', start: '2026-12-01', days: 14 }, days, '2026-12-04');
ok(mid.status === 'em_curso' && mid.metrics.every((m) => m.verdict === 'pouco'), 'pouco no começo');
console.log(fail ? `experimento: ${fail} falha(s)` : 'experimento OK'); if (fail) process.exit(1);
