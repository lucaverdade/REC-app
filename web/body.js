// Aba Corpo enxuta (24/12, pedido do Luca: "muita coisa, mal entro nessa tela"): um veredito, os 5 sinais da noite contra o normal
// dele e a Prontidão do mês. O resto abre em tela própria, com o período à escolha.
import { nf, fmtDay } from './charts.js';
import { ICON, readyColor } from './ui.js';
import { bandLine, longtrend, hrvTrendSec, foldNotes } from './trends.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const h2 = (h) => { if (h == null) return '–'; const m = Math.round(h * 60); return `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}`; };
const avg = (v) => { const x = v.filter((y) => y != null); return x.length ? x.reduce((a, b) => a + b, 0) / x.length : null; };
const brt = () => new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
const tipRow = (k, v) => `<div><span>${k}</span><b>${v}</b></div>`;

// bad: lado que pesa (−1 = baixo é ruim, +1 = alto é ruim)
const SIG = {
  hrv: { name: 'HRV', unit: 'ms', dec: 0, color: 'var(--hrv)', bad: -1, how: 'Variação entre batimentos durante o sono. Mais alto que o seu normal costuma ser corpo recuperado; queda por vários dias seguidos é carga, sono curto, álcool ou doença. Uma noite isolada diz pouco.' },
  rhr: { name: 'FC de repouso', unit: 'bpm', dec: 0, color: 'var(--rhr)', bad: 1, how: 'A menor média de batimentos da noite. Subir 3 ou mais acima do seu normal costuma acompanhar noite ruim, calor, álcool ou começo de doença. Cair devagar ao longo dos meses é ganho de base aeróbica.' },
  sleep: { name: 'Sono', unit: '', dec: 1, color: 'var(--sleep)', bad: -1, how: 'Horas dormidas, já com os cochilos. A linha é a sua base: as horas em que o seu HRV responde melhor. Barra escura: mais de 30 min abaixo da base.' },
  resp: { name: 'Respiração', unit: 'rpm', dec: 1, color: '#7fb8ff', bad: 1, how: 'Respirações por minuto durante o sono. É o sinal mais estável de todos: quando sobe junto com a FC de repouso por 2 dias, costuma ser começo de doença.' },
  stress: { name: 'Estresse', unit: '', dec: 0, color: '#d7a6c8', bad: 1, how: 'Média do estresse da Garmin no dia (0 a 100), medido pelo HRV com você acordado. O valor de ontem entra no REC de hoje.' },
};
const fmtV = (k, v) => (v == null ? '–' : k === 'sleep' ? h2(v) : nf(v, SIG[k].dec));

/** Estado de um dia contra a faixa normal: { cls: ok | bom | fora, txt }. */
function stateOf(k, x, need) {
  const v = x?.[k]; if (v == null) return null;
  if (k === 'sleep') { const d = Math.round((v - need) * 60); return d < -30 ? { cls: 'fora', txt: `${h2(-d / 60)} abaixo da base` } : { cls: d > 30 ? 'bom' : 'ok', txt: d > 30 ? 'acima da base' : 'na base' }; }
  const lo = x[`${k}Lo`], hi = x[`${k}Hi`]; if (lo == null) return { cls: 'ok', txt: 'sem faixa ainda' };
  if (v < lo) return { cls: SIG[k].bad < 0 ? 'fora' : 'bom', txt: 'abaixo do normal' };
  if (v > hi) return { cls: SIG[k].bad > 0 ? 'fora' : 'bom', txt: 'acima do normal' };
  return { cls: 'ok', txt: 'no normal' };
}
const lastWith = (days, k) => { for (let i = days.length - 1; i >= 0; i--) if (days[i][k] != null) return days[i]; return null; };

// linha pequena de 14 noites com a faixa normal atrás
function spark(days, k, need, cls) {
  const W = 84, H = 30, xs = days.slice(-14), v = xs.map((x) => x[k]);
  const lo = xs.map((x) => (k === 'sleep' ? need - 0.5 : x[`${k}Lo`])), hi = xs.map((x) => (k === 'sleep' ? need + 0.5 : x[`${k}Hi`]));
  const all = [...v, ...lo, ...hi].filter((q) => q != null); if (v.filter((q) => q != null).length < 2) return '<span class="sg-sp"></span>';
  const a = Math.min(...all), b = Math.max(...all), X = (i) => 3 + (i / (xs.length - 1)) * (W - 8), Y = (q) => H - 4 - ((q - a) / (b - a || 1)) * (H - 8);
  let d = '', pen = false; v.forEach((q, i) => { if (q == null) { pen = false; return; } d += `${pen ? 'L' : 'M'}${X(i).toFixed(1)},${Y(q).toFixed(1)}`; pen = true; });
  const bi = xs.map((_, i) => i).filter((i) => lo[i] != null && hi[i] != null);
  const band = bi.length > 1 ? `<polygon points="${bi.map((i) => `${X(i).toFixed(1)},${Y(hi[i]).toFixed(1)}`).join(' ')} ${[...bi].reverse().map((i) => `${X(i).toFixed(1)},${Y(lo[i]).toFixed(1)}`).join(' ')}"/>` : '';
  const li = v.reduce((m, q, i) => (q != null ? i : m), 0);
  return `<svg class="sg-sp" viewBox="0 0 ${W} ${H}" aria-hidden="true" style="--c:${SIG[k].color}">${band}<path d="${d}"/><circle cx="${X(li).toFixed(1)}" cy="${Y(v[li]).toFixed(1)}" r="3" class="is-${cls}"/></svg>`;
}

const moreRow = (href, icon, color, t, s, v = '') => `<a href="${href}"><i style="--ic:${color}">${ICON[icon] ?? ''}</i><span><b>${t}</b><small>${s}</small></span>${v ? `<em>${v}</em>` : ''}<u aria-hidden="true">›</u></a>`;

/** Os 5 sinais da noite de `today` contra o normal (Corpo e Recuperação). */
export function signalsHtml(t, today) {
  const days = t.days, need = t.sleepNeed;
  const night = lastWith(days, 'hrv')?.date ?? lastWith(days, 'sleep')?.date;
  const rows = Object.keys(SIG).map((k) => {
    // o estresse que conta no REC é o de ontem (o de hoje ainda está rolando)
    const x = k === 'stress' ? lastWith(days.filter((q) => q.date < today), k) : lastWith(days, k), st = stateOf(k, x, need);
    return { k, x, st };
  });
  const got = rows.filter((r) => r.st), okN = got.filter((r) => r.st.cls !== 'fora').length;
  return `<header class="cp-h"><h3>${night === today ? 'Sinais desta noite' : night ? `Sinais de ${fmtDay(night)}` : 'Sinais'}</h3><span>${okN} de ${got.length} no normal</span></header>
      <ul>${rows.map(({ k, x, st }) => `<li><a href="#tend/${k}">
        <span class="sg-n"><b>${SIG[k].name}${k === 'stress' ? ' <i>ontem</i>' : ''}</b><small class="is-${st?.cls ?? 'sem'}">${st?.txt ?? 'sem dado'}</small></span>
        ${spark(k === 'stress' ? days.filter((q) => q.date < today) : days, k, need, st?.cls ?? 'ok')}
        <span class="sg-v">${fmtV(k, x?.[k])}${SIG[k].unit ? `<small>${SIG[k].unit}</small>` : ''}</span></a></li>`).join('')}</ul>`;
}

export async function renderBody(screen, api) {
  document.documentElement.style.setProperty('--rec', 'var(--mute)');
  screen.innerHTML = '<header class="top"><h1>Corpo</h1></header><div class="cp"><section class="cp-hero skel" aria-hidden="true"></section><section class="card cp-sig skel"></section><section class="card skel sk-s"></section></div>';
  let t, rs;
  try { [t, rs] = await Promise.all([longtrend(api, 28), api('/api/ready-series?days=30')]); }
  catch (e) { if (e.message !== '401') screen.querySelector('.cp').innerHTML = `<p class="empty">Não carregou: ${esc(e.message)}</p>`; return; }
  const v = t.verdict, today = brt();
  const why = v?.reasons?.find((r) => r.bad) ?? v?.reasons?.[0];
  const rd = rs.days, aR = avg(rd.map((x) => x.ready)), aW = avg(rd.slice(-7).map((x) => x.ready)), ill = (t.illness ?? []).find((x) => !x.end);
  screen.querySelector('.cp').innerHTML = `
    <section class="cp-hero rise" style="--i:0">
      <p class="cp-k">Últimos 7 dias</p>
      <h2>${v ? esc(v.answer) : 'Ainda sem dados para comparar.'}</h2>
      ${why ? `<p class="cp-why">${esc(why.txt)}</p>` : ''}
      ${ill ? `<p class="cp-why">Doente desde ${fmtDay(ill.start)}.</p>` : ''}
    </section>
    <section class="card cp-sig rise" style="--i:1" aria-label="Sinais da noite">${signalsHtml(t, today)}</section>
    <a class="card cp-ready rise" style="--i:2" href="#tend/pront">
      <header class="cp-h"><h3>Prontidão</h3><span>${aW == null ? '' : `7 dias ${Math.round(aW)}%`}${aR == null ? '' : ` · 30 dias ${Math.round(aR)}%`}</span></header>
      <div class="cp-bars" aria-hidden="true">${rd.map((x) => `<i style="height:${x.ready == null ? 3 : Math.max(6, x.ready)}%;background:${x.ready == null ? 'var(--track)' : readyColor(x.ready)}"></i>`).join('')}</div>
      <p class="cp-x"><span>${fmtDay(rd[0].date)}</span><span>hoje</span></p>
    </a>
    <nav class="card cp-more rise" style="--i:3" aria-label="Mais do corpo">
      ${moreRow(`#sono/${today}`, 'moon', 'var(--sleep)', 'Última noite', 'Fases, horário e meta de hoje')}
      ${moreRow('#tend/stress31', 'wave', 'var(--warn)', 'Estresse acumulado', 'O último mês contra o seu normal')}
      ${moreRow('#experimentos', 'layers', 'var(--accent)', 'Experimentos', 'Teste um hábito e veja se mexe no REC')}
      ${moreRow('#tend/year', 'grid', 'var(--rec-green)', 'O ano em quadradinhos', 'REC, Strain ou sono, um por dia')}
    </nav>`;
}

// ---------- detalhe de um sinal: período, gráfico com a faixa normal e três números ----------
const PER = [[28, '1M'], [91, '3M'], [182, '6M'], [365, '1A']];
let per = (() => { try { const v = Number(localStorage.getItem('rec.bodyDays')); return PER.some(([d]) => d === v) ? v : 28; } catch { return 28; } })();
export const isSignal = (id) => id in SIG || id === 'pront';

export async function renderSignal(screen, api, id) {
  document.documentElement.style.setProperty('--rec', 'var(--mute)');
  const S = SIG[id] ?? { name: 'Prontidão e REC', color: '#b3a7e6', how: 'Prontidão é a nota do dia: junta o REC da manhã, o sono, a carga recente e os cochilos. Ela nunca passa do REC. A linha clara é o REC, que olha só para os sinais da noite. Uma noite no seu normal dá perto de 66. O histórico inteiro está na escala de 25/12.' };
  screen.innerHTML = `<header class="top"><a class="back-link" href="#tendencias">‹ Corpo</a></header>
    <h1 class="td-title">${S.name}</h1>
    <div class="seg" role="tablist">${PER.map(([d, l]) => `<button role="tab" data-p="${d}" aria-selected="${d === per}">${l}</button>`).join('')}</div>
    <section class="sd" id="sd"><p class="empty">Carregando…</p></section>
    ${id === 'hrv' ? '<section class="card block" id="hrvt"></section>' : ''}
    <section class="card sd-how"><h3>Como ler</h3><p>${S.how}</p></section>
    ${id === 'sleep' ? `<nav class="card cp-more">${moreRow(`#sono/${brt()}`, 'moon', 'var(--sleep)', 'Última noite', 'Fases, horário e meta de hoje')}</nav>` : ''}
    ${id === 'pront' ? `<nav class="card cp-more">${moreRow('#tend/calib', 'smile', 'var(--accent)', 'O REC acerta?', 'REC e Prontidão × como você se sentiu')}</nav>` : ''}`;
  foldNotes(screen);
  if (id === 'hrv') hrvTrendSec(screen, api);
  const draw = async () => {
    const box = screen.querySelector('#sd'), n = per;
    try { if (id === 'pront') drawReady(box, (await api(`/api/ready-series?days=${n}`)).days); else drawSignal(box, id, await longtrend(api, n), n); }
    catch (e) { box.innerHTML = `<p class="empty">Não carregou: ${esc(e.message)}</p>`; }
  };
  screen.querySelectorAll('[data-p]').forEach((b) => b.addEventListener('click', () => {
    per = Number(b.dataset.p); try { localStorage.setItem('rec.bodyDays', String(per)); } catch {}
    screen.querySelectorAll('[data-p]').forEach((x) => x.setAttribute('aria-selected', String(x === b)));
    draw();
  }));
  draw();
}
const big = (v, unit, sub) => `<p class="sd-big"><b>${v}</b>${unit ? `<i>${unit}</i>` : ''}</p><p class="sd-sub">${sub}</p>`;
const facts = (xs) => `<dl class="sd-f">${xs.map(([k, v, s]) => `<div><dt>${k}</dt><dd>${v}</dd>${s ? `<small>${s}</small>` : ''}</div>`).join('')}</dl>`;

function drawSignal(box, k, t, n) {
  const S = SIG[k], days = t.days.slice(-n), need = t.sleepNeed, vals = days.map((x) => x[k]), a = avg(vals), w = avg(vals.slice(-7)), last = [...days].reverse().find((x) => x[`${k}Lo`] != null);
  const st = days.map((x) => stateOf(k, x, need)).filter(Boolean), out = st.filter((x) => x.cls === 'fora').length;
  box.innerHTML = `${big(fmtV(k, a), S.unit, `média de ${PER.find(([d]) => d === n)?.[1] === '1A' ? '1 ano' : `${Math.round(n / 30.4)} ${n < 45 ? 'mês' : 'meses'}`}`)}<div class="sd-ch"></div>
    ${facts([['Últimos 7 dias', fmtV(k, w), S.unit], k === 'sleep' ? ['Sua base', h2(need), 'por noite'] : ['Seu normal', last ? `${fmtV(k, last[`${k}Lo`])}–${fmtV(k, last[`${k}Hi`])}` : '–', S.unit], [k === 'sleep' ? 'Noites curtas' : 'Fora do normal', String(out), `de ${st.length} dias`]])}`;
  bandLine(box.querySelector('.sd-ch'), { dates: days.map((x) => x.date), values: vals, color: S.color, height: 170, axes: true, label: S.name, sick: new Set(t.sick ?? []),
    ...(k === 'sleep' ? { bars: true, min: 0, ref: need, refLabel: h2(need), yTicks: [4], yFmt: (v) => `${v}h`, barColor: (v) => (v < need - 0.5 ? 'color-mix(in srgb, var(--sleep) 45%, #000)' : 'var(--sleep)') }
      : { lo: days.map((x) => x[`${k}Lo`]), hi: days.map((x) => x[`${k}Hi`]), area: false }),
    tip: (i) => tipRow(S.name, `${fmtV(k, vals[i])} ${S.unit}`) + (k === 'sleep' ? '' : tipRow('Faixa normal', `${fmtV(k, days[i][`${k}Lo`])}–${fmtV(k, days[i][`${k}Hi`])}`)) });
}
function drawReady(box, rd) {
  const a = avg(rd.map((x) => x.ready)), r = avg(rd.map((x) => x.rec)), w = avg(rd.slice(-7).map((x) => x.ready)), hi = rd.filter((x) => x.ready != null && x.ready >= 67).length, lo = rd.filter((x) => x.ready != null && x.ready <= 33).length;
  box.innerHTML = `${big(a == null ? '–' : Math.round(a), '%', `Prontidão média · REC médio ${r == null ? '–' : Math.round(r)}`)}<div class="sd-ch"></div>
    ${facts([['Últimos 7 dias', w == null ? '–' : `${Math.round(w)}%`, ''], ['Dias altos', String(hi), '67% ou mais'], ['Dias baixos', String(lo), '33% ou menos']])}`;
  bandLine(box.querySelector('.sd-ch'), { dates: rd.map((x) => x.date), values: rd.map((x) => x.ready), color: 'rgba(179,167,230,.95)', min: 0, max: 100, height: 170, axes: true, yTicks: [33, 67], label: 'Prontidão',
    extra: [{ values: rd.map((x) => x.rec), color: 'rgba(255,255,255,.32)', width: 1 }], dots: (v, i) => (i === rd.length - 1 ? readyColor(v) : null),
    tip: (i) => tipRow('Prontidão', rd[i].ready == null ? '–' : `${rd[i].ready}%`) + tipRow('REC', rd[i].rec ?? '–') });
}
