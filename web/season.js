// Temporada (30/11): o mapa das fases (prova-alvo é opcional; sem ela, nada de contagem). O chat de treino publica plan/temporada.json;
// os treinos continuam chegando semana a semana. Aqui: fase atual, linha do tempo, carga feita por semana e
// uma explicação curta de cada tipo de fase.
import { cardHead } from './ui.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (iso, o = { day: 'numeric', month: 'short' }) => new Date(iso + 'T12:00:00').toLocaleDateString('pt-BR', o).replace('.', '');

export const PHASE = {
  base: { label: 'Base', color: '#86c3f2',
    txt: 'Muito volume em intensidade baixa (Z1–Z2) para construir o motor aeróbico e a resistência dos músculos e tendões.',
    comer: 'Intensidade baixa: é a fase mais tranquila para um déficit calórico leve, sem cortar carbo dos treinos longos.' },
  forca: { label: 'Força', color: '#b3a7e6',
    txt: 'Academia e trabalho de força (subidas, marchas pesadas, palmar) para aguentar a carga das fases seguintes sem se machucar.',
    comer: 'Proteína bem distribuída no dia ajuda a adaptar; déficit pequeno ainda cabe.' },
  construcao: { label: 'Construção', color: '#ff8a4c',
    txt: 'O volume se mantém e entram blocos de intensidade (limiar, ritmo de prova). É onde a carga semanal mais sobe.',
    comer: 'Comer para treinar: carbo antes e durante as sessões fortes; déficit atrapalha a recuperação.' },
  especifico: { label: 'Específico', color: '#e2614f',
    txt: 'Treinos que imitam a prova: ritmo-alvo, transições, simulados, alimentação e equipamento de prova.',
    comer: 'Treine a nutrição de prova (carbo por hora) nos treinos longos; sem déficit.' },
  polimento: { label: 'Polimento', color: '#74e6ff',
    txt: 'Volume cai bastante e a intensidade fica, em doses curtas. A fadiga sai e a forma aparece no dia da prova.',
    comer: 'Treina menos, então come um pouco menos, mas carrega carbo nos 2–3 dias antes da prova.' },
  prova: { label: 'Prova', color: '#ffd166',
    txt: 'A semana da prova: ativações curtas, descanso e logística.',
    comer: 'Carbo alto nos dias antes, nada novo no cardápio.' },
  recuperacao: { label: 'Recuperação', color: '#1f9e90',
    txt: 'Descanso ativo depois de um bloco ou de uma prova: pouco volume, nada forte, até o corpo voltar à base.',
    comer: 'Sem pressa para déficit nos primeiros dias; o corpo ainda está se reparando.' },
  transicao: { label: 'Transição', color: '#8a8a91',
    txt: 'Entre temporadas: treino livre e variado, outras atividades, sem compromisso com carga.',
    comer: 'Bom momento para acertar peso com calma, se for o objetivo.' },
};
const P = (t) => PHASE[t] ?? PHASE.construcao;

export async function renderSeason(box, api) {
  box.innerHTML = '<p class="empty">Carregando…</p>';
  let d; try { d = await api('/api/season'); } catch (e) { box.innerHTML = `<p class="empty">Não carregou: ${esc(e.message)}</p>`; return; }
  const s = d.season;
  if (!s) {
    box.innerHTML = `<section class="card">${cardHead('flag', 'Temporada')}
      <p class="empty">Nenhuma temporada publicada ainda. Quando o chat de treino montar as próximas fases, elas aparecem aqui: onde você está, quanto falta em cada uma e o que cada fase pede.</p></section>
      ${legendHtml()}`;
    return;
  }
  const cur = s.current ? s.phases[s.current.index] : null;
  const total = s.weeks.length, todayIdx = s.weeks.findIndex((w) => d.today >= w.monday && d.today <= addD(w.monday, 6));
  const maxSt = Math.max(1, ...s.weeks.map((w) => Math.max(w.strain ?? 0, s.phases[w.phase].band?.[1] ?? 0)));
  const curWk = todayIdx >= 0 ? s.weeks[todayIdx] : null, curBand = cur?.band ?? null;
  box.innerHTML = `
    <section class="ss-hero" style="--c:${cur ? P(cur.tipo).color : 'var(--text-3)'}">
      ${s.race ? `<p class="ss-race">${esc(s.race.name)} · ${s.race.days > 0 ? `em ${s.race.days} dias` : s.race.days === 0 ? 'hoje' : `feita em ${fmt(s.race.date)}`}</p>` : ''}
      ${cur ? `<p class="ss-now">Você está em</p><h2 class="ss-name">${esc(cur.nome !== cur.tipo ? cur.nome : P(cur.tipo).label)}</h2>
        <p class="ss-wk">Semana ${s.current.week} de ${s.current.of}${s.current.left > 1 ? ` · faltam ${s.current.left} semanas` : s.current.left === 1 ? ' · última semana' : ''}</p>
        ${cur.objetivo ? `<p class="ss-obj">${esc(cur.objetivo)}</p>` : ''}
        ${curBand ? `<p class="ss-band">Carga esperada por semana <b>${curBand[0]}–${curBand[1]}</b>${curWk?.strain != null ? ` · esta semana <b>${curWk.strain}</b>` : ''}</p>` : ''}`
      : `<h2 class="ss-name">${s.status === 'antes' ? `Começa em ${fmt(s.start)}` : 'Temporada encerrada'}</h2>`}
    </section>
    <section class="card ss-map">
      <div class="ss-bar">${s.phases.map((p, i) => `<button type="button" data-ph="${i}" style="flex:${p.semanas};--c:${P(p.tipo).color}" class="${cur && i === s.current.index ? 'on' : ''}${p.fim < d.today ? ' past' : ''}" aria-label="${esc(P(p.tipo).label)}, ${p.semanas} semanas"></button>`).join('')}
        ${todayIdx >= 0 ? `<i class="ss-today" style="left:${(((todayIdx + (daysIn(s.weeks[todayIdx].monday, d.today) / 7)) / total) * 100).toFixed(1)}%"></i>` : ''}</div>
      <div class="ss-load">${s.weeks.map((w) => { const bd = s.phases[w.phase].band;
        return `<span style="--c:${P(s.phases[w.phase].tipo).color}" title="${fmt(w.monday)}: carga ${w.strain ?? '–'}${bd ? ` (esperada ${bd[0]}–${bd[1]})` : ''}">${bd ? `<em style="bottom:${(bd[0] / maxSt) * 100}%;height:${Math.max(2, ((bd[1] - bd[0]) / maxSt) * 100)}%"></em>` : ''}<i style="height:${w.strain == null ? 0 : Math.max(3, (w.strain / maxSt) * 100)}%"></i></span>`; }).join('')}</div>
      <div class="ss-ax"><span>${fmt(s.start)}</span>${s.race ? `<span>${esc(s.race.name)} · ${fmt(s.race.date)}</span>` : `<span>${fmt(s.end)}</span>`}</div>
      <p class="ss-cap">Barras: carga feita em cada semana, na cor da fase. Faixa clara: o esperado para a fase${s.normal ? `, a partir da sua semana normal antes da temporada (carga ${s.normal})` : ''}.</p>
    </section>
    ${fitnessCard(s, d.today)}
    <section class="card">${cardHead('layers', 'Fases')}
      <ul class="ss-list">${s.phases.map((p, i) => {
        const st = p.fim < d.today ? 'feita' : p.inicio > d.today ? 'próxima' : 'agora';
        return `<li style="--c:${P(p.tipo).color}"><details${st === 'agora' ? ' open' : ''}><summary>
          <i></i><span><b>${esc(p.nome !== p.tipo ? p.nome : P(p.tipo).label)}</b><small>${esc(P(p.tipo).label)} · ${fmt(p.inicio)} – ${fmt(p.fim)} · ${p.semanas} ${p.semanas === 1 ? 'semana' : 'semanas'}</small></span><em class="st-${st === 'próxima' ? 'prox' : st}">${st}</em></summary>
          <div class="ss-exp">${p.objetivo ? `<p><b>Objetivo:</b> ${esc(p.objetivo)}</p>` : ''}${p.band ? `<p><b>Carga esperada:</b> ${p.band[0]}–${p.band[1]} por semana${p.fixed ? ' (definido no plano)' : ''}</p>` : ''}${p.fit?.end != null ? `<p><b>Fitness ${p.fim < d.today ? 'no fim' : 'esperado no fim'}:</b> ${Math.round(p.fit.end)}${p.fit.target != null ? ` · alvo ${p.fit.target}${p.fit.needWeekly != null ? ` (pede carga de ~${p.fit.needWeekly} por semana)` : ''}` : ''}</p>` : ''}<p>${P(p.tipo).txt}</p><p><b>Comer:</b> ${P(p.tipo).comer}</p></div>
        </details></li>`; }).join('')}</ul>
    </section>
    ${legendHtml()}`;
  // toque numa parte da barra: abre a fase na lista
  box.querySelectorAll('[data-ph]').forEach((b) => b.addEventListener('click', () => {
    const li = box.querySelectorAll('.ss-list li')[Number(b.dataset.ph)]; if (!li) return;
    li.querySelector('details').open = true; li.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }));
}
// Fitness da temporada (01/12): real até hoje, projeção com a carga esperada de cada fase (faixa), provas marcadas
function fitnessCard(s, today) {
  const F = s.fitness; if (!F?.weeks?.length) return '';
  const W = 320, H = 120, n = F.weeks.length, x = (i) => 8 + (i / Math.max(1, n - 1)) * (W - 16);
  const vals = F.weeks.flatMap((w) => [w.real, w.lo, w.hi]).filter((v) => v != null);
  const max = Math.max(5, ...vals) * 1.1, y = (v) => H - 14 - (v / max) * (H - 24);
  const real = F.weeks.map((w, i) => (w.real != null ? [x(i), y(w.real)] : null)).filter(Boolean);
  const fut = F.weeks.map((w, i) => (w.mid != null ? { i, lo: w.lo, mid: w.mid, hi: w.hi } : null)).filter(Boolean);
  const band = fut.length ? `M${fut.map((f) => `${x(f.i).toFixed(1)},${y(f.hi).toFixed(1)}`).join('L')}L${fut.slice().reverse().map((f) => `${x(f.i).toFixed(1)},${y(f.lo).toFixed(1)}`).join('L')}Z` : '';
  const midPts = [...(real.length ? [real[real.length - 1]] : []), ...fut.map((f) => [x(f.i), y(f.mid)])];
  const ti = s.weeks.findIndex((w) => today >= w.monday && today <= addD(w.monday, 6));
  const rx = (iso) => { const i = s.weeks.findIndex((w) => iso >= w.monday && iso <= addD(w.monday, 6)); return i < 0 ? null : x(i + daysIn(s.weeks[i].monday, iso) / 7); };
  const races = (s.races ?? []).map((r) => ({ ...r, x: rx(r.data) })).filter((r) => r.x != null);
  const last = F.weeks.at(-1);
  return `<section class="card">${cardHead('trend', 'Fitness na temporada', { right: `hoje ${Math.round(F.now)}` })}
    <svg viewBox="0 0 ${W} ${H}" class="ss-fit" role="img" aria-label="Fitness real e projetado">
      ${s.weeks.map((w, i) => `<rect x="${x(i) - (W - 16) / n / 2}" y="${H - 8}" width="${(W - 16) / Math.max(1, n - 1)}" height="3" fill="${P(s.phases[w.phase].tipo).color}" opacity=".7"/>`).join('')}
      ${band ? `<path d="${band}" fill="var(--fitness)" opacity=".14"/>` : ''}
      ${midPts.length > 1 ? `<polyline points="${midPts.map((p) => p.map((v) => v.toFixed(1)).join(',')).join(' ')}" fill="none" stroke="var(--fitness)" stroke-width="1.5" stroke-dasharray="4 4" opacity=".8"/>` : ''}
      ${real.length > 1 ? `<polyline points="${real.map((p) => p.map((v) => v.toFixed(1)).join(',')).join(' ')}" fill="none" stroke="var(--fitness)" stroke-width="2.2" stroke-linecap="round"/>` : ''}
      ${ti >= 0 ? `<line x1="${x(ti)}" x2="${x(ti)}" y1="6" y2="${H - 12}" stroke="var(--text-3)" stroke-width="1" stroke-dasharray="2 3"/>` : ''}
      ${races.map((r) => `<g><line x1="${r.x}" x2="${r.x}" y1="6" y2="${H - 12}" stroke="var(--text)" stroke-width="${r.prioridade === 'A' ? 1.6 : 1}" opacity="${r.prioridade === 'A' ? .9 : .5}"/><text x="${r.x + 3}" y="14" font-size="9" fill="var(--text-2)">${esc(r.prioridade)}</text></g>`).join('')}
    </svg>
    <p class="ss-cap">Linha cheia: Fitness real (média de 42 dias da carga). Tracejada e faixa: para onde ele vai se cada semana ficar na carga esperada da fase (meio e limites). ${last?.mid != null ? `No fim da temporada: ~${Math.round(last.mid)} (${Math.round(last.lo)}–${Math.round(last.hi)}).` : ''}</p>
    ${races.length ? `<ul class="ss-races">${races.map((r) => `<li><b>${esc(r.prioridade)}</b><span>${esc(r.nome)}</span><em>${fmt(r.data)}${r.days > 0 && r.days <= 30 ? ` · em ${r.days} dias` : ''}</em></li>`).join('')}</ul>` : ''}
  </section>`;
}
function legendHtml() {
  return `<section class="card">${cardHead('book', 'O que é cada fase')}<ul class="ss-leg">${Object.values(PHASE).map((p) => `<li style="--c:${p.color}"><i></i><span><b>${p.label}</b>${p.txt}</span></li>`).join('')}</ul></section>`;
}
const addD = (iso, n) => { const t = new Date(iso + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
const daysIn = (a, b) => Math.round((new Date(b + 'T12:00:00Z') - new Date(a + 'T12:00:00Z')) / 864e5);

// linha curta para a aba Semana: fase atual e quanto falta
export async function seasonLine(api) {
  try { const d = await api('/api/season'); const s = d.season; if (!s?.current) return '';
    const p = s.phases[s.current.index];
    return `<button type="button" class="ss-line" data-go-season style="--c:${P(p.tipo).color}"><i></i><span><b>${esc(p.nome !== p.tipo ? p.nome : P(p.tipo).label)}</b> · semana ${s.current.week} de ${s.current.of}${s.race && s.race.days > 0 ? ` · ${esc(s.race.name)} em ${s.race.days} dias` : ''}</span><em>›</em></button>`;
  } catch { return ''; }
}
