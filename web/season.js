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
        ${curBand ? `<p class="ss-band">Strain esperado por semana <b>${curBand[0]}–${curBand[1]}</b>${curWk?.strain != null ? ` · esta semana <b>${curWk.strain}</b>` : ''}</p>` : ''}`
      : `<h2 class="ss-name">${s.status === 'antes' ? `Começa em ${fmt(s.start)}` : 'Temporada encerrada'}</h2>`}
    </section>
    <section class="card ss-map">
      <div class="ss-bar">${s.phases.map((p, i) => `<button type="button" data-ph="${i}" style="flex:${p.semanas};--c:${P(p.tipo).color}" class="${cur && i === s.current.index ? 'on' : ''}${p.fim < d.today ? ' past' : ''}" aria-label="${esc(P(p.tipo).label)}, ${p.semanas} semanas"></button>`).join('')}
        ${todayIdx >= 0 ? `<i class="ss-today" style="left:${(((todayIdx + (daysIn(s.weeks[todayIdx].monday, d.today) / 7)) / total) * 100).toFixed(1)}%"></i>` : ''}</div>
      <div class="ss-load">${s.weeks.map((w) => { const bd = s.phases[w.phase].band;
        return `<span style="--c:${P(s.phases[w.phase].tipo).color}" title="${fmt(w.monday)}: Strain ${w.strain ?? '–'}${bd ? ` (esperado ${bd[0]}–${bd[1]})` : ''}">${bd ? `<em style="bottom:${(bd[0] / maxSt) * 100}%;height:${Math.max(2, ((bd[1] - bd[0]) / maxSt) * 100)}%"></em>` : ''}<i style="height:${w.strain == null ? 0 : Math.max(3, (w.strain / maxSt) * 100)}%"></i></span>`; }).join('')}</div>
      <div class="ss-ax"><span>${fmt(s.start)}</span>${s.race ? `<span>${esc(s.race.name)} · ${fmt(s.race.date)}</span>` : `<span>${fmt(s.end)}</span>`}</div>
      <p class="ss-cap">Barras: Strain feito em cada semana, na cor da fase. Faixa clara: o esperado para a fase${s.normal ? `, a partir da sua semana normal antes da temporada (Strain ${s.normal})` : ''}.</p>
    </section>
    <section class="card">${cardHead('layers', 'Fases')}
      <ul class="ss-list">${s.phases.map((p, i) => {
        const st = p.fim < d.today ? 'feita' : p.inicio > d.today ? 'próxima' : 'agora';
        return `<li style="--c:${P(p.tipo).color}"><details${st === 'agora' ? ' open' : ''}><summary>
          <i></i><span><b>${esc(p.nome !== p.tipo ? p.nome : P(p.tipo).label)}</b><small>${esc(P(p.tipo).label)} · ${fmt(p.inicio)} – ${fmt(p.fim)} · ${p.semanas} ${p.semanas === 1 ? 'semana' : 'semanas'}</small></span><em class="st-${st === 'próxima' ? 'prox' : st}">${st}</em></summary>
          <div class="ss-exp">${p.objetivo ? `<p><b>Objetivo:</b> ${esc(p.objetivo)}</p>` : ''}${p.band ? `<p><b>Strain esperado:</b> ${p.band[0]}–${p.band[1]} por semana${p.fixed ? ' (definido no plano)' : ''}</p>` : ''}<p>${P(p.tipo).txt}</p><p><b>Comer:</b> ${P(p.tipo).comer}</p></div>
        </details></li>`; }).join('')}</ul>
    </section>
    ${legendHtml()}`;
  // toque numa parte da barra: abre a fase na lista
  box.querySelectorAll('[data-ph]').forEach((b) => b.addEventListener('click', () => {
    const li = box.querySelectorAll('.ss-list li')[Number(b.dataset.ph)]; if (!li) return;
    li.querySelector('details').open = true; li.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }));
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
