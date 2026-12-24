// Nutrição e peso (30/11): gasto (Garmin) × consumo (refeições registradas aos poucos), macros e peso.
// As refeições entram coladas do que a IA respondeu sobre a foto do prato (ou digitadas).
import { ICON, cardHead, heroRing, animateRings, countUp } from './ui.js';
import { foldNotes } from './trends.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const n0 = (v) => (v == null ? '–' : Math.round(v).toLocaleString('pt-BR'));
const n1 = (v) => (v == null ? '–' : (Math.round(v * 10) / 10).toLocaleString('pt-BR'));
const addD = (iso, k) => { const t = new Date(iso + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() + k); return t.toISOString().slice(0, 10); };
const todayIso = () => new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
const fmt = (iso, o = { weekday: 'long', day: 'numeric', month: 'long' }) => { const s = new Date(iso + 'T12:00:00').toLocaleDateString('pt-BR', o).replace('.', ''); return s[0].toUpperCase() + s.slice(1); };
const C_IN = '#ff8a4c', C_P = '#74e6ff', C_C = '#ffd166', C_G = '#d98aa6';

export const AI_PROMPT = 'Analise a foto do meu prato e responda só uma linha, sem mais nada, neste formato: Nome do prato | kcal | P g | C g | G g. Exemplo: Frango com arroz e feijão | 650 kcal | P 45 g | C 70 g | G 18 g';

/** Lê a resposta da IA: "Nome | 650 kcal | P 45 g | C 70 g | G 18 g", JSON ou texto solto com kcal/proteína/carbo/gordura. */
export function parseMeal(text) {
  const t = String(text ?? '').trim(); if (!t) return null;
  try { const j = JSON.parse(t); const o = Array.isArray(j) ? j[0] : j;
    const g = (...ks) => { for (const k of ks) for (const kk of Object.keys(o)) if (kk.toLowerCase() === k) return Number(String(o[kk]).replace(',', '.')); return null; };
    return { name: o.nome ?? o.name ?? o.prato ?? '', kcal: g('kcal', 'calorias', 'calories', 'energia'), p: g('p', 'proteina', 'proteína', 'protein', 'proteinas'), c: g('c', 'carbo', 'carboidratos', 'carbs', 'carbohydrates'), g: g('g', 'gordura', 'gorduras', 'fat', 'lipidios') };
  } catch { /* não é JSON */ }
  const num = (re) => { const m = re.exec(t); return m ? Number(m[1].replace(',', '.')) : null; };
  const N = '(\\d+(?:[.,]\\d+)?)';
  const kcal = num(new RegExp(`${N}\\s*(?:kcal|cal(?:orias)?)`, 'i')) ?? num(new RegExp(`(?:kcal|calorias)\\s*[:=]?\\s*${N}`, 'i'));
  const p = num(new RegExp(`(?:\\bP|prote[ií]nas?)\\s*[:=]?\\s*${N}`, 'i')) ?? num(new RegExp(`${N}\\s*g?\\s*(?:de\\s+)?prote`, 'i'));
  const c = num(new RegExp(`(?:\\bC|carbo(?:idratos?)?)\\s*[:=]?\\s*${N}`, 'i')) ?? num(new RegExp(`${N}\\s*g?\\s*(?:de\\s+)?carbo`, 'i'));
  const g = num(new RegExp(`(?:\\bG|gorduras?|lip[ií]dios)\\s*[:=]?\\s*${N}`, 'i')) ?? num(new RegExp(`${N}\\s*g?\\s*(?:de\\s+)?gord`, 'i'));
  const first = t.split(/\n|\|/)[0].trim();
  const name = /\d/.test(first) && first.length < 4 ? '' : first.replace(/[:–-]\s*$/, '').slice(0, 80);
  if (kcal == null && p == null && c == null && g == null) return null;
  return { name: /kcal|prote|carbo|gord/i.test(name) ? '' : name, kcal, p, c, g };
}

let navDate = null, refreshed = false;
export async function renderNutrition(screen, api, date) {
  navDate = date || navDate || todayIso();
  const d0 = navDate, isToday = d0 === todayIso();
  screen.innerHTML = `<header class="top"><h1>Nutrição</h1></header>
    <div class="vol-nav nu-nav"><button type="button" data-dn="-1" aria-label="Dia anterior">‹</button><span>${isToday ? 'Hoje' : esc(fmt(d0))}</span><button type="button" data-dn="1" aria-label="Próximo dia" ${isToday ? 'disabled' : ''}>›</button></div>
    <div id="nu"><p class="empty">Carregando…</p></div>`;
  screen.querySelectorAll('[data-dn]').forEach((b) => b.addEventListener('click', () => { navDate = addD(d0, Number(b.dataset.dn)); if (navDate > todayIso()) navDate = todayIso(); renderNutrition(screen, api, navDate); }));
  let d; try { d = await api(`/api/nutrition?date=${d0}`); } catch (e) { screen.querySelector('#nu').innerHTML = `<p class="empty">Não carregou: ${esc(e.message)}</p>`; return; }
  if (navDate !== d0) return; // 10/12: trocou de dia enquanto carregava
  draw(screen, api, d, isToday);
  // hoje: pede o gasto atualizado à Garmin e redesenha se mudou
  if (isToday && !refreshed) {
    refreshed = true;
    try { const r = await api('/api/refresh?auto=1', { method: 'POST' }); if (r?.changed && location.hash.startsWith('#nutricao') && navDate === d0) { const d2 = await api(`/api/nutrition?date=${d0}`); if (navDate === d0) draw(screen, api, d2, isToday); } } catch {}
    setTimeout(() => { refreshed = false; }, 5 * 60e3);
  }
}

const nuOpen = new Set();
function draw(screen, api, d, isToday) {
  const box = screen.querySelector('#nu');
  const inK = d.intake?.kcal ?? 0, out = d.burn?.total ?? null;
  const bal = d.balance;
  const balTxt = bal == null ? (out == null ? 'gasto ainda não chegou da Garmin' : 'nenhuma refeição registrada') : bal < 0 ? `déficit de ${n0(-bal)}` : bal > 0 ? `superávit de ${n0(bal)}` : 'empatado';
  const kc = (x) => (x ?? 0);
  const macroK = d.intake ? { p: kc(d.intake.p) * 4, c: kc(d.intake.c) * 4, g: kc(d.intake.g) * 9 } : null, mk = macroK ? macroK.p + macroK.c + macroK.g || 1 : 1;
  const W = d.weight;
  const P = d.plan ?? {}, G = P.goal ?? { mode: 'manter', delta: 0 };
  const left = P.left, tgt = P.target;
  const GL = { deficit: 'Déficit', manter: 'Manter', superavit: 'Superávit' };
  const PH = { base: 'base', forca: 'força', construcao: 'construção', especifico: 'específico', polimento: 'polimento', prova: 'prova', recuperacao: 'recuperação', transicao: 'transição' };
  const sugTxt = P.phase ? (P.suggest === 'deficit' ? `Fase de ${PH[P.phase.tipo] ?? P.phase.tipo}: intensidade baixa, dá para um déficit leve (−300 a −500).` : `Fase de ${PH[P.phase.tipo] ?? P.phase.tipo}: melhor comer o que gasta para treinar bem.`) : null;
  const mb = (k, l, c) => { const has = d.intake?.[k] ?? 0, t = P.macros?.[k]; const f = t ? Math.min(1, has / t) : 0;
    return `<div style="--c:${c}"><small>${l}</small><b>${n0(has)}<i> g</i></b><span class="nu-mbar"><i style="--w:${(f * 100).toFixed(0)}%"></i></span><span>${t != null ? `de ${n0(t)} g` : ''}</span><span class="nu-left">${t != null ? (t - has > 0 ? `faltam ${n0(t - has)}` : 'meta batida') : ''}</span></div>`; };
  box.innerHTML = `
    <section class="dhero nu-hero">${heroRing({ frac: tgt ? inK / tgt : 0, text: left == null ? n0(inK) : n0(Math.abs(left)), count: left == null ? Math.round(inK) : Math.round(Math.abs(left)), stops: ['#ff8a4c80', C_IN], size: 'md',
      sub: P.paused ? 'kcal consumidas · pausa' : left == null ? 'kcal consumidas' : left >= 0 ? `kcal ainda cabem${isToday ? ' hoje' : ''}` : 'kcal acima da meta' })}
      <p class="nu-bal">${P.paused ? `Pausa${P.pause ? ` até ${esc(fmt(P.pause.until, { day: 'numeric', month: 'short' }))}` : ''}: sem meta do dia` : `${n0(inK)} de ${n0(tgt)} kcal · ${esc(GL[G.mode])}${G.delta ? ` de ${n0(Math.abs(G.delta))}` : ''}`}</p>
      ${P.projected != null ? (P.isToday ? `<p class="nu-burn">Gasto até agora <b>${n0((P.bmrNow ?? 0) + P.activeNow)}</b> · previsto no fim do dia <b>${n0(P.projected)}</b></p>${P.plannedLeft ? `<p class="nu-burn nu-plan">${esc(P.plannedLabel ?? 'O treino de hoje')} soma ~${n0(P.plannedLeft)} kcal quando for feito</p>` : ''}` : `<p class="nu-burn">Gasto do dia <b>${n0(P.projected)}</b></p>`) : '<p class="nu-burn">O gasto ainda não chegou da Garmin.</p>'}
    </section>

    <section class="card">${cardHead('fork', 'Refeições', { color: C_IN, right: d.meals.length ? `${d.meals.length}` : '' })}
      <ul class="nu-list">${d.meals.map((m) => `<li><button type="button" data-meal='${esc(JSON.stringify(m))}'><span class="nu-t">${esc(m.time ?? '')}</span><span class="nu-n"><b>${esc(m.name || 'Refeição')}</b><small>P ${n0(m.p)} · C ${n0(m.c)} · G ${n0(m.g)}</small></span><em>${n0(m.kcal)}</em></button></li>`).join('')}</ul>
      <button type="button" class="btn nu-add">+ Refeição</button>
      <div class="nu-form" hidden></div>
    </section>

    <section class="card">${cardHead('fork', 'Macros', { color: C_IN })}
      <div class="nu-macro">${mb('p', 'Proteína', C_P)}${mb('c', 'Carbo', C_C)}${mb('g', 'Gordura', C_G)}</div>
      ${P.paused ? '<p class="note">Em pausa: sem metas de macros.</p>' : P.macros ? (() => { const M = P.macros, ck = M.cPerKg, lvl = ck == null ? '' : ck < 4 ? 'dia leve' : ck < 6 ? 'dia moderado' : ck < 8 ? 'dia de treino longo' : 'dia muito longo';
        return `<p class="note">Proteína ${n1(M.pPerKg)} g/kg, gordura 0,9 g/kg e o resto em carbo${ck != null ? `: hoje <b>${n1(ck)} g/kg</b> de carbo, ${lvl}` : ''}. Proteína em 4 × ~${n0(M.dose)} g, uma logo depois da academia.${ck != null && ck < 3 ? ' Carbo abaixo de 3 g/kg é pouco para recuperar e ganhar força.' : ''}${!d.weight.last ? '' : ` Peso usado: ${n1(d.weight.last.kg)} kg.`}</p>`; })() : '<p class="note">Registre o peso para o app calcular as metas de macros.</p>'}
    </section>

    <section class="card">${cardHead('bars', 'Últimos 7 dias', { color: C_IN, right: d.weekAvg != null ? `média ${d.weekAvg < 0 ? '−' : '+'}${n0(Math.abs(d.weekAvg))}/dia` : '' })}
      ${weekBars(d.week)}
      <p class="note">Barra para baixo: déficit (comeu menos do que gastou). Para cima: superávit. Só conta dia com refeição registrada e gasto da Garmin; o dia de hoje ainda está em andamento.</p>
    </section>

    <details class="card nu-fold" data-fold="obj"><summary class="rg-row"><i>${ICON.flag}</i><span><b>Objetivo</b><small>${P.paused ? 'Em pausa' : `${esc(GL[G.mode])}${G.delta ? ` de ${n0(Math.abs(G.delta))} kcal por dia` : ', comer o que gasta'}`}</small></span><u aria-hidden="true">›</u></summary><div class="nu-in">
      <div class="seg nu-goal">${['deficit', 'manter', 'superavit'].map((k) => `<button type="button" data-goal="${k}" aria-selected="${G.mode === k}">${GL[k]}${P.suggest === k ? ' ·' : ''}</button>`).join('')}</div>
      ${G.mode !== 'manter' ? `<div class="nu-delta"><button type="button" data-dd="-50" aria-label="Menos">−</button><span>${G.delta > 0 ? '+' : '−'}${n0(Math.abs(G.delta))} kcal por dia</span><button type="button" data-dd="50" aria-label="Mais">+</button></div>` : ''}
      ${sugTxt && !P.paused ? `<p class="note">${esc(sugTxt)}</p>` : ''}
      <div class="nu-pause">${P.pause
        ? `<p><b>Pausa ${P.pause.until === P.pause.since ? 'hoje (day off)' : `até ${esc(fmt(P.pause.until, { day: 'numeric', month: 'long' }))}`}</b>. Esses dias não contam déficit nem superávit e ficam fora da média da semana.</p><button type="button" class="btn ghost nu-unpause">Encerrar pausa</button>`
        : `<p class="nu-ph">Dia livre ou férias? Pause a contagem:</p>
          <div class="nu-row"><button type="button" class="btn ghost nu-dayoff">Day off (hoje)</button><label class="nu-until">Férias até<input type="date" min="${todayIso()}" value="${addD(todayIso(), 6)}"></label><button type="button" class="btn ghost nu-vac">Pausar</button></div>`}</div>
    </div></details>
    <details class="card nu-fold" data-fold="peso"><summary class="rg-row"><i>${ICON.trend}</i><span><b>Peso</b><small>${W.last ? `${n1(W.last.kg)} kg em ${esc(fmt(W.last.date, { day: 'numeric', month: 'short' }))}${W.change4w != null ? ` · ${W.change4w > 0 ? '+' : W.change4w < 0 ? '−' : ''}${n1(Math.abs(W.change4w))} kg em 4 semanas` : ''}` : 'Registrar a primeira pesagem'}</small></span><u aria-hidden="true">›</u></summary><div class="nu-in">
      ${W.series.length >= 2 ? `<div class="nu-wchart">${weightChart(W.series)}</div>` : ''}
      <div class="nu-wstats">
        ${W.last ? `<div><small>Última pesagem</small><b>${n1(W.last.kg)}<i> kg</i></b><span>${esc(fmt(W.last.date, { day: 'numeric', month: 'short' }))}${W.last.src === 'garmin' ? ' · balança Garmin' : ''}</span></div>` : ''}
        ${W.change4w != null ? `<div><small>Em ~4 semanas</small><b>${W.change4w > 0 ? '+' : W.change4w < 0 ? '−' : ''}${n1(Math.abs(W.change4w))}<i> kg</i></b><span>${W.change4w < -0.2 ? 'caindo' : W.change4w > 0.2 ? 'subindo' : 'estável'}</span></div>` : ''}
        ${W.feel ? `<div><small>Sua percepção</small><b class="nu-feel">${{ secando: 'Secando', estavel: 'Estável', engordando: 'Engordando' }[W.feel.feel]}</b><span>${esc(fmt(W.feel.date, { day: 'numeric', month: 'short' }))}</span></div>` : ''}
      </div>
      <form class="nu-wform">
        <input name="kg" inputmode="decimal" placeholder="Peso (kg)" aria-label="Peso em kg">
        <div class="seg seg-sm nu-feelseg">${[['secando', 'Secando'], ['estavel', 'Estável'], ['engordando', 'Engordando']].map(([k, l]) => `<button type="button" data-feel="${k}" aria-selected="false">${l}</button>`).join('')}</div>
        <button class="btn" type="submit">Salvar</button>
      </form>
      <p class="note">Pese de manhã, em jejum, a cada 2–4 dias. Pesagens da balança Garmin (ou do Garmin Connect) entram sozinhas; o peso digitado aqui vale sobre o da Garmin no mesmo dia. A linha é a média de 7 dias, que tira a variação de água.</p>
    </div></details>
    ${fuelCard(d)}
    <details class="card nu-fold" data-fold="dr"><summary class="rg-row"><i>${ICON.pulse}</i><span><b>Déficit × REC</b><small>Se comer menos mexe no REC do dia seguinte</small></span><u aria-hidden="true">›</u></summary><div class="nu-in" id="nu-dr"><p class="empty">Carregando…</p></div></details>`;
  animateRings(box); countUp(box);
  // 24/12: o que se usa todo dia em cima; objetivo, peso e análise ficam recolhidos (lembra o que ficou aberto ao salvar)
  box.querySelectorAll('.nu-fold').forEach((x) => { x.open = nuOpen.has(x.dataset.fold); x.addEventListener('toggle', () => { if (x.open) nuOpen.add(x.dataset.fold); else nuOpen.delete(x.dataset.fold);
    if (x.open && x.dataset.fold === 'dr' && !x.dataset.on) { x.dataset.on = '1'; deficitRecSec(box.querySelector('#nu-dr'), api); } }); });
  foldNotes(box);
  box.querySelector('.fu-units')?.addEventListener('change', async (e) => {
    const f = e.currentTarget; try { await api('/api/fuel-units', { method: 'POST', body: JSON.stringify({ gel: Number(f.gel.value), garrafa: Number(f.garrafa.value) }) }); f.querySelector('.fu-ok').textContent = 'Salvo.'; } catch { f.querySelector('.fu-ok').textContent = 'Não salvou.'; }
  });

  // objetivo do dia: déficit, manter ou superávit (guardado no servidor)
  const setGoal = async (mode, delta) => { try { await api('/api/nutrition/goal', { method: 'POST', body: JSON.stringify({ mode, delta }) }); renderNutrition(screen, api, d.date); } catch {} };
  box.querySelectorAll('[data-goal]').forEach((b) => b.addEventListener('click', () => setGoal(b.dataset.goal, b.dataset.goal === G.mode ? G.delta : undefined)));
  const pause = async (body) => { try { await api('/api/nutrition/pause', { method: 'POST', body: JSON.stringify(body) }); renderNutrition(screen, api, d.date); } catch {} };
  box.querySelector('.nu-dayoff')?.addEventListener('click', () => pause({ until: todayIso() }));
  box.querySelector('.nu-vac')?.addEventListener('click', () => pause({ until: box.querySelector('.nu-until input').value }));
  box.querySelector('.nu-unpause')?.addEventListener('click', () => pause({ off: true }));
  box.querySelectorAll('[data-dd]').forEach((b) => b.addEventListener('click', () => { const m = Math.max(100, Math.abs(G.delta) + Number(b.dataset.dd)); setGoal(G.mode, m); }));

  // formulário de refeição: colar a resposta da IA ou digitar
  const form = box.querySelector('.nu-form');
  const openForm = (m = null) => {
    const now = new Date(); const hh = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    form.hidden = false;
    form.innerHTML = `
      <textarea class="nu-paste" rows="3" placeholder="Cole aqui o que a IA respondeu sobre a foto do prato">${''}</textarea>
      <div class="nu-row"><button type="button" class="btn ghost nu-copy">Copiar pedido para a IA</button><button type="button" class="btn ghost nu-read">Ler</button></div>
      <div class="nu-fields">
        <label class="w2">Nome<input name="name" value="${esc(m?.name ?? '')}"></label>
        <label>Hora<input name="time" type="time" value="${esc(m?.time ?? hh)}"></label>
        <label>kcal<input name="kcal" inputmode="decimal" value="${m?.kcal ?? ''}"></label>
        <label>Proteína (g)<input name="p" inputmode="decimal" value="${m?.p ?? ''}"></label>
        <label>Carbo (g)<input name="c" inputmode="decimal" value="${m?.c ?? ''}"></label>
        <label>Gordura (g)<input name="g" inputmode="decimal" value="${m?.g ?? ''}"></label>
      </div>
      <div class="nu-row"><button type="button" class="btn nu-save">${m ? 'Salvar mudanças' : 'Adicionar'}</button>${m ? '<button type="button" class="btn ghost nu-del">Apagar</button>' : ''}<button type="button" class="btn ghost nu-cancel">Cancelar</button></div>
      <p class="nu-msg" aria-live="polite"></p>`;
    const q = (n) => form.querySelector(`[name="${n}"]`), msg = form.querySelector('.nu-msg');
    const fill = () => { const r = parseMeal(form.querySelector('.nu-paste').value); if (!r) { msg.textContent = 'Não achei os números. Confira se tem kcal e os gramas.'; return; }
      if (r.name) q('name').value = r.name; ['kcal', 'p', 'c', 'g'].forEach((k) => { if (r[k] != null) q(k).value = String(r[k]).replace('.', ','); }); msg.textContent = 'Lido. Confira e toque em Adicionar.'; };
    form.querySelector('.nu-paste').addEventListener('paste', () => setTimeout(fill, 0));
    form.querySelector('.nu-read').addEventListener('click', fill);
    form.querySelector('.nu-copy').addEventListener('click', async () => { try { await navigator.clipboard.writeText(AI_PROMPT); msg.textContent = 'Pedido copiado. Cole na IA junto com a foto.'; } catch { msg.textContent = AI_PROMPT; } });
    form.querySelector('.nu-cancel').addEventListener('click', () => { form.hidden = true; form.innerHTML = ''; });
    form.querySelector('.nu-save').addEventListener('click', async (e) => {
      if (!['kcal', 'p', 'c', 'g'].some((k) => String(q(k).value).trim() !== '')) { msg.textContent = 'Preencha ao menos as calorias ou um macro.'; q('kcal').focus(); return; }
      e.target.disabled = true;
      try { await api('/api/meal', { method: 'POST', body: JSON.stringify({ id: m?.id, date: d.date, time: q('time').value, name: q('name').value, kcal: q('kcal').value, p: q('p').value, c: q('c').value, g: q('g').value }) });
        renderNutrition(screen, api, d.date); } catch (er) { msg.textContent = `Não salvou: ${er.message}`; e.target.disabled = false; }
    });
    form.querySelector('.nu-del')?.addEventListener('click', async () => { await api(`/api/meal?id=${m.id}`, { method: 'DELETE' }); renderNutrition(screen, api, d.date); });
    form.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };
  box.querySelector('.nu-add').addEventListener('click', () => openForm());
  box.querySelectorAll('[data-meal]').forEach((b) => b.addEventListener('click', () => openForm(JSON.parse(b.dataset.meal))));

  // peso + percepção
  let feel = null;
  box.querySelectorAll('[data-feel]').forEach((b) => b.addEventListener('click', () => { feel = feel === b.dataset.feel ? null : b.dataset.feel; box.querySelectorAll('[data-feel]').forEach((x) => x.setAttribute('aria-selected', String(x.dataset.feel === feel))); }));
  box.querySelector('.nu-wform').addEventListener('submit', async (e) => {
    e.preventDefault(); const kg = e.target.kg.value;
    if (!kg && !feel) return;
    try { await api('/api/weight', { method: 'POST', body: JSON.stringify({ date: d.date, kg, feel }) }); renderNutrition(screen, api, d.date); } catch (er) { alertMsg(box, er.message); }
  });
}
const alertMsg = (box, t) => { const p = box.querySelector('.nu-wform'); p.insertAdjacentHTML('afterend', `<p class="note">Não salvou: ${esc(t)}</p>`); };

function weekBars(week) {
  const mx = Math.max(300, ...week.map((x) => Math.abs(x.bal ?? 0)));
  return `<div class="nu-week">${week.map((x) => { const h = x.bal == null ? 0 : (Math.abs(x.bal) / mx) * 50;
    return `<div><span class="nu-wb${x.paused ? ' is-pause' : ''}"><i class="${x.bal == null || x.paused ? '' : x.bal < 0 ? 'def' : 'sup'}" style="height:${h}%;${x.bal != null && x.bal < 0 ? 'top:50%' : `bottom:50%`}"></i></span><small>${new Date(x.date + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'narrow' })}</small><em>${x.paused ? 'pausa' : x.bal == null ? '·' : `${x.bal < 0 ? '−' : '+'}${n0(Math.abs(x.bal))}`}</em></div>`; }).join('')}</div>`;
}
function weightChart(s) {
  const W = 340, H = 110, t0 = new Date(s[0].date + 'T12:00:00').getTime(), t1 = new Date(s.at(-1).date + 'T12:00:00').getTime() || t0 + 1;
  const ks = s.flatMap((x) => [x.kg, x.avg7]), lo = Math.floor(Math.min(...ks) - 0.5), hi = Math.ceil(Math.max(...ks) + 0.5);
  const X = (d) => 6 + ((new Date(d + 'T12:00:00').getTime() - t0) / Math.max(1, t1 - t0)) * (W - 50), Y = (v) => 6 + (1 - (v - lo) / (hi - lo)) * (H - 12);
  const line = s.map((x, i) => `${i ? 'L' : 'M'}${X(x.date).toFixed(1)},${Y(x.avg7).toFixed(1)}`).join(' ');
  return `<svg viewBox="0 0 ${W} ${H + 16}" class="chart" role="img" aria-label="Peso">
    ${[lo, (lo + hi) / 2, hi].map((v) => `<line x1="0" x2="${W - 40}" y1="${Y(v)}" y2="${Y(v)}" class="pg-grid"/><text x="${W}" y="${Y(v) + 4}" class="ax" text-anchor="end">${n1(v)} kg</text>`).join('')}
    ${s.map((x) => `<circle cx="${X(x.date).toFixed(1)}" cy="${Y(x.kg).toFixed(1)}" r="2.6" class="nu-wdot"/>`).join('')}
    <path d="${line}" class="nu-wline bl-draw" pathLength="1"/>
    <text x="6" y="${H + 14}" class="ax">${new Date(s[0].date + 'T12:00:00').toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' }).replace('.', '')}</text>
    <text x="${W - 40}" y="${H + 14}" class="ax" text-anchor="end">${new Date(s.at(-1).date + 'T12:00:00').toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' }).replace('.', '')}</text>
  </svg>`;
}

/** Linha do Hoje: consumido × gasto e proteína, com atalho para registrar. */
export function nutritionCardHtml(n) {
  if (!n) return '';
  const P = n.plan ?? {}, left = P.left;
  return `<a class="card nu-card" href="#nutricao">
    ${cardHead('fork', 'Nutrição', { color: C_IN, right: '›' })}
    <div class="nu-cardrow"><div><b>${n0(n.intake?.kcal ?? 0)}</b><small>consumidas</small></div><div><b>${P.paused ? 'pausa' : n0(P.target)}</b><small>meta do dia</small></div>
      <div><b class="${left == null ? '' : left >= 0 ? 'def' : 'sup'}">${left == null ? '–' : n0(Math.abs(left))}</b><small>${left == null || left >= 0 ? 'ainda cabem' : 'acima'}</small></div>
      <div><b>${n0(n.intake?.p ?? 0)}<i> g</i></b><small>proteína${P.macros ? ` de ${P.macros.p}` : ''}</small></div></div>
  </a>`;
}

// Déficit × REC (01/12): o saldo do dia (comido − gasto) contra o REC e o HRV da manhã seguinte
async function deficitRecSec(sec, api) {
  if (!sec) return;
  let d; try { d = await api('/api/deficit-rec'); } catch { sec.remove(); return; }
  const head = sec.querySelector('header.ch')?.outerHTML ?? '';
  if (d.n < d.need) {
    sec.innerHTML = `${head}<p class="empty">${d.n ? `${d.n} de ${d.need} dias registrados.` : 'Ainda sem dias registrados.'} Com ${d.need} dias aparece aqui se o seu REC da manhã seguinte cai com o déficit, e a partir de quanto.</p>
      <p class="note">Conta só dia que passou, fora da pausa, com pelo menos 800 kcal registradas e gasto da Garmin.</p>`;
    return;
  }
  const max = Math.max(1, ...d.groups.map((g) => g.rec ?? 0));
  const lo = Math.min(...d.groups.filter((g) => g.rec != null).map((g) => g.rec)) - 5;
  const verdict = d.rho == null ? '' : d.rho >= 0.25 ? 'Quanto maior o déficit, menor o seu REC no dia seguinte.' : d.rho <= -0.25 ? 'Nos seus dados, déficit não derrubou o REC do dia seguinte.' : 'Até agora o saldo do dia quase não muda o REC do dia seguinte.';
  sec.innerHTML = `${head}<p class="bb-ans">${verdict}</p>
    <ul class="dr-g">${d.groups.map((g) => `<li><span>${g.label}<small>${g.n} ${g.n === 1 ? 'dia' : 'dias'}</small></span>
      <i><u style="width:${g.rec == null ? 0 : Math.max(4, ((g.rec - lo) / Math.max(1, max - lo)) * 100)}%"></u></i><b>${g.n >= 3 && g.rec != null ? `REC ${Math.round(g.rec)}` : '–'}</b></li>`).join('')}</ul>
    <p class="note">REC médio na manhã seguinte, por saldo do dia (${d.n} dias). Relação saldo × REC: ${String(d.rho).replace('.', ',')} (1 = andam juntos; 0 = nada). Grupo com menos de 3 dias fica sem número.</p>`;
}

// carbo dos treinos (01/12): unidades (gramas do seu gel e da sua garrafa) e se cumpriu nas últimas 4 semanas
function fuelCard(n) {
  const F = n.fuel; if (!F) return '';
  const L = F.log ?? [], c = (k) => L.filter((x) => x.done === k).length;
  return `<details class="card nu-fold fu-card" data-fold="fuel"><summary class="rg-row"><i>${ICON.flame}</i><span><b>Carbo dos treinos</b><small>Gel, garrafa e o que foi cumprido</small></span><u aria-hidden="true">›</u></summary><div class="nu-in">
    <p class="note">Só quando você pedir: na tela do treino, abra "Carbo do treino" (sessões planejadas com mais de 75 min). Conta: 45 g/h até 2 h leve, 60 g/h mais longo ou intenso, 75 g/h acima de 3 h.</p>
    <form class="fu-units"><label>Seu gel<input name="gel" type="number" inputmode="numeric" min="0" max="100" value="${F.units.gel}"> g</label><label>Sua garrafa<input name="garrafa" type="number" inputmode="numeric" min="0" max="150" value="${F.units.garrafa}"> g</label><span class="fu-ok" aria-live="polite"></span></form>
    ${L.length ? `<p class="fu-sum">Últimas 4 semanas: <b>${c('sim')}</b> cumpridos · <b>${c('menos')}</b> com menos · <b>${c('nao')}</b> sem comer</p>` : ''}
  </div></details>`;
}
