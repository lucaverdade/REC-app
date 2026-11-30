// Relatório de prova (30/11): lê o FIT de cada etapa e compara com o plano de prova (texto do prova.json).
// Tudo no navegador; o servidor só repassa o arquivo da Garmin.
import { loadLibs, fitFromZip, readFit } from './fit.js';

const W = { um: 1, dois: 2, duas: 2, 'três': 3, tres: 3, quatro: 4, cinco: 5, seis: 6, dez: 10 };
const num = (x) => (x == null ? null : /^\d+$/.test(x) ? Number(x) : W[x.toLowerCase()] ?? null);
const pace2s = (t) => { const [m, s] = t.split(':').map(Number); return m * 60 + s; };

/** Regras do plano, tiradas do texto: janela inicial, faixa de FC, teto, velocidade, meta de tempo. */
export function planRules(text) {
  if (!text) return {};
  const t = text.replace(/\s+/g, ' ');
  const r = {};
  let m = t.match(/(\d+|um|dois|duas|três|tres|quatro|cinco|seis|dez) primeiros (min|km) (?:de )?FC ?(?:≤|<=|até) ?(\d{3})/i) || t.match(/primeiros (\d+) (min|km) FC ?(?:≤|<=) ?(\d{3})/i);
  if (m) r.first = { n: num(m[1]), unit: m[2].toLowerCase(), max: Number(m[3]) };
  const ranges = [...t.matchAll(/FC (\d{3})[–-](\d{3})/g)].map((x) => [Number(x[1]), Number(x[2])]);
  if (ranges.length) r.range = ranges[ranges.length - 1];
  m = t.match(/(?:não passar de|freio em) (\d{3})/i); if (m) r.cap = Number(m[1]);
  m = t.match(/liberado até (\d{3}) só nos últimos (\d+) km/i); if (m) r.capEnd = { max: Number(m[1]), km: Number(m[2]) };
  m = t.match(/(\d{2})[–-](\d{2}) km\/h/); if (m) r.speed = [Number(m[1]), Number(m[2])];
  m = t.match(/Meta (\d+)[–-](\d+) min/i); if (m) r.time = [Number(m[1]), Number(m[2])];
  const paces = [...t.matchAll(/(\d:\d\d)[–-](\d:\d\d) ?\/ ?km/g)].map((x) => [pace2s(x[1]), pace2s(x[2])]);
  if (paces.length) r.pace = paces[paces.length > 1 ? 1 : 0];
  return r;
}

const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
const fmtPace = (s) => (s == null ? '–' : `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`);
export { fmtPace };

/** recs: [{t (s), hr, dist (m)}] em ordem. sport: corrida | bike | natacao. */
export function analyzeLeg(sport, recs, rules, legMin, legKm = null) {
  const R = recs.filter((x) => x.t != null);
  if (R.length < 10) return null;
  const t0 = R[0].t, T = R[R.length - 1].t - t0;
  const hasDist = R.filter((x) => x.dist != null).length > R.length / 2 && (R[R.length - 1].dist ?? 0) > 100;
  const D = hasDist ? R[R.length - 1].dist : null;
  const hrOf = (xs) => { const v = xs.map((x) => x.hr).filter((h) => h != null && h > 40); return v.length ? Math.round(avg(v)) : null; };
  // segundos acima de um valor de FC (cada amostra vale o tempo até a próxima, até 30 s)
  const secAbove = (xs, cap) => xs.reduce((a, x, i) => (x.hr != null && x.hr > cap && xs[i + 1] ? a + Math.min(30, xs[i + 1].t - x.t) : a), 0);
  // parciais: corrida por km, bike a cada 10 km, natação a cada 10 min
  const step = sport === 'corrida' ? 1000 : sport === 'bike' ? 10000 : null;
  const splits = [];
  if (step && hasDist) {
    let k = 1, i0 = 0;
    for (let i = 0; i < R.length; i++) {
      const last = i === R.length - 1;
      if ((R[i].dist ?? 0) >= k * step || last) {
        const seg = R.slice(i0, i + 1), dd = (R[i].dist ?? 0) - (R[i0].dist ?? 0), dt = R[i].t - R[i0].t;
        if (dd > step * 0.25) splits.push({ label: sport === 'corrida' ? `${k}` : `${(k - 1) * 10}–${Math.min(k * 10, Math.round((R[i].dist ?? 0) / 1000))}`, km: dd / 1000, sec: dt, hr: hrOf(seg),
          v: sport === 'corrida' ? dt / (dd / 1000) : (dd / 1000) / (dt / 3600) });
        i0 = i; k++;
      }
    }
  } else if (sport === 'natacao') {
    let k = 1, i0 = 0;
    for (let i = 0; i < R.length; i++) if (R[i].t - t0 >= k * 600 || i === R.length - 1) { splits.push({ label: `${(k - 1) * 10}–${Math.round((R[i].t - t0) / 60)}′`, sec: R[i].t - R[i0].t, hr: hrOf(R.slice(i0, i + 1)) }); i0 = i; k++; }
  }
  // metades (pela distância quando há; senão pelo tempo)
  const mid = hasDist ? R.findIndex((x) => (x.dist ?? 0) >= D / 2) : R.findIndex((x) => x.t - t0 >= T / 2);
  const h1 = R.slice(0, mid), h2 = R.slice(mid);
  const sp = (xs) => { if (!hasDist || xs.length < 2) return null; const dd = (xs[xs.length - 1].dist - xs[0].dist) / 1000, dt = xs[xs.length - 1].t - xs[0].t; return dd > 0 ? dd / (dt / 3600) : null; };
  const halves = { v1: sp(h1), v2: sp(h2), hr1: hrOf(h1), hr2: hrOf(h2) };
  // eficiência (velocidade ÷ FC): quanto caiu da 1ª para a 2ª metade
  halves.drift = halves.v1 && halves.v2 && halves.hr1 && halves.hr2 ? Math.round(((halves.v2 / halves.hr2) / (halves.v1 / halves.hr1) - 1) * 1000) / 10 : null;

  const checks = [];
  const mm = (s) => (s < 60 ? `${Math.round(s)} s` : `${Math.round(s / 60)} min`);
  // janela inicial
  let restFrom = 0;
  if (rules.first) {
    const f = rules.first;
    const end = f.unit === 'km' ? R.findIndex((x) => (x.dist ?? 0) >= f.n * 1000) : R.findIndex((x) => x.t - t0 >= f.n * 60);
    if (end > 0) {
      restFrom = end;
      const seg = R.slice(0, end), a = hrOf(seg), over = secAbove(seg, f.max);
      checks.push({ ok: over <= 60 ? true : over <= 180 ? null : false, txt: `${f.n} primeiros ${f.unit}: FC média ${a}${over > 30 ? `, ${mm(over)} acima de ${f.max}` : `, dentro do teto de ${f.max}`}` });
    }
  }
  const rest = R.slice(restFrom);
  if (rules.range) {
    const a = hrOf(rest), [lo, hi] = rules.range;
    checks.push({ ok: a >= lo && a <= hi ? true : Math.abs(a - (a < lo ? lo : hi)) <= 3 ? null : false, txt: `${restFrom ? 'Depois disso' : 'Etapa toda'}: FC média ${a} (plano ${lo}–${hi})` });
  }
  if (rules.pace && sport === 'corrida' && hasDist && rest.length > 2) {
    const dd = (rest[rest.length - 1].dist - rest[0].dist) / 1000, s = (rest[rest.length - 1].t - rest[0].t) / dd, [lo, hi] = rules.pace;
    checks.push({ ok: s >= lo - 5 && s <= hi + 5 ? true : Math.abs(s - (s < lo ? lo : hi)) <= 15 ? null : false, txt: `Ritmo ${restFrom ? 'depois disso' : ''} ${fmtPace(s)}/km (plano ${fmtPace(lo)}–${fmtPace(hi)})`.replace('  ', ' ') });
  }
  if (rules.cap) {
    let seg = rest, extra = '';
    if (rules.capEnd && hasDist) { const cut = R.findIndex((x) => (x.dist ?? 0) >= D - rules.capEnd.km * 1000); seg = R.slice(restFrom, cut > restFrom ? cut : R.length); extra = ` (fora os últimos ${rules.capEnd.km} km)`; }
    const over = secAbove(seg, rules.cap);
    checks.push({ ok: over <= 60 ? true : over <= 300 ? null : false, txt: over > 30 ? `${mm(over)} acima de ${rules.cap}${extra}` : `Sem passar de ${rules.cap}${extra}` });
    if (rules.capEnd && hasDist) {
      const cut = R.findIndex((x) => (x.dist ?? 0) >= D - rules.capEnd.km * 1000), o2 = cut > 0 ? secAbove(R.slice(cut), rules.capEnd.max) : 0;
      checks.push({ ok: o2 <= 60 ? true : o2 <= 300 ? null : false, txt: o2 > 30 ? `Últimos ${rules.capEnd.km} km: ${mm(o2)} acima de ${rules.capEnd.max}` : `Últimos ${rules.capEnd.km} km sem passar de ${rules.capEnd.max}` });
    }
  }
  if (rules.speed && sport === 'bike') {
    const km = legKm ?? (hasDist ? D / 1000 : null), v = km ? km / ((legMin ?? T / 60) / 60) : null, [lo, hi] = rules.speed;
    if (v) checks.push({ ok: v >= lo ? true : v >= lo - 1.5 ? null : false, txt: `Média ${v.toFixed(1).replace('.', ',')} km/h (plano ${lo}–${hi})` });
  }
  if (rules.time && legMin) {
    const [lo, hi] = rules.time;
    checks.push({ ok: legMin <= hi ? true : legMin <= hi + 3 ? null : false, txt: `Tempo ${Math.floor(legMin)}:${String(Math.round((legMin % 1) * 60)).padStart(2, '0')} (meta ${lo}–${hi} min)` });
  }
  const maxHr = Math.max(...R.map((x) => x.hr ?? 0)) || null;
  return { splits, halves, checks, maxHr, hasDist };
}

const cache = new Map();
export async function legRecs(api, id) {
  if (cache.has(id)) return cache.get(id);
  const libs = await loadLibs();
  const res = await api(`/api/fit/file?id=${id}`, { raw: true });
  const fit = fitFromZip(new Uint8Array(await res.arrayBuffer()), libs.unzipSync);
  if (!fit) throw new Error('arquivo sem .fit');
  const recs = readFit(fit, libs).recs.map((r) => ({ t: r.t, hr: r.hr, dist: r.dist }));
  cache.set(id, recs);
  return recs;
}
