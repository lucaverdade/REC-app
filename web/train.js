// Aba Treino (repaginada 03/11): resumo da semana, faixa com os 7 dias e um dia por vez.
// Cada sessão: nome grande, duração e zona, Strain previsto → feito. Detalhes ficam recolhidos.
import { nf } from './charts.js';
import { distBar, renderEvolution } from './trends.js';
import { reviewHtml } from './review.js';
import { cardHead, readyColor, animateRings, countUp, fs21, stIcon } from './ui.js';
import { renderSeason, seasonLine } from './season.js';
import { noteBox, bindNotes } from './coachnote.js';

let offset = 0;
let picked = null; // data escolhida na faixa da semana
let replies = {}; // 24/12: respostas do treinador (key → texto)
let notes = {}; // 14/12: comentários para o treinador desta semana (key → texto)
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const hm = (min) => { if (min == null) return '–'; const m = Math.round(min); return m < 60 ? `${m} min` : `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}`; };
const zoneVar = (r) => (r == null ? 'var(--line)' : r <= 33 ? 'var(--rec-red)' : r <= 66 ? 'var(--rec-yellow)' : 'var(--rec-green)');
const day = (iso, o) => new Date(iso + 'T12:00:00').toLocaleDateString('pt-BR', o).replace(/\./g, '');
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

const STATUS = { feito: 'Feito', parcial: 'Parcial', nao_feito: 'Não feito', previsto: 'Previsto' };
const ZN = ['Abaixo da Z1', 'Z1', 'Z2', 'Z3', 'Z4', 'Z5'];

function zoneBar(z) {
  if (!z) return '';
  const tot = z.reduce((a, b) => a + b, 0);
  if (!tot) return '';
  const used = z.map((m, i) => ({ i, m })).filter((x) => x.m > 0);
  return `<span class="zbar" aria-hidden="true">${used.map((x) => `<i class="zc-${x.i}" style="width:${(x.m / tot) * 100}%"></i>`).join('')}</span>
    <ul class="ac-zlist">${used.map((x) => `<li><i class="zc-${x.i}"></i>${ZN[x.i]} <b>${x.m} min</b></li>`).join('')}</ul>`;
}

// uma sessão: planejada (com ou sem o feito) ou só feita
// estrutura técnica (01/12): "15' Z2 · 3×8' Z4 r2' · 10' Z1" ou uma linha por bloco vira lista; texto corrido fica como está
const steps = (t) => { const xs = String(t).split(/\n/.test(t) ? '\n' : /\s·\s|\s\|\s|;\s|\s\/\s|\s\+\s/).map((x) => x.trim()).filter(Boolean); return xs.length > 1 ? xs : null; };
// 24/12: cada treino é um cartão próprio, com uma linha de resumo; tocar abre os detalhes. À vista só a ação principal.
function sessionCard({ planB, sport, title, sub, status, key, planned, done, detail, note, ex, watch, mv, gym, gymN, open }) {
  const pct = planned && done != null ? Math.round((done / planned) * 100) : null;
  const facts = ex ? [ex.km >= 0.5 ? `${nf(ex.km, 1)} km` : null, ex.avghr ? `FC média ${Math.round(ex.avghr)}` : null, ex.rpe != null ? `RPE ${nf(ex.rpe)}` : null].filter(Boolean) : [];
  const st = detail ? steps(detail) : null, prev = done == null && detail ? (st ?? [detail]).slice(0, 3).join(' · ') : '';
  const pbN = planB ? planB.titulo || planB.label || planB.modalidade : null;
  const body = pbN || ex?.zones || facts.length || detail || note || ex?.desc || mv || ex?.id;
  const strain = done != null || planned != null ? `<span class="ts-v${done == null ? ' is-plan' : ''}"><b>${fs21(done ?? planned)}</b><small>${done != null ? (planned ? `de ${fs21(planned)}` : 'Strain') : 'previsto'}</small></span>` : '';
  const top = `${stIcon(status)}<span class="ts-n"><b>${esc(title)}</b><small>${sub}</small>${key ? '<em class="ts-key">Treino-chave</em>' : ''}${prev ? `<i class="ts-prev">${esc(prev)}</i>` : ''}</span>${strain}`;
  return `<li class="ts ss${done == null ? ' is-plan' : ''} st-${status}${mv ? ' is-movable' : ''}" style="--c:var(--${esc(sport)}, var(--strain))"${mv ? ` data-mv-date="${mv.date}" data-mv-idx="${mv.idx}"` : ''}>
    ${body ? `<details${open ? ' open' : ''}><summary class="ts-top" aria-label="${esc(title)}, ${STATUS[status]}">${top}</summary><div class="ts-body">
      ${ex?.name && ex.name !== title ? `<p class="ts-strava">${esc(ex.name)}</p>` : ''}${ex?.desc ? `<p class="ss-desc">${esc(ex.desc)}</p>` : ''}
      ${detail ? (st ? `<ol class="ss-steps">${st.map((x) => `<li>${esc(x)}</li>`).join('')}</ol>` : `<p class="ss-detail">${esc(detail)}</p>`) : ''}
      ${note ? `<p class="ss-note">${esc(note)}</p>` : ''}
      ${facts.length || pct != null ? `<p class="ss-facts">${[...facts, pct != null ? `${pct}% da carga prevista` : null].filter(Boolean).join(' · ')}</p>` : ''}
      ${ex?.zones ? zoneBar(ex.zones) : ''}
      ${pbN && mv ? `<div class="ts-pb"><p><b>${planB.se === 'original' ? 'Plano original' : 'Plano B'}</b>${planB.se && planB.se !== 'original' ? ` se ${esc(planB.se)}` : ''}: ${esc(pbN)}${planB.minutos ? `, ${hm(planB.minutos)}` : ''}</p><button type="button" class="chip" data-mv="planb">${planB.se === 'original' ? 'Voltar' : 'Trocar'}</button></div>` : ''}
      ${watch && done == null ? `<p class="ss-facts">${watch === 'enviado' ? 'Já foi para o relógio.' : watch === 'conferir' ? 'Foi para o relógio, mas um passo chegou diferente. Veja em Ajustes, Treinos no relógio.' : 'O plano mudou: vai para o relógio no próximo envio.'}</p>` : ''}
      ${ex?.id ? `<a class="ts-act" href="#atv/${encodeURIComponent(ex.id)}">Ver treino completo</a>` : ''}
      ${mv ? `<div class="mv-row"><button type="button" class="chip" data-mv="open">Mover de dia</button><button type="button" class="chip" data-mv="skip">Pular</button></div>` : ''}
    </div></details>` : `<div class="ts-top">${top}</div>`}
    ${gym ? `<button type="button" class="ts-gym" data-gym="${gym}"><span>${gymN?.done ? 'Exercícios' : 'Marcar exercícios'}</span>${gymN?.total ? `<i><u style="width:${(gymN.done / gymN.total) * 100}%"></u></i><b>${gymN.done}/${gymN.total}</b>` : ''}</button>` : ''}
  </li>`;
}

function dayHtml(d) {
  const matchedBy = new Map(d.executed.filter((e) => e.matched).map((e) => [e.id, e]));
  const extra = d.executed.filter((e) => !e.matched), one = d.planned.length + extra.length === 1;
  const cards = [
    ...d.planned.map((p) => {
      const e = p.activityId ? matchedBy.get(p.activityId) : null;
      return sessionCard({
        sport: p.sport, title: (p.titulo || p.label).replace(/^Academia:\s*/, ''), key: p.chave, open: one && p.status === 'previsto',
        sub: `${p.label} · ${e?.min ? hm(e.min) + (p.minutos ? ` de ${hm(p.minutos)}` : '') : p.minutos ? hm(p.minutos) : ''}${p.zona ? ` · ${esc(p.zona)}` : ''}`.replace(/ · $/, ''),
        status: p.status, planned: p.plannedStrain, done: p.doneStrain, detail: Array.isArray(p.blocos) ? p.blocos.join('\n') : (p.blocos ?? p.detalhe), note: p.nota, ex: e, watch: p.watch, planB: p.planoB,
        mv: p.status === 'previsto' && !e && (d.isToday || d.future) ? { date: d.date, idx: p.idx } : null, // 14/12: mover, trocar e pular planejados
        gym: p.sport === 'academia' && Array.isArray(p.blocos) && p.blocos.length && !d.future ? d.date : null, gymN: p.gym, // 21/12: marcar exercícios e carga
      });
    }),
    ...extra.map((e) => sessionCard({ sport: e.sport, title: e.name || e.label, sub: `${e.name ? `${esc(e.label)} · ` : ''}${hm(e.min)} · fora do plano`, status: 'feito', planned: null, done: e.strain, ex: e })),
  ];
  const dRec = d.rec != null && d.recNext != null ? d.recNext - d.rec : null;
  return `
    <div class="tw-day">
      <h2>${cap(day(d.date, { weekday: 'long', day: 'numeric', month: 'long' }).replace('-feira', ''))}</h2>
      ${d.rec != null ? `<span class="rec-chip"><i style="background:${zoneVar(d.rec)}"></i>REC ${d.rec}${dRec != null && d.executed.length ? ` → ${d.recNext}` : ''}</span>` : ''}
    </div>
    ${cards.length ? `<ul class="tss">${cards.join('')}</ul>` : `<p class="tw-empty">${d.future || d.isToday ? 'Descanso. Nada planejado.' : 'Sem treino neste dia.'}</p>`}
    ${(d.skipped ?? []).length ? `<ul class="mv-skipped">${d.skipped.map((k) => `<li><span>Pulado: ${esc(k.titulo || k.label)}${k.minutos ? ` · ${hm(k.minutos)}` : ''}</span>${d.isToday || d.future ? `<button type="button" class="chip" data-mv="unskip" data-mv-date="${d.date}" data-mv-idx="${k.idx}">Voltar</button>` : ''}</li>`).join('')}</ul>` : ''}
    ${noteBox({ key: `day:${d.date}`, date: d.date, title: [...d.planned.map((p) => p.titulo || p.label), ...d.executed.filter((e) => !e.matched).map((e) => e.name || e.label)].join(' + ').slice(0, 80), text: notes[`day:${d.date}`] ?? '', reply: replies[`day:${d.date}`], label: 'Comentário do dia para o treinador', ph: 'Ex.: troquei por falta de tempo; perna pesada no 3º tiro' })}`;
}

// a semana inteira numa lista: um treino por linha, planejado ou feito; toque leva ao dia
function weekList(w) {
  const rows = w.days.map((d) => {
    const items = [...d.planned.map((p) => ({ t: (p.titulo || p.label).replace(/^Academia:\s*/, ''), m: d.executed.find((e) => e.id === p.activityId)?.min ?? p.minutos, s: p.status, sp: p.sport, v: p.doneStrain ?? p.plannedStrain, plan: p.doneStrain == null, key: p.chave })),
      ...d.executed.filter((e) => !e.matched).map((e) => ({ t: e.name || e.label, m: e.min, s: 'feito', sp: e.sport, v: e.strain }))];
    return `<li class="${d.isToday ? 'is-today' : ''}"><button type="button" data-goday="${d.date}"><span class="wa-d"><small>${day(d.date, { weekday: 'short' })}</small><b>${Number(d.date.slice(8))}</b></span>
      <span class="wa-l">${items.length ? items.map((x) => `<span class="wa-i st-${x.s}" style="--c:var(--${x.sp}, var(--strain))">${stIcon(x.s)}<span>${esc(x.t)}</span><small>${x.m ? hm(x.m) : ''}</small></span>`).join('') : '<span class="wa-0">Descanso</span>'}</span></button></li>`;
  });
  return `<section class="card wa"><header class="cp-h"><h3>Semana inteira</h3></header><ol>${rows.join('')}</ol></section>`;
}

// três visões (04/11): Semana (planejado × feito), Mês (calendário) e Evolução (tudo de treino em cartões)
let mode = (() => { try { return localStorage.getItem('rec.trmode') || 'semana'; } catch { return 'semana'; } })();
let monthOff = 0;
// abre Treino → Semana numa semana específica (vem do Progresso: #treino/<segunda>)
export function setWeek(monday) {
  const mon = (iso) => { const t = new Date(iso + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() - ((t.getUTCDay() + 6) % 7)); return t; };
  const today = new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
  offset = Math.max(-1, Math.round((mon(today) - mon(monday)) / (7 * 864e5))); picked = null; mode = 'semana';
}

// fechou a folha de exercícios: a semana relê o que foi marcado
let live = null;
window.addEventListener('rec:gym', () => { if (live && document.contains(live.screen) && mode === 'semana') body(live.screen, live.api); });

export async function renderTrain(screen, api) {
  live = { screen, api };
  document.documentElement.style.setProperty('--rec', 'var(--mute)');
  screen.innerHTML = `
    <header class="top"><h1>Treino</h1></header>
    <div class="seg tr-mode" role="tablist">${[['semana', 'Semana'], ['mes', 'Mês'], ['temporada', 'Temporada'], ['evolucao', 'Evolução']].map(([k, l]) => `<button role="tab" data-mode="${k}" aria-selected="${k === mode}">${l}</button>`).join('')}</div>
    <div id="tr-body"></div>`;
  screen.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => {
    mode = b.dataset.mode; try { localStorage.setItem('rec.trmode', mode); } catch {}
    screen.querySelectorAll('[data-mode]').forEach((x) => x.setAttribute('aria-selected', String(x === b)));
    show(screen, api);
  }));
  await show(screen, api);
}
async function show(screen, api) {
  const box = screen.querySelector('#tr-body');
  if (mode === 'evolucao') return renderEvolution(box, api);
  if (mode === 'mes') return monthView(box, api);
  if (mode === 'temporada') return renderSeason(box, api);
  box.innerHTML = `
    <div class="vol-nav tw-nav">
      <button type="button" data-step="1" aria-label="Semana anterior">‹</button>
      <div><span id="wk-title">&nbsp;</span><div id="ss-slot"></div></div>
      <button type="button" data-step="-1" aria-label="Próxima semana">›</button>
    </div>
    <div id="wk-body"><div class="skel sk-s"></div></div>`;
  // fase da temporada em uma linha; toque leva para Temporada
  seasonLine(api).then((h) => { const sl = box.querySelector('#ss-slot'); if (!sl || !h) return; sl.innerHTML = h;
    sl.querySelector('[data-go-season]')?.addEventListener('click', () => screen.querySelector('[data-mode="temporada"]')?.click()); });
  box.querySelectorAll('.vol-nav button').forEach((b) => b.addEventListener('click', () => {
    offset = Math.max(-1, offset + Number(b.dataset.step)); picked = null; body(screen, api); // -1 = próxima semana (plano publicado)
  }));
  await body(screen, api);
}

// calendário do mês: cor = modalidade principal, tamanho do círculo = Strain; toque abre a semana do dia
async function monthView(box, api) {
  const now = new Date(Date.now() - 3 * 3600e3), dt = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - monthOff, 1));
  const ym = dt.toISOString().slice(0, 7);
  box.innerHTML = `<div class="vol-nav"><button type="button" data-ms="1" aria-label="Mês anterior">‹</button><span>${cap(dt.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' }))}</span><button type="button" data-ms="-1" aria-label="Próximo mês" ${monthOff === 0 ? 'disabled' : ''}>›</button></div><section class="card" id="mo"><p class="empty">Carregando…</p></section>`;
  box.querySelectorAll('[data-ms]').forEach((b) => b.addEventListener('click', () => { monthOff = Math.max(0, monthOff + Number(b.dataset.ms)); monthView(box, api); }));
  let d; try { d = await api(`/api/month?ym=${ym}`); } catch (e) { box.querySelector('#mo').innerHTML = `<p class="empty">Não carregou: ${esc(e.message)}</p>`; return; }
  const max = Math.max(150, ...d.days.map((x) => x.strain));
  const lead = (new Date(d.days[0].date + 'T12:00:00Z').getUTCDay() + 6) % 7;
  const PRI = ['bike', 'corrida', 'natacao', 'hyrox', 'academia', 'outro'];
  const today = now.toISOString().slice(0, 10);
  box.querySelector('#mo').innerHTML = `
    <div class="mo-sum"><div><b>${hm(d.total.hours * 60)}</b><small>treino</small></div><div><b>${nf(d.total.strain)}</b><small>carga</small></div><div><b>${d.total.days}</b><small>dias com treino</small></div></div>
    <div class="mo-grid">${['S', 'T', 'Q', 'Q', 'S', 'S', 'D'].map((w) => `<span class="mo-w">${w}</span>`).join('')}${'<span></span>'.repeat(lead)}${d.days.map((x) => {
      const sp = PRI.find((p) => x.sports.includes(p)), size = x.strain ? 10 + Math.round((Math.min(x.strain, max) / max) * 22) : 0;
      return `<button type="button" class="mo-d${x.date === today ? ' is-today' : ''}${x.future ? ' fut' : ''}" data-date="${x.date}" ${x.future ? 'disabled' : ''}>
        <span class="mo-n">${Number(x.date.slice(8))}</span>
        ${size ? `<i class="mo-c" style="width:min(${size}px, 78%);background:var(--${sp ?? 'outro'})"></i>` : '<i class="mo-c empty"></i>'}
        ${x.ready != null ? `<em style="background:${readyColor(x.ready)}"></em>` : ''}</button>`;
    }).join('')}</div>
    <p class="mo-leg"><span><i style="background:var(--bike)"></i>Bike</span><span><i style="background:var(--corrida)"></i>Corrida</span><span><i style="background:var(--natacao)"></i>Natação</span><span><i style="background:var(--hyrox)"></i>Hyrox</span><span class="mo-leg-r"><em></em>Prontidão</span></p>
    <p class="note">Círculo maior, mais Strain. Traço: Prontidão da manhã.</p>`;
  box.querySelectorAll('.mo-d[data-date]').forEach((b) => b.addEventListener('click', () => {
    const dd = b.dataset.date, mon = (iso) => { const t = new Date(iso + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() - ((t.getUTCDay() + 6) % 7)); return t; };
    offset = Math.max(0, Math.round((mon(today) - mon(dd)) / (7 * 864e5))); picked = dd; mode = 'semana';
    try { localStorage.setItem('rec.trmode', mode); } catch {}
    const scr = box.closest('.page') ?? box.parentElement; renderTrain(scr, api);
  }));
}

async function body(screen, api) {
  const box = screen.querySelector('#wk-body'); if (!box) return;
  screen.querySelector('.vol-nav [data-step="-1"]').disabled = offset <= -1;
  let w;
  try { w = await api(`/api/week?offset=${offset}`); notes = {}; replies = {}; const cn = await api(`/api/coach-notes?from=${w.monday}&to=${w.sunday}`).catch(() => null); for (const n of cn?.notes ?? []) { if (n.text) notes[n.key] = n.text; if (n.reply) replies[n.key] = n.reply; } }
  catch (e) { if (e.message !== '401') box.innerHTML = `<p class="empty">Não carregou: ${esc(e.message)}</p>`; return; }
  screen.querySelector('#wk-title').textContent =
    `${offset === 0 ? 'Esta semana, ' : offset === -1 ? 'Próxima semana, ' : ''}${day(w.monday, { day: 'numeric' })}${w.monday.slice(0, 7) === w.sunday.slice(0, 7) ? '' : ` ${day(w.monday, { month: 'short' })}`} a ${day(w.sunday, { day: 'numeric', month: 'short' }).replace(' de ', ' ')}`;
  // semana passada: abre no primeiro dia com treino
  if (!picked || !w.days.some((d) => d.date === picked)) picked = (w.days.find((d) => d.isToday) ?? w.days.find((d) => d.executed?.length) ?? w.days[0]).date;

  const sm = w.summary, h1 = (h) => (h == null ? '–' : hm(h * 60));
  const pct = sm.plannedStrain ? Math.min(100, (sm.strain / sm.plannedStrain) * 100) : null;
  box.innerHTML = `
    <div class="tw-prog">
      <p><b>${h1(sm.doneHours)}</b>${sm.plannedHours != null ? ` de ${h1(sm.plannedHours)}` : ' de treino'}</p><p>carga <b>${nf(sm.strain)}</b>${sm.plannedStrain != null ? ` de ${nf(sm.plannedStrain)}` : ''}</p>
      ${pct != null ? `<i><u style="width:${pct}%"></u></i>` : ''}
    </div>
    ${!w.plan ? '<p class="tw-empty">O plano desta semana ainda não foi publicado.</p>' : ''}
    <ol class="wk-strip" role="tablist" aria-label="Dias da semana">
      ${w.days.map((d) => {
        // anelzinho por dia: Strain feito contra o previsto, na cor da modalidade principal
        const pS = d.planned.reduce((a, p) => a + (p.plannedStrain ?? 0), 0), dS = d.executed.reduce((a, e) => a + (e.strain ?? 0), 0);
        const sp = (d.executed[0] ?? d.planned[0])?.sport, col = sp ? `var(--${sp}, var(--strain))` : 'var(--mute)';
        const f = pS ? Math.min(1, dS / pS) : dS ? 1 : 0, C = 2 * Math.PI * 15;
        return `<li><button type="button" role="tab" data-date="${d.date}" aria-selected="${d.date === picked}" class="wd${d.isToday ? ' is-today' : ''}${d.future ? ' is-future' : ''}" aria-label="${day(d.date, { weekday: 'long', day: 'numeric' })}">
          <span class="wd-n">${day(d.date, { weekday: 'narrow' })}</span>
          <svg class="wd-ring" viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="15" style="stroke:${pS || dS ? col : 'var(--line)'}" class="wr-t"/>
            ${f ? `<circle cx="18" cy="18" r="15" style="stroke:${col}" class="wr-a" stroke-dasharray="${(C * f).toFixed(1)} ${C.toFixed(1)}"/>` : ''}
            <text x="18" y="22.5" text-anchor="middle">${day(d.date, { day: 'numeric' })}</text></svg>
        </button></li>`;
      }).join('')}
    </ol>

    <section class="tw-td" id="td">${dayHtml(w.days.find((d) => d.date === picked))}</section>
    ${weekList(w)}
    <div id="wk-review"></div>
    <section class="card wk-card">
      ${cardHead('route', 'Sobre a semana', { info: 'Carga da semana é a soma dos treinos. Cada treino mostra o Strain de 0 a 21 (até 9 leve, 10–13 moderado, 14–17 alto, 18–21 máximo); o Strain não soma, a carga sim. Previsto: minutos planejados × a sua carga por minuto em treinos parecidos (modalidade, zona e duração) dos últimos 120 dias, com os mais recentes pesando mais. Entre 80% e 120% do previsto está no alvo.' })}
      ${w.plan?.fase ? `<p class="wk-fase">${esc(w.plan.fase)}</p>` : ''}
      ${sm.dist ? `<div class="wk-dist">${distBar(sm.dist)}</div>` : ''}
      ${w.plan?.resumo ? (w.plan.resumo.length > 300 ? `<details class="ss-more"><summary>Nota do treinador</summary><p class="wk-res">${esc(w.plan.resumo)}</p></details>` : `<p class="wk-res">${esc(w.plan.resumo)}</p>`) : ''}
      ${w.plan?.mudancas?.length ? `<details class="ss-more"><summary>Mudanças do treinador (${w.plan.mudancas.length})</summary><ul class="wk-mud">${w.plan.mudancas.map((x) => `<li><b>${esc(x.data)}</b><p>${esc(x.texto)}</p></li>`).join('')}</ul></details>` : ''}
      ${noteBox({ key: `week:${w.monday}`, date: w.monday, title: 'Recado da semana', text: notes[`week:${w.monday}`] ?? '', reply: replies[`week:${w.monday}`], label: 'Recado da semana para o treinador', ph: 'Ex.: viajo quinta; quero mais natação' })}
      <a class="b-link" href="#semana/${w.monday}">Revisão da semana ›</a>
    </section>
`;

  // resumo da semana: semanas passadas, e a atual a partir de domingo
  if (offset > 0 || new Date().getDay() === 0) {
    api(`/api/review?monday=${w.monday}`).then((r) => { const el = box.querySelector('#wk-review'); if (el && r.sessions) el.innerHTML = reviewHtml(r, { dist: false }); }).catch(() => {});
  }

  const go = (date) => {
    picked = date;
    box.querySelectorAll('.wd').forEach((x) => x.setAttribute('aria-selected', String(x.dataset.date === date)));
    box.querySelector('#td').innerHTML = dayHtml(w.days.find((d) => d.date === picked));
    bindDrag(screen, api, box);
  };
  box.querySelectorAll('.wd').forEach((b) => b.addEventListener('click', () => go(b.dataset.date)));
  box.querySelectorAll('[data-goday]').forEach((b) => b.addEventListener('click', () => { go(b.dataset.goday); window.scrollTo({ top: 0, behavior: 'smooth' }); }));
  bindMoves(screen, api, box, w);
  bindNotes(box, api, (k, t) => { if (t) notes[k] = t; else delete notes[k]; });
  animateRings(box); countUp(box);
}

// --- mover, trocar e pular treinos planejados (14/12) ---
const DOW = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const isoAdd = (d, n) => { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const dlabel = (d) => `${DOW[new Date(d + 'T12:00:00Z').getUTCDay()]} ${Number(d.slice(8))}`;
function toast(box, html) {
  box.querySelector('.mv-toast')?.remove();
  const t = document.createElement('div'); t.className = 'mv-toast'; t.innerHTML = html; box.prepend(t);
  return t;
}
async function planMove(screen, api, box, body0) {
  const t = toast(box, '<span>Salvando…</span>');
  try {
    const r = await api('/api/plan/move', { method: 'POST', body: JSON.stringify(body0) });
    picked = body0.to && body0.action === 'move' ? body0.to : picked;
    await body(screen, api);
    const t2 = toast(screen.querySelector('#wk-body'), `<span>${esc(r.msg?.replace(' no app', '').replace(/^Treino movido/, 'Movido').replace(/^Desfeito: volta o plano de antes$/, 'Desfeito') ?? 'Feito')}${r.warn ? `<em>${esc(r.warn)}</em>` : ''}</span>${body0.action !== 'undo' ? '<button type="button" class="chip" data-mv="undo">Desfazer</button>' : ''}`);
    t2.querySelector('[data-mv="undo"]')?.addEventListener('click', () => planMove(screen, api, screen.querySelector('#wk-body'), { action: 'undo' }));
    setTimeout(() => t2.remove(), 12000);
  } catch (e) {
    t.innerHTML = `<span>Não salvou: ${esc(e.message === 'sem_token' ? 'falta a chave do GitHub' : e.message)}</span>`;
  }
}
function bindMoves(screen, api, box, w0) {
  box._w = w0; // o #wk-body continua o mesmo entre recargas: o clique é ligado uma vez só e lê a semana atual daqui
  const tday = (w) => w.days.find((d) => d.isToday)?.date ?? (w.days[0].date > new Date().toISOString().slice(0, 10) ? w.days[0].date : w.days[6].date);
  // folha: dias (de hoje até 2 semanas) para mover; treinos dos outros dias da semana para trocar; motivo opcional
  if (!box._mvBound) { box._mvBound = true; box.addEventListener('click', (ev) => {
    const w = box._w, today = tday(w), start = w.days[0].date < today ? today : w.days[0].date;
    const b = ev.target.closest('[data-mv]'); if (!b) return;
    const li = b.closest('[data-mv-date]') ?? b;
    const date = li.dataset.mvDate, idx = Number(li.dataset.mvIdx);
    if (b.dataset.mv === 'skip') return planMove(screen, api, box, { action: 'skip', date, idx });
    if (b.dataset.mv === 'planb') return planMove(screen, api, box, { action: 'planb', date, idx });
    if (b.dataset.mv === 'unskip') return planMove(screen, api, box, { action: 'unskip', date, idx });
    if (b.dataset.mv === 'to') { const sh = b.closest('.mv-sheet'); return planMove(screen, api, box, { action: 'move', date: sh.dataset.date, idx: Number(sh.dataset.idx), to: b.dataset.to, reason: sh.querySelector('input')?.value }); }
    if (b.dataset.mv === 'swap') { const sh = b.closest('.mv-sheet'); return planMove(screen, api, box, { action: 'swap', date: sh.dataset.date, idx: Number(sh.dataset.idx), to: b.dataset.to, toIdx: Number(b.dataset.toIdx), reason: sh.querySelector('input')?.value }); }
    if (b.dataset.mv === 'close') return b.closest('.mv-sheet')?.remove();
    if (b.dataset.mv !== 'open') return;
    box.querySelector('.mv-sheet')?.remove();
    const days = Array.from({ length: 14 }, (_, i) => isoAdd(start, i)).filter((d) => d !== date);
    const others = w.days.filter((d) => d.date !== date && (d.isToday || d.future)).flatMap((d) => d.planned.filter((p) => p.status === 'previsto').map((p) => ({ d: d.date, p })));
    const sh = document.createElement('div'); sh.className = 'mv-sheet'; sh.dataset.date = date; sh.dataset.idx = String(idx);
    sh.innerHTML = `<p class="mv-h">Mover para</p><div class="mv-days">${days.map((d) => `<button type="button" class="chip" data-mv="to" data-to="${d}">${dlabel(d)}</button>`).join('')}</div>
      ${others.length ? `<p class="mv-h">Ou trocar com</p><div class="mv-days">${others.map(({ d, p }) => `<button type="button" class="chip" data-mv="swap" data-to="${d}" data-to-idx="${p.idx}">${dlabel(d)} · ${esc(p.titulo || p.label)}</button>`).join('')}</div>` : ''}
      <input type="text" maxlength="120" placeholder="Motivo (opcional), ex.: sem tempo">
      <button type="button" class="chip mv-x" data-mv="close">Cancelar</button>`;
    li.after(sh);
  }); }
  bindDrag(screen, api, box);
}
// arrastar: segure o cartão ~0,4 s e solte sobre um dia da faixa da semana (24/12: religado ao trocar de dia; antes só valia no dia que abria)
function bindDrag(screen, api, box) {
  const today = box._w.days.find((d) => d.isToday)?.date ?? box._w.days[0].date;
  box.querySelectorAll('.ss.is-movable').forEach((card) => {
    let timer = null, ghost = null, sx = 0, sy = 0, dragged = 0;
    card.addEventListener('click', (ev) => { if (Date.now() - dragged < 400) { ev.preventDefault(); ev.stopPropagation(); } }, true); // soltar não abre os detalhes
    const end = (ev, drop) => {
      clearTimeout(timer); timer = null;
      if (!ghost) return;
      ghost.remove(); ghost = null; dragged = Date.now(); card.classList.remove('is-dragging');
      box.querySelectorAll('.wd.is-drop').forEach((x) => x.classList.remove('is-drop'));
      if (!drop) return;
      const el = document.elementFromPoint(ev.clientX, ev.clientY)?.closest('.wd');
      const to = el?.dataset.date;
      if (to && to !== card.dataset.mvDate && to >= today) planMove(screen, api, box, { action: 'move', date: card.dataset.mvDate, idx: Number(card.dataset.mvIdx), to });
    };
    card.addEventListener('pointerdown', (ev) => {
      if (ev.target.closest('button, a, input')) return;
      sx = ev.clientX; sy = ev.clientY; const pid = ev.pointerId;
      timer = setTimeout(() => {
        ghost = card.cloneNode(true); ghost.classList.add('mv-ghost'); ghost.style.width = card.offsetWidth + 'px';
        document.body.append(ghost); card.classList.add('is-dragging');
        ghost.style.transform = `translate(${sx - 40}px, ${sy - 30}px)`;
        navigator.vibrate?.(10); try { card.setPointerCapture(pid); } catch {}
      }, 400);
    });
    card.addEventListener('pointermove', (ev) => {
      if (!ghost) { if (timer && Math.hypot(ev.clientX - sx, ev.clientY - sy) > 8) { clearTimeout(timer); timer = null; } return; }
      ev.preventDefault();
      ghost.style.transform = `translate(${ev.clientX - 40}px, ${ev.clientY - 30}px)`;
      const el = document.elementFromPoint(ev.clientX, ev.clientY)?.closest('.wd');
      box.querySelectorAll('.wd').forEach((x) => x.classList.toggle('is-drop', x === el && el.dataset.date >= today));
    });
    card.addEventListener('pointerup', (ev) => end(ev, true));
    card.addEventListener('pointercancel', (ev) => end(ev, false));
    card.addEventListener('contextmenu', (ev) => { if (ghost || timer) ev.preventDefault(); });
    card.addEventListener('touchmove', (ev) => { if (ghost) ev.preventDefault(); }, { passive: false }); // iPhone: não rolar a tela enquanto arrasta
  });
}
