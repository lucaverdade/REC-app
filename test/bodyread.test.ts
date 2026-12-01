import { bodyRead, type ReadIn } from '../src/bodyread.ts';
let fail = 0; const ok = (c: boolean, m: string) => { if (!c) { fail++; console.log('FALHA', m); } };
const base: ReadIn = { date: '2026-12-01', z: { hrv: -1.4, rhr: -1.2, resp: -0.3, sleep: 0, stress: 0 }, rec: 30, illness: true, offStreak: 2,
  big: { date: '2026-11-29', daysAgo: 2, what: 'a prova' }, hardYesterday: false, tagsYesterday: [], sleepH: 7.5, sleepBase: 7.75 };
const a = bodyRead(base); console.log('·', a.title, '|', a.lines.join(' / '));
ok(/recuperando/.test(a.title ?? '') && !/prova/.test(a.title + a.lines.join()) && a.tone === 'atencao', 'depois do dia pesado');
const b = bodyRead({ ...base, big: { ...base.big!, daysAgo: 6 }, offStreak: 6 }); console.log('·', b.title, '|', b.lines.join(' / '));
ok(/lenta/.test(b.title ?? '') && b.tone === 'alerta', 'recuperação lenta');
const c = bodyRead({ ...base, big: null }); console.log('·', c.title, '|', c.lines.join(' / '));
ok(/brigando/.test(c.title ?? ''), 'doença sem esforço');
const d = bodyRead({ ...base, big: null, illness: false, offStreak: 1, z: { ...base.z, rhr: 0 }, tagsYesterday: ['alcool'] }); console.log('·', d.title, '|', d.lines.join(' / '));
ok(d.lines.some((l) => /álcool/.test(l)), 'álcool');
const e = bodyRead({ ...base, illness: false, offStreak: 0, z: { hrv: 0.2, rhr: 0.1, resp: 0, sleep: 0, stress: 0 }, big: { date: '2026-11-29', daysAgo: 4, what: 'a prova' } });
ok(/de volta ao normal/.test(e.lines[0]), 'voltou');
console.log(fail ? `leitura: ${fail} falha(s)` : 'leitura OK'); if (fail) process.exit(1);
