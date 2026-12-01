// Análises de treino (01/12): roda o arquivo do relógio no navegador e guarda o resultado no servidor.
// - analyzePending: treinos ainda sem análise (recuperação da FC e durabilidade), alguns por vez.
// - activityAnalysisHtml/bindActivityAnalysis: cartão "Análise" na tela do treino (calor, depois da bike,
//   recuperação da FC, durabilidade, carbo do treino e teste de limiar).
import { loadLibs, fitFromZip, readFit } from './fit.js';
import { hrRecovery, durability, thresholdTest, frielZones } from './fitmetrics.js';
import { cardHead } from './ui.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = (v, d = 0) => (v == null ? '–' : Number(v).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d }));
export const pace = (s) => (s == null ? '–' : `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`);

async function readActivity(api, id) {
  const libs = await loadLibs();
  const res = await api(`/api/fit/file?id=${encodeURIComponent(id)}`, { raw: true });
  const fit = fitFromZip(new Uint8Array(await res.arrayBuffer()), libs.unzipSync);
  if (!fit) throw new Error('sem arquivo');
  return readFit(fit, libs);
}
async function analyzeOne(api, item) {
  let body = { id: item.id };
  try {
    const f = await readActivity(api, item.id);
    const h = hrRecovery(f.recs, item.sport), d = durability(f.recs, item.sport);
    body = { id: item.id, hrr60: h?.drop ?? null, hrr_n: h?.n ?? 0, decoup: d?.decoup ?? null, hrA: d?.hrA ?? null, hrB: d?.hrB ?? null, min: d?.min ?? null, lat: f.start?.lat ?? null, lon: f.start?.lon ?? null };
  } catch (e) { if (!/sem arquivo|404/.test(String(e?.message))) throw e; } // sem arquivo: marca como visto e segue
  await api('/api/act-metrics', { method: 'POST', body: JSON.stringify(body) });
  return body;
}
let running = false;
export async function analyzePending(api, limit = 3, onProgress) {
  if (running) return 0; running = true;
  let done = 0;
  try {
    const { items } = await api(`/api/act-metrics/pending?limit=${limit}`);
    for (const it of items) { try { await analyzeOne(api, it); done++; onProgress?.(done, items.length); } catch { break; } }
  } catch { /* sem rede */ } finally { running = false; }
  return done;
}

const FUEL_DONE = [['sim', 'Cumpri'], ['menos', 'Menos'], ['nao', 'Não comi']];
export const fuelLine = (f) => (f ? `Carbo: ${f.gph} g/h · ${f.total} g${f.garrafas || f.geis ? ` (${[f.garrafas ? `${f.garrafas} ${f.garrafas === 1 ? 'garrafa' : 'garrafas'}` : '', f.geis ? `${f.geis} ${f.geis === 1 ? 'gel' : 'géis'}` : ''].filter(Boolean).join(' + ')})` : ''}` : '');

export function activityAnalysisHtml(a) {
  const m = a.metrics ?? {}, rows = [];
  if (m.heatPct != null && a.km && a.min) {
    const p = (a.min * 60) / a.km, adj = p / (1 + m.heatPct / 100);
    rows.push(['Calor', m.heatPct > 0.2 ? `${nf(m.temp)} °C, orvalho ${nf(m.dew)} °C: ${nf(m.heatPct, 1)}% mais lento. ${pace(p)}/km equivale a <b>${pace(adj)}/km</b> num dia neutro.` : `${nf(m.temp)} °C, orvalho ${nf(m.dew)} °C: sem efeito do calor.`]);
  }
  if (a.brick) {
    const b = a.brick;
    rows.push(['Depois da bike', `${b.bikeMin} min de bike antes. ${pace(b.pace)}/km com FC ${b.hr}; descansado, na mesma FC, você corre ~${pace(b.freshPace)}/km. <b>${b.cost < 0 ? `Custo da bike ${nf(Math.abs(b.cost), 1)}%` : `Sem custo: +${nf(b.cost, 1)}% (mais eficiente que descansado)`}</b>.`]);
  }
  if (m.analyzed) {
    if (m.hrrN > 0) rows.push(['Recuperação da FC', `Caiu <b>${m.hrr60} bpm</b> no 1º minuto depois de parar${m.hrrN > 1 ? ` (mediana de ${m.hrrN} paradas)` : ''}.`]);
    if (m.decoup != null) rows.push(['Durabilidade', `1ª hora FC ${m.hrA}, depois ${m.hrB}. Eficiência <b>${m.decoup > 0 ? '−' : '+'}${nf(Math.abs(m.decoup), 1)}%</b> da 1ª hora para o resto${Math.abs(m.decoup) <= 5 ? ' (até 5% é sinal de boa base aeróbica)' : ''}.`]);
  }
  // carbo só quando pedir (01/12): fechado por padrão
  const fuel = a.plan?.fuel ? `<details class="an-fuel"${a.fuelDone ? ' open' : ''}><summary>Carbo do treino</summary><p>${esc(fuelLine(a.plan.fuel))}</p><div class="seg seg-sm" data-fuel="${a.plan.idx}" data-date="${a.date}" data-planned="${a.plan.fuel.total}">${FUEL_DONE.map(([v, l]) => `<button type="button" data-fd="${v}" aria-selected="${a.fuelDone === v}">${l}</button>`).join('')}</div></details>` : '';
  const canTest = (a.sport === 'corrida' || a.sport === 'bike') && a.min >= 30 && a.min <= 90;
  if (!rows.length && !fuel && !canTest && m.analyzed) return '';
  return `<section class="card an-card">${cardHead('pulse', 'Análise')}
    ${rows.length ? `<ul class="an-rows">${rows.map(([k, v]) => `<li><span>${k}</span><p>${v}</p></li>`).join('')}</ul>` : ''}
    ${!m.analyzed && (a.sport === 'corrida' || a.sport === 'bike') ? '<p class="note an-wait">Lendo o arquivo do relógio…</p>' : ''}
    ${fuel}
    ${canTest ? `<div class="an-test">${a.testCandidate ? '<p class="note">Parece um teste de limiar.</p>' : ''}<button type="button" class="btn ghost" data-test>Calcular limiar (teste de 30 min)</button><div class="an-test-out"></div></div>` : ''}
  </section>`;
}

export function bindActivityAnalysis(screen, api, a, rerender) {
  // análise do arquivo na hora, se ainda não feita
  if (!a.metrics?.analyzed && (a.sport === 'corrida' || a.sport === 'bike') && a.min >= 20) {
    analyzeOne(api, { id: a.id, sport: a.sport }).then(() => rerender()).catch(() => { const w = screen.querySelector('.an-wait'); if (w) w.textContent = 'Não deu para ler o arquivo do relógio.'; });
  }
  screen.querySelector('[data-fuel]')?.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-fd]'); if (!b) return;
    const box = e.currentTarget, v = b.getAttribute('aria-selected') === 'true' ? null : b.dataset.fd;
    box.querySelectorAll('button').forEach((x) => x.setAttribute('aria-selected', String(x === b && v != null)));
    try { await api('/api/fuel', { method: 'POST', body: JSON.stringify({ date: box.dataset.date, idx: Number(box.dataset.fuel), done: v, planned: Number(box.dataset.planned) }) }); } catch {}
  });
  screen.querySelector('[data-test]')?.addEventListener('click', async (e) => {
    const out = screen.querySelector('.an-test-out'); e.currentTarget.disabled = true; out.innerHTML = '<p class="note">Lendo o arquivo…</p>';
    try {
      const f = await readActivity(api, a.id), t = thresholdTest(f.recs, a.sport);
      if (!t) throw new Error('treino sem 30 min contínuos');
      const z = frielZones(t.lthr, t.pace, a.sport), prev = a.threshold;
      out.innerHTML = `<div class="an-thr"><div><small>FC de limiar</small><b>${t.lthr}</b>${prev ? `<em>antes ${prev.lthr}</em>` : ''}</div>
        <div><small>${a.sport === 'corrida' ? 'Pace de limiar' : 'Velocidade do teste'}</small><b>${a.sport === 'corrida' ? `${pace(t.pace)}/km` : `${nf(t.kmh, 1)} km/h`}</b>${prev ? `<em>antes ${a.sport === 'corrida' ? `${pace(prev.pace)}/km` : `${nf(prev.kmh, 1)} km/h`}</em>` : ''}</div></div>
        <p class="note">Melhor bloco de 30 min (a partir do minuto ${t.startMin}); FC de limiar = média dos últimos 20 min. Zonas de Joe Friel:</p>
        <ul class="an-z">${z.map((x) => `<li><span>Z${x.z}</span><b>${x.lo == null ? `até ${x.hi}` : x.z === 5 ? `${x.lo}+` : `${x.lo}–${x.hi}`} bpm</b>${x.paceLo != null || x.paceHi != null ? `<em>${x.paceHi == null ? `acima de ${pace(x.paceLo)}` : x.paceLo == null ? `abaixo de ${pace(x.paceHi)}` : `${pace(x.paceLo)}–${pace(x.paceHi)}`}/km</em>` : ''}</li>`).join('')}</ul>
        <button type="button" class="btn" data-save-thr>Salvar como limiar</button>
        <p class="note">Salvar guarda no REC (Evolução e relatório do treinador). Para o relógio usar, troque as zonas no Garmin Connect (Zonas de FC → por limiar).</p>`;
      out.querySelector('[data-save-thr]').addEventListener('click', async (ev) => {
        try { await api('/api/threshold', { method: 'POST', body: JSON.stringify({ date: a.date, sport: a.sport, lthr: t.lthr, pace: t.pace, kmh: t.kmh, id: a.id }) }); ev.currentTarget.textContent = 'Salvo'; ev.currentTarget.disabled = true; } catch { ev.currentTarget.textContent = 'Não salvou'; }
      });
    } catch (err) { out.innerHTML = `<p class="note">Não deu: ${esc(err.message)}.</p>`; }
  });
}
