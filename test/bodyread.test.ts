import { bodyRead, type ReadIn } from '../src/bodyread.ts';
let fail = 0; const ok = (c: boolean, m: string) => { if (!c) { fail++; console.log('FALHA', m); } };
const days = (vals: number[], end = '2026-11-30') => vals.map((v, k) => { const t = new Date(end + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() - (vals.length - 1 - k)); return { date: t.toISOString().slice(0, 10), load: v }; });
const base: ReadIn = { date: '2026-12-01', z: { hrv: -1.4, rhr: -1.2, resp: -0.3, sleep: 0, stress: 0 }, hrvPct: -15, rhrDiff: 4, hrv7: 'estavel', hrv7Days: 3,
  offStreak: 2, illness: true, loads: days([30, 0, 40, 10, 5, 530, 0]), typical: 33, maxYear: 170, max90: 150, acwr: 1.6, sleepH: 7.6, sleepBase: 7.75, debtH: 1, tagsYesterday: [] };
const show = (lab: string, o: Partial<ReadIn>) => { const r = bodyRead({ ...base, ...o }); console.log(`· ${lab}\n  ${r.title} | ${r.lines.join(' / ')}`); return r; };
const a = show('2 dias depois do 70.3', {});
ok(a.state === 'cansaco' && /dia mais pesado do ano/.test(a.lines.join()) && /raramente explica/.test(a.lines.join()) && !/prova/.test(a.lines.join()), 'pós-prova');
const b = show('treino forte na quarta, 3 dias depois', { date: '2026-12-03', loads: days([40, 10, 5, 530, 0, 5, 60], '2026-12-02'), offStreak: 1, illness: false });
ok(b.state === 'cansaco' && /Sinais abaixo/.test(b.title), 'cargas somadas (17/12: um dia de treino não é afirmado)');
const c = show('semana pesada sem dia extremo', { loads: days([50, 45, 60, 40, 55, 50, 35]), hrv7: 'fadiga', hrv7Days: 5, acwr: 1.3, illness: false, offStreak: 2 });
ok(c.state === 'acumulada', 'acumulada');
const d = show('álcool', { loads: days([30, 0, 40, 10, 5, 20, 0]), acwr: 1, illness: false, offStreak: 1, z: { ...base.z, rhr: 0 }, tagsYesterday: ['alcool'] });
ok(d.state === 'noite' && /álcool/.test(d.lines[0]), 'álcool');
const e = show('sem causa, resp e FC', { loads: days([30, 0, 40, 10, 5, 20, 0]), acwr: 1, z: { hrv: -0.5, rhr: -1.3, resp: -1.4, sleep: 0, stress: 0 }, offStreak: 2 });
ok(e.state === 'doenca', 'doença');
const f = show('voltou ao normal', { date: '2026-12-03', loads: days([40, 10, 5, 530, 0, 5, 10], '2026-12-02'), z: { hrv: 0.2, rhr: 0.1, resp: 0, sleep: 0, stress: 0 }, illness: false, offStreak: 0 });
ok(f.state === 'normal' && /De volta ao normal 4 dias/.test(f.lines[0]), 'voltou');
const g = show('6 dias e ainda fora', { date: '2026-12-05', loads: days([530, 0, 5, 10, 5, 0, 5], '2026-12-04'), offStreak: 6, illness: false, acwr: 0.8 });
ok(g.tone === 'alerta' && /Já são 6 dias/.test(g.lines.join()) && /há dias/.test(g.title), 'lenta');
console.log(fail ? `leitura: ${fail} falha(s)` : 'leitura OK'); if (fail) process.exit(1);

// 17/12: noite curta vem antes do treino; marcações da noite e horário também
const base17 = { date: '2026-12-17', z: { hrv: -0.8, rhr: -0.9, resp: 0, sleep: -1.2, stress: 0 }, hrvPct: -7, rhrDiff: 2, hrv7: 'fadiga' as const, hrv7Days: 5, offStreak: 1, illness: false,
  loads: [{ date: '2026-12-11', load: 80 }, { date: '2026-12-12', load: 90 }, { date: '2026-12-13', load: 60 }, { date: '2026-12-14', load: 90 }, { date: '2026-12-15', load: 290 }, { date: '2026-12-16', load: 40 }],
  typical: 100, maxYear: 500, max90: 400, acwr: 1.27, sleepH: 6.12, sleepBase: 7.5, debtH: 2, tagsYesterday: [] as string[] };
const s1 = bodyRead(base17); ok(s1.title === 'Noite curta.' && /6h07/.test(s1.lines[0]), 'noite curta antes do treino');
const s2 = bodyRead({ ...base17, sleepH: 7.4, tagsYesterday: ['acordei', 'quarto_quente'] }); ok(!/acordou|quarto/.test(s2.lines.join(' ')), 'marcação da noite é só registro (21/12)');
const s3 = bodyRead({ ...base17, sleepH: 7.4, bedLateMin: 85, bedAt: '00:40' }); ok(/00:40/.test(s3.lines[0]), 'dormiu mais tarde');
console.log('· 17/12 noite curta\n ', s1.title, '|', s1.lines.join(' / '));

// 28/12: sono atrasado de 2 semanas não é noite curta (o Luca dormiu 8h56 e leu "Noite curta.")
const d28 = { ...base17, date: '2026-12-28', z: { hrv: -0.45, rhr: -0.8, resp: -0.3, sleep: 1.4, stress: -0.6 }, hrvPct: -6, rhrDiff: 2, hrv7: 'estavel' as const, hrv7Days: 1,
  loads: days([0, 31, 23, 13, 59, 0, 0], '2026-12-27'), typical: 33, acwr: 1.23, sleepH: 8.93, debtH: 5.6, prev: [{ date: '2026-12-26', hrvPct: -7, rhrDiff: 2, sleepH: 7.7 }, { date: '2026-12-27', hrvPct: -40, rhrDiff: 5, sleepH: 1.35 }] };
const v1 = bodyRead(d28); ok(v1.title === 'Voltando ao normal.' && /8h56/.test(v1.lines[0]) && !/curta/.test(v1.title + v1.lines.join(' ')), 'noite longa depois de noite péssima');
const v2 = bodyRead({ ...d28, prev: [{ date: '2026-12-27', hrvPct: -7, rhrDiff: 2 }] }); ok(v2.title === 'Sono atrasado.' && !/curta/.test(v2.lines.join(' ')), 'dívida sem melhora');
const v3 = bodyRead({ ...d28, sleepH: 5.5 }); ok(v3.title === 'Noite curta.', 'noite curta de verdade continua');
const v4 = bodyRead({ ...d28, tagsYesterday: ['viagem'] }); ok(v4.title === 'Efeito da viagem.', 'viagem com noite longa não é noite ruim');
for (const r of [v1, v2, v3, v4]) console.log('· 28/12', r.title, '|', r.lines.join(' / '));
if (fail) { console.log(`leitura: ${fail} falha(s)`); process.exit(1); }
