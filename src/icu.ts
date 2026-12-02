// Plano → Intervals.icu → relógio (02/12). Converte os `blocos` do plano no formato de treino do Intervals.icu
// (uma linha por passo: "- 15m Z2 HR"; repetição: linha "3x" e os passos dela). Só bike e corrida.
// O Intervals.icu manda para o Garmin Connect os próximos ~7 dias e atualiza quando o evento muda.

export interface IcuSession { date: string; idx: number; sport: 'bike' | 'corrida'; titulo: string | null; minutos: number | null; zona: string | null; blocos: string | string[] | null; detalhe: string | null }

const dur = (n: number, u: string) => (/^(h)$/i.test(u) ? `${n}h` : /^(s|")$/i.test(u) ? `${n}s` : `${n}m`);
// alvo: "Z2" → "Z2 HR"; "Z1–Z2" → "Z1-Z2 HR"; pace "4:30-4:40/km" → "4:30-4:40/km Pace"
function target(t: string | undefined, fallback: string | null): string {
  const z = (t ?? fallback ?? '').replace(/–/g, '-').match(/Z(\d)(?:\s*-\s*Z?(\d))?/i);
  if (z) return `Z${z[1]}${z[2] ? `-Z${z[2]}` : ''} HR`;
  const p = (t ?? '').match(/(\d:\d\d)(?:\s*-\s*(\d:\d\d))?\s*\/\s*km/);
  if (p) return `${p[1]}${p[2] ? `-${p[2]}` : ''}/km Pace`;
  return fallback ? target(fallback, null) : '';
}

/** Um bloco do plano → linhas do Intervals.icu. Devolve null se não entender (vai como texto). */
export function blockToIcu(b: string, zona: string | null): string[] | null {
  const s = b.trim().replace(/×/g, 'x').replace(/’|′/g, "'").replace(/″/g, '"');
  // repetição: 3x8' Z4 r2' Z1 | 4x5min Z4 / 2min Z1 | 6x30" Z5 r1' Z1
  let m = s.match(/^(\d+)\s*x\s*(\d+)\s*('|min|m|h|s|")\s*([^r/]*?)\s*(?:(?:r|rec|\/)\s*(\d+)\s*('|min|m|s|")\s*(.*))?$/i);
  if (m) {
    const on = `- ${dur(+m[2], m[3])} ${target(m[4], zona)}`.trim();
    const off = m[5] ? `- ${dur(+m[5], m[6])} ${target(m[7] || 'Z1', null)}`.trim() : null;
    return [`${m[1]}x`, on, ...(off ? [off] : []), ''];
  }
  // passo simples: 15' Z2 | 40min Z1–Z2 | 1h Z2 | 10' solto
  m = s.match(/^(\d+)\s*('|min|m|h|s|")\s*(.*)$/i);
  if (m) {
    const tg = target(m[3], /solto|leve|aquec|desaq/i.test(m[3]) ? 'Z1' : zona);
    return [`- ${dur(+m[1], m[2])} ${tg}`.trim()];
  }
  return null;
}

export function sessionToIcu(x: IcuSession) {
  const raw = Array.isArray(x.blocos) ? x.blocos : x.blocos ? String(x.blocos).split(/\n|\s·\s|;\s/) : [];
  const lines: string[] = [], notes: string[] = [];
  for (const b of raw.map((v) => String(v).trim()).filter(Boolean)) { const l = blockToIcu(b, x.zona); if (l) lines.push(...l); else notes.push(b); }
  if (!lines.length && x.minutos) lines.push(`- ${Math.round(x.minutos)}m ${target(undefined, x.zona) || 'Z2 HR'}`);
  const desc = [...(notes.length ? [notes.join('. ')] : []), ...(lines.length ? ['', ...lines] : [])].join('\n').replace(/\n{3,}/g, '\n\n').trim();
  return {
    category: 'WORKOUT',
    start_date_local: `${x.date}T00:00:00`,
    type: x.sport === 'bike' ? 'Ride' : 'Run',
    name: (x.titulo ?? (x.sport === 'bike' ? 'Bike' : 'Corrida')).slice(0, 40),
    description: desc,
    external_id: `rec-${x.date}-${x.idx}`,
  };
}
