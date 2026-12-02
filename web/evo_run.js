// Evolução → Capacidade (01/12): limiar, corrida depois da bike, durabilidade, recuperação da FC e pace corrigido pelo calor.
import { analyzePending, pace } from './analyze.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = (v, d = 0) => (v == null ? '–' : Number(v).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d }));
const dm = (iso) => `${iso.slice(8)}/${iso.slice(5, 7)}`;
const SP = { corrida: 'Corrida', bike: 'Bike' };
let cache = null;
const data = (api) => (cache ??= api('/api/run-analysis').finally(() => setTimeout(() => (cache = null), 60e3)));
const median = (v) => { if (!v.length) return null; const s = [...v].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };
const spark = (vals, color = 'var(--text-2)', zero = false) => {
  const v = vals.filter((x) => x != null); if (v.length < 2) return '';
  let lo = Math.min(...v), hi = Math.max(...v); if (zero) { lo = Math.min(lo, 0); hi = Math.max(hi, 0); }
  const W = 300, H = 52, x = (i) => (i / (vals.length - 1)) * W, y = (n) => H - 6 - ((n - lo) / Math.max(1e-6, hi - lo)) * (H - 12);
  const pts = vals.map((n, i) => (n == null ? null : [x(i), y(n)])).filter(Boolean), [lx, ly] = pts[pts.length - 1];
  return `<svg viewBox="0 0 ${W} ${H}" class="er-spark" preserveAspectRatio="none">${zero ? `<line x1="0" x2="${W}" y1="${y(0).toFixed(1)}" y2="${y(0).toFixed(1)}" class="er-zero"/>` : ''}<polyline points="${pts.map(([a, b]) => `${a.toFixed(1)},${b.toFixed(1)}`).join(' ')}" fill="none" stroke="${color}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/><circle cx="${lx.toFixed(1)}" cy="${ly.toFixed(1)}" r="3" fill="${color}"/></svg>`;
};
// 02/12: número grande no topo, frase embaixo, lista de treinos fechada
const hero = (num, unit, label) => `<div class="er-hero"><b>${num}</b>${unit ? `<small>${unit}</small>` : ''}<span>${label}</span></div>`;
const more = (n, html) => `<details class="er-more"><summary>${n} ${n === 1 ? 'treino' : 'treinos'}</summary>${html}</details>`;
const sgn = (v, d = 1) => `${v < 0 ? '−' : '+'}${nf(Math.abs(v), d)}`;
const load = async (box, id, fn) => {
  const sec = box.querySelector(`#${id}`); if (!sec) return;
  sec.innerHTML = '<p class="empty">Carregando…</p>';
  try { sec.innerHTML = fn(await data(window.__recApi)); } catch (e) { sec.innerHTML = `<p class="empty">Não carregou: ${esc(e.message)}</p>`; }
  return sec;
};
const pendingHtml = (d) => (d.pending ? `<p class="note">${d.pending} treinos de corrida e bike do último ano ainda não foram lidos. <button type="button" class="linkish" data-analyze>Analisar agora</button></p>` : '');
const bindPending = (sec, api, again) => sec?.querySelector('[data-analyze]')?.addEventListener('click', async (e) => {
  const b = e.currentTarget; b.disabled = true;
  await analyzePending(api, 400, (n, t) => { b.textContent = `Lendo ${n} de ${t}…`; });
  cache = null; again();
});

export async function thrSec(box, api) {
  window.__recApi = api;
  await load(box, 'thr', (d) => {
    if (!d.thresholds.length) return '<p class="empty">Nenhum teste salvo. Abra o treino do teste de 30 min e toque em "Calcular limiar".</p>';
    const by = (sp) => d.thresholds.filter((t) => t.sport === sp);
    return ['corrida', 'bike'].filter((sp) => by(sp).length).map((sp) => { const [t, p] = by(sp);
      return `<div class="er-thr"><b>${SP[sp]}</b><span>FC de limiar <em>${t.lthr}</em>${p ? ` (antes ${p.lthr})` : ''}</span><span>${sp === 'corrida' ? `Pace <em>${pace(t.pace)}/km</em>${p?.pace ? ` (antes ${pace(p.pace)})` : ''}` : `Velocidade <em>${nf(t.kmh, 1)} km/h</em>`}</span><small>${dm(t.date)}</small></div>`; }).join('');
  });
}
export async function brickSec(box, api) {
  window.__recApi = api;
  await load(box, 'brick', (d) => {
    const b = d.bricks; if (!b.length) return '<p class="empty">Nenhuma corrida logo depois da bike no último ano.</p>';
    const last = b.slice(-8).reverse(), recent = median(b.slice(-4).map((x) => x.cost)), old = b.length >= 8 ? median(b.slice(0, 4).map((x) => x.cost)) : null;
    return `${hero(sgn(recent), '%', 'eficiência correndo depois da bike, contra descansado')}<p class="bb-ans">${recent < 0 ? `Correndo depois da bike você fica ~${nf(Math.abs(recent), 1)}% menos eficiente que descansado, na mesma FC.` : 'Depois da bike você corre tão eficiente quanto descansado.'}${old != null ? ` No começo do período: ${old > 0 ? '+' : '−'}${nf(Math.abs(old), 1)}%.` : ''}</p>
      ${spark(b.map((x) => x.cost), 'var(--text-2)', true)}
      ${more(last.length, `<ul class="er-list">${last.map((x) => `<li><span>${dm(x.date)}</span><span>${x.bikeMin}′ → ${x.runMin}′</span><span>${pace(x.pace)} · FC ${x.hr}</span><b>${x.cost < 0 ? '−' : '+'}${nf(Math.abs(x.cost), 1)}%</b></li>`).join('')}</ul>`)}
      <p class="note">Eficiência = velocidade ÷ FC (pace corrigido pelo calor quando há clima), contra a mediana das suas corridas descansadas dos 120 dias anteriores com FC média e duração parecidas (sem 3 assim, a corrida não entra). Quanto mais perto de 0, menos a bike te custa.</p>`;
  });
}
export async function duraSec(box, api) {
  window.__recApi = api;
  const sec = await load(box, 'dura', (d) => {
    const x = d.durability; if (!x.length) return `<p class="empty">Nenhum treino de 90 min ou mais lido ainda.</p>${pendingHtml(d)}`;
    const last = x.slice(-10).reverse();
    const dm5 = median(x.slice(-5).map((v) => v.decoup));
    return `${hero(nf(Math.max(0, dm5), 1), '%', 'queda de eficiência depois da 1ª hora (mediana dos 5 últimos)')}<p class="bb-ans">${(() => { const m = dm5; return m <= 5 ? `Nos últimos longões a eficiência caiu ~${nf(Math.max(0, m), 1)}% depois da 1ª hora: boa base aeróbica (até 5%).` : `Nos últimos longões a eficiência caiu ~${nf(m, 1)}% depois da 1ª hora: acima de 5%, a base aeróbica ainda segura pouco o fim.`; })()}</p>
      ${spark(x.map((v) => v.decoup), 'var(--text-2)', true)}
      ${more(last.length, `<ul class="er-list">${last.map((v) => `<li><span>${dm(v.date)}</span><span>${SP[v.sport]} ${v.min}′${v.indoor ? ' (indoor)' : ''}</span><span>FC ${v.hrA} → ${v.hrB}</span><b>${v.decoup > 0 ? '−' : '+'}${nf(Math.abs(v.decoup), 1)}%</b></li>`).join('')}</ul>`)}
      <p class="note">Velocidade ÷ FC dos minutos 10–60 contra o resto do treino. Bike na rua sofre com vento e subida: compare mais entre treinos parecidos ou no rolo.</p>${pendingHtml(d)}`;
  });
  bindPending(sec, api, () => duraSec(box, api));
}
export async function hrrSec(box, api) {
  window.__recApi = api;
  const sec = await load(box, 'hrr', (d) => {
    const x = d.hrr; if (x.length < 2) return `<p class="empty">Precisa de treinos com paradas gravadas depois de esforço forte (intervalos com descanso parado, ou o relógio gravando 1 min depois de terminar). Com pausa automática ligada, a parada não é gravada.</p>${pendingHtml(d)}`;
    // mediana por mês
    const months = [...new Set(x.map((v) => v.date.slice(0, 7)))].slice(-8);
    const mm = months.map((m) => median(x.filter((v) => v.date.startsWith(m)).map((v) => v.drop)));
    return `${hero(`−${nf(median(x.slice(-6).map((v) => v.drop)))}`, 'bpm', 'queda da FC no 1º minuto depois de parar')}<p class="bb-ans">FC caindo ~${nf(median(x.slice(-6).map((v) => v.drop)))} bpm no 1º minuto nos últimos treinos${mm.length >= 3 ? ` (há ${mm.length} meses: ${nf(mm[0])})` : ''}. Mais queda = coração voltando mais rápido.</p>
      ${spark(mm, 'var(--hrv)')}
      ${more(Math.min(6, x.length), `<ul class="er-list">${x.slice(-6).reverse().map((v) => `<li><span>${dm(v.date)}</span><span>${SP[v.sport]}</span><span>${v.n} ${v.n === 1 ? 'parada' : 'paradas'}</span><b>−${v.drop} bpm</b></li>`).join('')}</ul>`)}
      <p class="note">Quanto a FC cai em 60 s depois de parar um esforço forte (≥ 85% da FC máx. do treino). Uma queda menor que o seu normal pode ser cansaço.</p>${pendingHtml(d)}`;
  });
  bindPending(sec, api, () => hrrSec(box, api));
}
export async function heatSec(box, api) {
  window.__recApi = api;
  await load(box, 'rheat', (d) => {
    const x = d.heat; if (!x.length) return '<p class="empty">Sem corridas na rua com clima nos últimos 6 meses.</p>';
    const last = x.slice(-10).reverse(), hot = x.filter((v) => v.pct >= 2);
    const avg = hot.length ? hot.reduce((a, v) => a + v.pct, 0) / hot.length : 0;
    return `${hero(`+${nf(avg, 1)}`, '%', 'quanto o calor custou no pace nos dias quentes')}<p class="bb-ans">${hot.length} de ${x.length} corridas na rua nos últimos 6 meses foram em calor que pesa (2% ou mais).${hot.length ? ` Nelas, o calor custou em média ${nf(hot.reduce((a, v) => a + v.pct, 0) / hot.length, 1)}% no pace.` : ''}</p>
      ${spark(x.map((v) => v.pct), 'var(--strain)')}
      ${more(last.length, `<ul class="er-list">${last.map((v) => `<li><span>${dm(v.date)}</span><span>${nf(v.temp)}° / orv. ${nf(v.dew)}°</span><span>${pace(v.pace)} → <em>${pace(v.adj)}</em></span><b>${v.pct > 0.2 ? `+${nf(v.pct, 1)}%` : '0%'}</b></li>`).join('')}</ul>`)}
      <p class="note">Temperatura e ponto de orvalho na hora do treino (Open-Meteo; no local do relógio quando o arquivo tem GPS, senão Brasília). Pace corrigido = o que o mesmo esforço daria num dia neutro (regra de temperatura + orvalho usada por treinadores de corrida).</p>`;
  });
}
