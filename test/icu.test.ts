import { checkDoc, convert, parseBlock, sessionToIcu, type IcuSession } from '../src/icu.ts';
import { checkPlan, splitNotes } from '../src/plancheck.ts';
let fail = 0; const ok = (c: boolean, m: string) => { if (!c) { fail++; console.log('FALHA', m); } };
const L = { corrida: 173, bike: 165 };
const eq = (b: string, want: string[] | null, sp: 'bike' | 'corrida' = 'corrida', zona: string | null = null, l: any = L) => { const r = parseBlock(b, zona, sp, l), g = r && [...(r.reps > 1 ? [`${r.reps}x`] : []), ...r.steps.map((s) => s.line)]; ok(JSON.stringify(g) === JSON.stringify(want), `${b} → ${JSON.stringify(g)}`); };
eq("15' Z2", ['- 15m Z2 HR']);
eq("3×8' Z4 r2' Z1", ['3x', '- 8m Z4 HR', '- Pausa 2m Z1 HR intensity=recovery']);
eq('40min Z1–Z2', ['- 40m Z1-Z2 HR']); eq('1h Z2', ['- 1h Z2 HR']); eq('1h30 Z2', ['- 1h30m Z2 HR']); eq("1'30\" Z4", ['- 1m30s Z4 HR']);
eq("10' solto", ['- 10m Z1 HR'], 'corrida', 'Z2');
eq("20' 4:30-4:40/km", ['- 20m 4:30-4:40/km Pace']);
eq('técnica de pernada', null); eq("2 séries × 10× (30\" forte / 30\" leve), 3' entre séries", null);
// o que o treinador escreve de verdade: teto de FC leve vence o pace entre parênteses ou fora
eq("30' FC ≤145 (~6:00–6:30/km)", ['- 30m 50-84% LTHR']); eq("30' 6:20–6:50/km (FC ≤145)", ['- 30m 50-84% LTHR']); eq("30' FC ≤145 (~6:00–6:30/km)", ['- 30m Z1-Z2 HR'], 'corrida', 'Z1–Z2', {});
eq("55' Z2 (FC 135–147, RPE 4–5)", ['- 55m Z2 HR'], 'bike'); eq("10' Z1 (FC <131)", ['- 10m Z1 HR'], 'bike');
eq("40' FC 148–150, plano (teste: pace 1ª × 2ª metade)", ['- 40m 86-87% LTHR']);
eq('4×15" strides r60" andando', ['4x', '- Strides 15s freeride', '- Pausa 1m freeride intensity=recovery']);
eq('5×1 km a 4:30–4:35 (FC ≤165) r60"', ['5x', '- 1km 4:30-4:35/km Pace', '- Pausa 1m freeride intensity=recovery']);
eq("4×2 km a 4:40/km r90\" trote", ['4x', '- 2km 4:40/km Pace', '- Pausa 1m30s Z1 HR intensity=recovery']);
eq("4×8' FC 152–160 r1–2'", ['4x', '- 8m 92-97% LTHR', '- Pausa 2m freeride intensity=recovery'], 'bike');
eq("4×8' FC 152–160 r2'", ['4x', '- 8m Z3-Z4 HR', '- Pausa 2m freeride intensity=recovery'], 'bike', null, {});
eq("8×400 m a 4:00/km r200 m trote", ['8x', '- 400mtr 4:00/km Pace', '- Pausa 200mtr Z1 HR intensity=recovery']);
eq("30' o mais forte e uniforme possível", ['- Forte 30m freeride'], 'bike', 'Z4');
eq("30–40' esteira a 10–12%, 4,5–5,5 km/h, FC 125–140", ['- 35m 72-81% LTHR']);
eq("40' Z2: FC 120–135 no rolo (130–145 na rua)", ['- 40m 73-82% LTHR'], 'bike'); eq("40' Z1: FC <125 no rolo", ['- 40m 50-76% LTHR'], 'bike'); eq("15–20' FC ≤145", ['- 18m 50-84% LTHR']);
const base: IcuSession = { date: '2026-12-08', idx: 1, sport: 'corrida', titulo: "Limiar 3×8'", minutos: 55, zona: 'Z4', blocos: ["15' Z2", "3×8' Z4 r2' Z1", "10' Z1"], detalhe: null };
const s = sessionToIcu(base); ok(s.type === 'Run' && s.external_id === 'rec-2026-12-08-1' && s.description.startsWith('- 15m Z2 HR\n\n3x\n- 8m Z4 HR'), JSON.stringify(s.description));
ok(/recovery\n\n- 10m/.test(s.description), 'linha vazia depois da repetição');
ok(sessionToIcu({ ...base, sport: 'bike', titulo: null, minutos: 60, zona: 'Z1–Z2', blocos: null }).description === '- 1h Z1-Z2 HR', 'sem blocos');
// bloco que não converte vira passo no lugar certo, com o tempo que falta
const g = convert({ ...base, minutos: 60, blocos: ["15' Z2", 'pirâmide no morro', "10' Z1"] }); ok(g.steps.length === 3 && g.steps[1].s === 35 * 60 && g.avisos.length === 1, JSON.stringify(g));
ok(convert({ ...base, blocos: ['4×15" strides r60" andando'] }, {}, true).event.description.includes('- Strides 15s Z1-Z5 HR'), 'reenvio seguro');
// conferência
const c = convert({ ...base, blocos: ["10' FC ≤145", '2×1 km a 4:30/km r60"'], minutos: 21 }, L);
const doc = { steps: [{ duration: 600, hr: { start: 50, end: 84 }, _hr: { start: 86, end: 145 } }, { reps: 2, steps: [{ distance: 1000, pace: { value: 1 } }, { duration: 60, hr: {} }] }] };
ok(JSON.stringify(checkDoc(c.steps, doc)) === '[]', JSON.stringify(checkDoc(c.steps, doc)));
ok(checkDoc(c.steps, { steps: [{ duration: 600 }] })!.length === 2, 'faltando'); ok(checkDoc(c.steps, null) === null, 'sem doc');
ok(checkPlan({ notas: 'x'.repeat(400), dias: { '2026-12-28': [{ modalidade: 'academia', titulo: 'Upper', nota: 'o Upper de quinta foi o 1º' }] } }).length === 2, 'avisos');
const n = splitNotes('Semana 2, 18 km. Ajuste de 23/12: joelho. Revisão de 20/12: dor.', [{ data: '2026-12-24', texto: 'nova' }]); ok(n.resumo === 'Semana 2, 18 km.' && n.mudancas.map((x) => x.data).join() === '24/12,23/12,20/12', JSON.stringify(n));
console.log(fail ? `icu: ${fail} falha(s)` : 'icu OK'); if (fail) process.exit(1);
