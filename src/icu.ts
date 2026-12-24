// Plano → Intervals.icu → relógio (02/12; refeito em 24/12). Converte os `blocos` do plano no formato de treino do Intervals.icu
// (uma linha por passo: "- 15m Z2 HR"; repetição: linha "3x" e os passos dela). Só bike e corrida.
// O Intervals.icu manda para o Garmin Connect os próximos ~7 dias e atualiza quando o evento muda.
//
// Regra do alvo (24/12): o que está FORA dos parênteses é o alvo; o que está dentro é só orientação. Teto de FC leve
// (até 150) vence sempre. Antes, "30' FC ≤145 (~6:00–6:30/km)" ia como "pace 6:30/km".
// O Intervals não aceita bpm direto: a faixa vira % da FC de limiar cadastrada lá (ou zonas, se ela não for conhecida).
// Bloco que não dá para converter vira um passo "Ver nota" com o tempo que falta, nunca some do meio do treino.

export interface IcuSession { date: string; idx: number; sport: 'bike' | 'corrida'; titulo: string | null; minutos: number | null; zona: string | null; blocos: string | string[] | null; detalhe: string | null }
export type Lthr = { corrida?: number | null; bike?: number | null };
export interface Step { s: number | null; m: number | null; kind: 'hr' | 'pace' | 'livre'; line: string; lo?: number; hi?: number }

type Sp = 'bike' | 'corrida';
// teto de cada zona no Intervals/Garmin (02/12)
const ZTOP: Record<Sp, number[]> = { corrida: [130, 148, 159, 176, 999], bike: [130, 147, 155, 166, 999] };
const FREE = 'freeride'; // sem alvo no relógio (24/12: "Z1-Z5 HR" aparecia como 104–192 bpm)
const FREE_SAFE = 'Z1-Z5 HR'; // reenvio, se o Intervals não aceitar o passo sem alvo: faixa inteira, não apita
const norm = (b: string) => b.trim().replace(/×/g, 'x').replace(/’|′/g, "'").replace(/″|”|“/g, '"').replace(/–|—/g, '-').replace(/\s+/g, ' ');

const hms = (s: number) => { const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60; return `${h ? `${h}h` : ''}${m ? `${m}m` : ''}${r ? `${r}s` : ''}` || '0s'; };
const zoneOf = (sp: Sp, bpm: number) => ZTOP[sp].findIndex((t) => bpm <= t) + 1;

/** Faixa de bpm → alvo. */
function bpmTarget(sp: Sp, lo: number | null, hi: number, lthr?: Lthr): { t: string; lo: number; hi: number } {
  const L = lthr?.[sp];
  if (L && L > 120 && L < 200) {
    const a = lo == null ? 50 : Math.round((lo / L) * 100), b = Math.max(a + 1, Math.floor((hi / L) * 100 + 0.35));
    return { t: `${a}-${b}% LTHR`, lo: Math.round((a * L) / 100), hi: Math.round((b * L) / 100) };
  }
  const z1 = lo == null ? 1 : zoneOf(sp, lo + 2), z2 = Math.max(z1, zoneOf(sp, hi - 2));
  return { t: z1 === z2 ? `Z${z1} HR` : `Z${z1}-Z${z2} HR`, lo: lo ?? 0, hi };
}

/** Alvo escrito num texto (sem duração). */
function readTarget(txt: string, sp: Sp, lthr?: Lthr): Omit<Step, 's' | 'm' | 'line'> & { t: string } | null {
  const cap = txt.match(/(?:FC|HR|bpm)?\s*(?:≤|<=|<|até)\s*(\d{2,3})(?!\d|:)/i), rng = txt.match(/(?:FC\s*~?\s*)(\d{2,3})\s*-\s*(\d{2,3})/i) ?? txt.match(/(\d{2,3})\s*-\s*(\d{2,3})\s*bpm/i);
  const z = txt.match(/Z(\d)(?:\s*-\s*Z?(\d))?/i);
  const p = sp === 'corrida' ? txt.match(/(?<![\d:])([2-9]:[0-5]\d)(?:\s*-\s*([2-9]:[0-5]\d))?(?![\d:'"])/) : null;
  // FC escrita junto da zona vence a zona ("Z2: FC 120–135 no rolo": a Z2 do relógio é a da rua)
  if (z && rng && +rng[1] >= 90) return { ...bpmTarget(sp, +rng[1], +rng[2], lthr), kind: 'hr' };
  if (z && cap && +cap[1] >= 90) return { ...bpmTarget(sp, null, +cap[1], lthr), kind: 'hr' };
  if (z) return { t: `Z${z[1]}${z[2] ? `-Z${z[2]}` : ''} HR`, kind: 'hr' };
  if (cap && +cap[1] >= 90 && +cap[1] <= 150) { const b = bpmTarget(sp, null, +cap[1], lthr); return { ...b, kind: 'hr' }; }
  if (p) return { t: `${p[1]}${p[2] ? `-${p[2]}` : ''}/km Pace`, kind: 'pace' };
  if (rng && +rng[1] >= 90) { const b = bpmTarget(sp, +rng[1], +rng[2], lthr); return { ...b, kind: 'hr' }; }
  if (cap && +cap[1] >= 90) { const b = bpmTarget(sp, null, +cap[1], lthr); return { ...b, kind: 'hr' }; }
  return null;
}
function target(rest: string, sp: Sp, zona: string | null, short: boolean, lthr?: Lthr) {
  const out = rest.replace(/\([^)]*\)/g, ' '), inn = (rest.match(/\(([^)]*)\)/g) ?? []).join(' ');
  // teto leve em qualquer lugar vence o pace ("30' 6:20–6:50/km (FC ≤145)")
  const easy = /(?:≤|<=|até)\s*(\d{3})/.exec(rest); if (easy && +easy[1] <= 150 && !/Z\d/i.test(out)) return readTarget(`FC ≤${easy[1]}`, sp, lthr)!;
  const a = readTarget(out, sp, lthr) ?? readTarget(inn, sp, lthr); if (a) return a;
  if (/mais forte|poss[ií]vel|m[aá]xim|all.?out|strides?|sprint|tiro|livre|andando|parado|caminhand/i.test(rest) || short) return { t: FREE, kind: 'livre' as const };
  if (/solto|leve|f[aá]cil|trote|aquec|desaq|volta à calma/i.test(rest)) return { t: 'Z1 HR', kind: 'hr' as const };
  return (zona && readTarget(norm(zona), sp, lthr)) || { t: FREE, kind: 'livre' as const };
}

// "8'", "1'30\"", "30\"", "90s", "40min", "1h30", "1 km", "400 m", "30-40'" no começo do texto
function amount(s: string): { s: number | null; m: number | null; rest: string } | null {
  let m = s.match(/^(\d+)\s*h\s*(\d{1,2})?\s*(?:min|')?(?![a-z])/i); if (m) return { s: +m[1] * 3600 + +(m[2] ?? 0) * 60, m: null, rest: s.slice(m[0].length) };
  m = s.match(/^(\d+)\s*'\s*(\d{1,2})\s*"/); if (m) return { s: +m[1] * 60 + +m[2], m: null, rest: s.slice(m[0].length) };
  m = s.match(/^(\d+(?:[.,]\d+)?)\s*km(?![a-z/])/i); if (m) return { s: null, m: Math.round(Number(m[1].replace(',', '.')) * 1000), rest: s.slice(m[0].length) };
  m = s.match(/^(\d{3,4})\s*m(?![a-z])/i); if (m) return { s: null, m: +m[1], rest: s.slice(m[0].length) };
  m = s.match(/^(\d+)(?:\s*-\s*(\d+))?\s*('|min(?![a-z])|m(?![a-z])|s(?![a-z])|")/i);
  if (m) { const n = m[2] ? Math.round((+m[1] + +m[2]) / 2) : +m[1]; return { s: /^(s|")$/i.test(m[3]) ? n : n * 60, m: null, rest: s.slice(m[0].length) }; }
  return null;
}
const len = (a: { s: number | null; m: number | null }) => (a.m != null ? (a.m % 1000 === 0 ? `${a.m / 1000}km` : `${a.m}mtr`) : hms(a.s as number));

export interface Block { reps: number; steps: Step[] }
/** Um bloco do plano → passos. null se não entender. */
export function parseBlock(b: string, zona: string | null, sp: Sp = 'corrida', lthr?: Lthr): Block | null {
  const s = norm(b), rep = s.match(/^(\d{1,2})\s*x\s*(?=\d)/i);
  const body = rep ? s.slice(rep[0].length) : s, a = amount(body); if (!a) return null;
  if (/\bx\s*\(|séries/i.test(s)) return null; // série dentro de série: o Intervals não aceita
  let rest = a.rest.trim(), pause: Step | null = null;
  if (rep) {
    const r = rest.match(/(?:^|\s)(?:r\.?|rec\.?|pausa(?: de)?|\/|com)\s*(?=\d)/i);
    if (r) {
      const at = (r.index ?? 0) + r[0].length, pa = amount(rest.slice(at));
      if (pa) {
        const tail = pa.rest.trim(), explicit = readTarget(tail.replace(/\([^)]*\)/g, ' '), sp, lthr);
        const pt = explicit ?? (/trote|leve|solto/i.test(tail) ? { t: 'Z1 HR', kind: 'hr' as const } : { t: FREE, kind: 'livre' as const });
        pause = { s: pa.s, m: pa.m, kind: pt.kind, lo: pt.lo, hi: pt.hi, line: `- Pausa ${len(pa)} ${pt.t} intensity=recovery` };
        rest = rest.slice(0, r.index).trim() || (tail.startsWith('(') ? tail : '');
      }
    }
  }
  const short = a.s != null && a.s <= 45, t = target(rest, sp, zona, short && !/Z\d|FC|\d:\d\d/i.test(rest), lthr);
  const cue = /stride/i.test(rest) ? 'Strides ' : /mais forte|poss[ií]vel|all.?out|m[aá]xim|sprint/i.test(rest) ? 'Forte ' : '';
  const on: Step = { s: a.s, m: a.m, kind: t.kind, lo: t.lo, hi: t.hi, line: `- ${cue}${len(a)} ${t.t}` };
  return { reps: rep ? +rep[1] : 1, steps: pause ? [on, pause] : [on] };
}

/** Sessão inteira: evento para enviar, passos esperados (para conferir) e avisos para o treinador. */
export function convert(x: IcuSession, lthr?: Lthr, safe = false) {
  const raw = (Array.isArray(x.blocos) ? x.blocos : x.blocos ? String(x.blocos).split(/\n|\s·\s|;\s/) : []).map((v) => String(v).trim()).filter(Boolean);
  const avisos: string[] = [], notes: string[] = [], parts: (Block | { gap: string })[] = [];
  for (const b of raw) {
    const p = parseBlock(b, x.zona, x.sport, lthr);
    if (p) { parts.push(p); if (/\bcom\s+\d+\s*x/i.test(norm(b))) { notes.push(b); avisos.push(`"${b}": o detalhe depois de "com" vai só como texto; escreva cada repetição como um bloco.`); } }
    else { parts.push({ gap: b }); notes.push(b); }
  }
  // tempo que falta para fechar o treino: vai para os blocos que não viraram passo
  const secs = (p: Block) => p.reps * p.steps.reduce((t, q) => t + (q.s ?? ((q.m ?? 0) / 1000) * (q.kind === 'pace' ? 300 : 360)), 0);
  const gaps = parts.filter((p) => 'gap' in p) as { gap: string }[], known = parts.reduce((t, p) => t + ('gap' in p ? 0 : secs(p)), 0);
  const left = x.minutos ? x.minutos * 60 - known : 0, each = gaps.length ? Math.max(60, Math.round(left / gaps.length / 60) * 60) : 0;
  const steps: Step[] = [], lines: string[] = [];
  for (const p of parts) {
    if ('gap' in p) {
      avisos.push(`"${p.gap}": não virou passo no relógio, vai como "Ver nota".`);
      const st: Step = { s: each, m: null, kind: 'livre', line: `- Ver nota ${hms(each)} ${FREE}` }; steps.push(st); lines.push(st.line); continue;
    }
    if (p.reps > 1) { if (lines.length && lines[lines.length - 1] !== '') lines.push(''); lines.push(`${p.reps}x`, ...p.steps.map((q) => q.line), ''); for (let i = 0; i < p.reps; i++) steps.push(...p.steps); }
    else { lines.push(...p.steps.map((q) => q.line)); steps.push(...p.steps); }
  }
  if (!lines.length && x.minutos) { const t = target('', x.sport, x.zona ?? 'Z2', false, lthr), st: Step = { s: Math.round(x.minutos * 60), m: null, kind: t.kind, lo: t.lo, hi: t.hi, line: `- ${hms(Math.round(x.minutos * 60))} ${t.t}` }; lines.push(st.line); steps.push(st); }
  if (raw.length && !gaps.length && x.minutos && Math.abs(left) > Math.max(300, x.minutos * 60 * 0.15)) avisos.push(`os blocos somam ${Math.round(known / 60)} min e a sessão diz ${x.minutos} min.`);
  if (safe) lines.forEach((l, i) => { lines[i] = l.replace(FREE, FREE_SAFE); });
  const desc = [...(notes.length ? [notes.map((v) => v.replace(/(\d)\s*x(?=\s|\d|$)/gi, '$1×')).join('. ')] : []), ...(lines.length ? ['', ...lines] : [])].join('\n').replace(/\n{3,}/g, '\n\n').trim();
  return { avisos, steps, event: {
    category: 'WORKOUT',
    start_date_local: `${x.date}T00:00:00`,
    type: x.sport === 'bike' ? 'Ride' : 'Run',
    name: (x.titulo ?? (x.sport === 'bike' ? 'Bike' : 'Corrida')).slice(0, 40),
    description: desc,
    external_id: `rec-${x.date}-${x.idx}`,
  } };
}
export const sessionToIcu = (x: IcuSession, lthr?: Lthr) => convert(x, lthr).event;

// ---------- conferência: o que o Intervals.icu entendeu × o que o plano pede ----------
type Doc = Record<string, any>;
const flat = (xs: Doc[] | undefined): Doc[] => (xs ?? []).flatMap((q) => (Array.isArray(q.steps) ? Array.from({ length: Math.max(1, Number(q.reps) || 1) }, () => flat(q.steps)).flat() : [q]));
const num = (v: any): [number, number] | null => { if (v == null) return null; const a = v.start ?? v.value, b = v.end ?? v.value; return typeof a === 'number' && typeof b === 'number' ? [Math.min(a, b), Math.max(a, b)] : null; };
/** Lista de problemas (vazia = certo) ou null quando o Intervals não devolveu os passos. */
export function checkDoc(steps: Step[], doc: Doc | null | undefined): string[] | null {
  if (!doc || !Array.isArray(doc.steps)) return null;
  const got = flat(doc.steps), bad: string[] = [];
  if (got.length !== steps.length) bad.push(`chegaram ${got.length} passos de ${steps.length}`);
  steps.forEach((e, i) => {
    const g = got[i]; if (!g) return;
    const n = `passo ${i + 1}`;
    if (e.s != null && Math.abs(Number(g.duration ?? 0) - e.s) > 1) bad.push(`${n}: duração ${g.duration ?? '–'} s, era ${e.s} s`);
    if (e.m != null && Math.abs(Number(g.distance ?? 0) - e.m) > 1) bad.push(`${n}: distância ${g.distance ?? '–'} m, era ${e.m} m`);
    if (e.kind !== 'livre' && (e.kind === 'pace' ? !(g.pace || g._pace) : !(g.hr || g._hr))) bad.push(`${n}: sem alvo de ${e.kind === 'pace' ? 'pace' : 'FC'}`);
    const r = num(g._hr); if (e.hi && r && r[1] > 60 && Math.abs(r[1] - e.hi) > 3) bad.push(`${n}: teto de FC ${Math.round(r[1])}, era ${e.hi}`);
  });
  return bad;
}
