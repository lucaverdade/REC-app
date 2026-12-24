// Conferência do plano da semana (24/12): usada no relatório e em `node scripts/conferir_plano.ts <segunda>` antes de publicar.
import { convert, type Lthr } from './icu.ts';
type Ses = { modalidade?: string; titulo?: string; minutos?: number; zona?: string; blocos?: string | string[]; detalhe?: string; nota?: string; pulado?: boolean };
type PlanFile = { notas?: string; dias?: Record<string, Ses[]> };
const isRun = (m: string) => /corrid|run/i.test(m), isBike = (m: string) => /bike|cicl/i.test(m);
export function checkPlan(p: PlanFile, from = '0000', lthr?: Lthr): string[] {
  const out: string[] = [];
  if ((p.notas ?? '').length > 300) out.push(`"notas" da semana com ${p.notas!.length} letras: deixe até 300 e passe as revisões para "mudancas".`);
  for (const [d, xs] of Object.entries(p.dias ?? {})) {
    if (d < from) continue;
    (xs ?? []).forEach((s, idx) => {
      if (s.pulado) return;
      const n = `${d.slice(8)}/${d.slice(5, 7)} · ${s.titulo ?? s.modalidade}`, m = String(s.modalidade ?? '');
      if (isRun(m) || isBike(m)) for (const a of convert({ date: d, idx, sport: isBike(m) ? 'bike' : 'corrida', titulo: s.titulo ?? null, minutos: s.minutos ?? null, zona: s.zona ?? null, blocos: s.blocos ?? null, detalhe: s.detalhe ?? null }, lthr).avisos) out.push(`${n}: ${a}`);
      if (/\b(segunda|ter[çc]a|quarta|quinta|sexta|s[áa]bado|domingo|ontem|amanh[ãa])\b(?!\s+(s[ée]rie|volta|repeti))/i.test(s.nota ?? '')) out.push(`${n}: a nota cita um dia; se o Luca mover o treino, ela fica errada.`);
    });
  }
  return out;
}
/** Notas antigas ("Ajuste de 23/12: … Revisão de 20/12: …") → resumo + mudanças por data. */
export function splitNotes(notas: string | null | undefined, mud?: { data?: string; texto?: string }[]) {
  const parts = String(notas ?? '').split(/(?=(?:Ajuste|Revisão) de \d{1,2}\/\d{1,2})/).map((x) => x.trim()).filter(Boolean);
  const resumo = parts.filter((x) => !/^(Ajuste|Revisão) de/.test(x)).join(' ') || null;
  const old = parts.filter((x) => /^(Ajuste|Revisão) de/.test(x)).map((x) => { const m = x.match(/^(?:Ajuste|Revisão) de (\d{1,2}\/\d{1,2})[^:]*:\s*(.*)$/s); return { data: m?.[1] ?? '', texto: m?.[2] ?? x }; });
  const br = (d: string) => (/^\d{4}-\d\d-\d\d$/.test(d) ? `${d.slice(8)}/${d.slice(5, 7)}` : d);
  return { resumo, mudancas: [...(mud ?? []).filter((x) => x?.texto).map((x) => ({ data: br(String(x.data ?? '')), texto: String(x.texto) })), ...old] };
}
