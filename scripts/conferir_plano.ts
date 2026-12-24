// node scripts/conferir_plano.ts 2026-12-28   → avisos e como cada treino chega no relógio (rode antes do commit)
import { readFileSync } from 'node:fs';
import { checkPlan } from '../src/plancheck.ts';
import { convert } from '../src/icu.ts';
for (const w of process.argv.slice(2)) {
  const p = JSON.parse(readFileSync(new URL(`../web/plan/${w}.json`, import.meta.url), 'utf8')), L = { corrida: 173 };
  console.log(`\n# ${w}`); const a = checkPlan(p, '0000', L); console.log(a.length ? a.map((x) => `AVISO ${x}`).join('\n') : 'Sem avisos.');
  for (const [d, xs] of Object.entries<any[]>(p.dias ?? {})) xs.forEach((s, idx) => { if (/corrid|bike/.test(s.modalidade) && !s.pulado) console.log(`\n${d} ${s.titulo}\n${convert({ date: d, idx, sport: s.modalidade === 'bike' ? 'bike' : 'corrida', titulo: s.titulo, minutos: s.minutos, zona: s.zona, blocos: s.blocos, detalhe: null }, L).event.description}`); });
}
