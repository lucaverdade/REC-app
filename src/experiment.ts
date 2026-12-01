// Experimentos (01/12): testar um hábito por N dias e comparar com as 4 semanas antes.
// O efeito de um dia é lido na manhã seguinte (REC, HRV da noite, FC de repouso, sono), como em "O que mexe no meu REC".
// Só contam os dias em que o combinado foi cumprido (evitar: hábito não marcado; fazer: marcado). Dias doentes ficam fora.
// "Passa do normal" = diferença maior que 2 erros-padrão (Welch) com pelo menos 7 dias cumpridos.

export interface ExpDay { date: string; tags: string[]; next: { rec: number | null; hrv: number | null; rhr: number | null; sleep: number | null }; load: number }
export interface ExpDef { habit: string; mode: 'evitar' | 'fazer'; start: string; days: number }
export const METRICS = [
  { k: 'rec', label: 'REC', unit: '', good: 1, dec: 0 },
  { k: 'hrv', label: 'HRV da noite', unit: ' ms', good: 1, dec: 0 },
  { k: 'rhr', label: 'FC de repouso', unit: ' bpm', good: -1, dec: 1 },
  { k: 'sleep', label: 'Sono', unit: ' h', good: 1, dec: 2 },
] as const;

const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
const sd = (v: number[]) => { const m = mean(v); return Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / Math.max(1, v.length - 1)); };
const addD = (iso: string, n: number) => { const t = new Date(iso + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };

export function analyzeExperiment(def: ExpDef, days: ExpDay[], today: string) {
  const end = addD(def.start, def.days - 1);
  const by = new Map(days.map((d) => [d.date, d]));
  const kept = (d: ExpDay) => (def.mode === 'evitar' ? !d.tags.includes(def.habit) : d.tags.includes(def.habit));
  const sick = (d: ExpDay) => d.tags.includes('doente');
  const before: ExpDay[] = [], during: ExpDay[] = [];
  let elapsed = 0, keptN = 0, broke: string[] = [];
  for (let k = 28; k >= 1; k--) { const d = by.get(addD(def.start, -k)); if (d && !sick(d)) before.push(d); }
  // o dia de hoje ainda não tem a manhã seguinte: conta até ontem
  for (let k = 0; k < def.days; k++) {
    const date = addD(def.start, k); if (date >= today) break;
    elapsed++;
    const d = by.get(date); if (!d) continue;
    if (kept(d)) { keptN++; if (!sick(d)) during.push(d); } else broke.push(date);
  }
  const metrics = METRICS.map((m) => {
    const a = before.map((d) => d.next[m.k]).filter((v): v is number => v != null);
    const b = during.map((d) => d.next[m.k]).filter((v): v is number => v != null);
    if (a.length < 7 || b.length < 3) return { ...m, before: a.length ? mean(a) : null, during: b.length ? mean(b) : null, n: [a.length, b.length], diff: null, se: null, verdict: 'pouco' as const };
    const diff = mean(b) - mean(a), se = Math.sqrt(sd(a) ** 2 / a.length + sd(b) ** 2 / b.length);
    const t = se > 0 ? diff / se : 0;
    const verdict = b.length < 7 ? 'pouco' as const : Math.abs(t) >= 2 ? (Math.sign(diff) === m.good ? 'melhor' as const : 'pior' as const) : 'igual' as const;
    return { ...m, before: mean(a), during: mean(b), n: [a.length, b.length], diff, se, dayToDay: sd(a), verdict };
  });
  const loadB = before.length ? mean(before.map((d) => d.load)) : null, loadD = during.length ? mean(during.map((d) => d.load)) : null;
  const loadShift = loadB && loadD != null ? (loadD - loadB) / loadB : null;
  // como o hábito aparecia antes (para saber se a mudança é grande): % de dias com o hábito nas 4 semanas
  const habitBefore = before.length ? before.filter((d) => d.tags.includes(def.habit)).length / before.length : null;
  return {
    end, elapsed, keptN, broke, status: today > end ? 'fim' : today < def.start ? 'agendado' : 'em_curso',
    metrics, load: { before: loadB, during: loadD, shift: loadShift }, habitBefore, nBefore: before.length, nDuring: during.length,
  };
}
