// Experimentos (01/12): um hábito por 2–6 semanas contra as 4 semanas antes. Tela #experimentos.
import { cardHead } from './ui.js';
import { foldNotes } from './trends.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (iso) => new Date(iso + 'T12:00:00').toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' }).replace('.', '');
const nf = (v, d = 0) => (v == null ? '–' : Number(v).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d }));
const hm = (h) => { if (h == null) return '–'; const m = Math.round(h * 60); return `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}`; };

const PRESETS = [
  { habit: 'alcool', mode: 'evitar', name: 'Sem álcool' },
  { habit: 'sem_tela', mode: 'fazer', name: 'Sem tela antes de dormir' },
  { habit: 'cafeina', mode: 'evitar', name: 'Sem cafeína depois das 16 h' },
  { habit: 'jantar', mode: 'evitar', name: 'Jantar cedo' },
  { habit: 'sol_manha', mode: 'fazer', name: 'Sol de manhã' },
  { habit: 'respiracao', mode: 'fazer', name: 'Respiração ou meditação' },
  { habit: 'alongamento', mode: 'fazer', name: 'Alongamento' },
];
export const expName = (x) => PRESETS.find((p) => p.habit === x.habit && p.mode === x.mode)?.name ?? `${x.mode === 'evitar' ? 'Sem' : 'Com'}: ${x.label}`;
const VERD = { melhor: ['Melhor', '#74e6ff'], pior: ['Pior', '#e2614f'], igual: ['Dentro do normal', 'var(--text-2)'], pouco: ['Poucos dias ainda', 'var(--text-3)'] };
const val = (m, v) => (v == null ? '–' : m.k === 'sleep' ? hm(v) : `${nf(v, m.dec)}${m.unit}`);
const dval = (m, v) => (v == null ? '' : m.k === 'sleep' ? `${v >= 0 ? '+' : '−'}${Math.round(Math.abs(v) * 60)} min` : `${v >= 0 ? '+' : '−'}${nf(Math.abs(v), m.dec)}${m.unit}`);

function resultHtml(x, big) {
  const pct = Math.min(100, (x.elapsed / Math.max(1, x.stopped ? x.elapsed : x.days)) * 100);
  const rows = x.metrics.map((m) => `<li><span>${m.label}</span><b>${val(m, m.before)}</b><i>→</i><b>${val(m, m.during)}</b>
    <em style="color:${VERD[m.verdict][1]}">${m.verdict === 'pouco' ? VERD.pouco[0] : `${dval(m, m.diff)} · ${VERD[m.verdict][0].toLowerCase()}`}</em></li>`).join('');
  const notes = [
    x.broke.length ? `${x.broke.length} ${x.broke.length === 1 ? 'dia' : 'dias'} fora do combinado (${x.broke.map(fmt).join(', ')}) não ${x.broke.length === 1 ? 'conta' : 'contam'}.` : null,
    x.load.shift != null && Math.abs(x.load.shift) >= 0.3 ? `A carga de treino ${x.load.shift > 0 ? 'subiu' : 'caiu'} ${Math.round(Math.abs(x.load.shift) * 100)}% em relação às 4 semanas antes: parte da diferença pode ser do treino.` : null,
    x.mode === 'evitar' && x.habitBefore != null && x.habitBefore < 0.1 ? 'Antes do experimento o hábito já era raro (menos de 1 dia em 10): pouca mudança para medir.' : null,
  ].filter(Boolean);
  return `${big ? `<div class="ex-prog"><i style="width:${pct}%"></i></div>
    <p class="ex-sub">${x.status === 'em_curso' ? `Dia ${Math.min(x.elapsed + 1, x.days)} de ${x.days}` : x.status === 'agendado' ? `Começa em ${fmt(x.start)}` : `${fmt(x.start)} – ${fmt(x.stopped ?? x.end)}`} ${x.elapsed ? ` · ${x.keptN} de ${x.elapsed} ${x.elapsed === 1 ? 'dia cumprido' : 'dias cumpridos'}` : ' · o primeiro resultado sai amanhã cedo'}</p>` : ''}
    <ul class="ex-m"><li class="ex-hd"><span></span><b>4 sem. antes</b><i></i><b>durante</b><em></em></li>${rows}</ul>
    ${notes.map((n) => `<p class="note">${esc(n)}</p>`).join('')}`;
}

export async function renderExperiments(screen, api) {
  screen.innerHTML = '<header class="top"><a class="back-link" href="#tendencias">‹ Corpo</a></header><h1 class="td-title">Experimentos</h1><p class="empty">Carregando…</p>';
  let d; try { d = await api('/api/experiments'); } catch (e) { screen.querySelector('.empty').textContent = `Não carregou: ${e.message}`; return; }
  const active = d.list.find((x) => !x.stopped && x.status !== 'fim');
  const past = d.list.filter((x) => x !== active);
  const habitOpts = d.habits.filter((h) => h.group !== 'noite').map((h) => `<option value="${h.key}">${esc(h.label)}</option>`).join('');
  screen.innerHTML = `<header class="top"><a class="back-link" href="#tendencias">‹ Corpo</a></header>
    <h1 class="td-title">Experimentos</h1><p class="td-sub">Um hábito por algumas semanas, contra as 4 semanas antes.</p>
    ${active ? `<section class="card ex-on">${cardHead('pulse', expName(active), { color: 'var(--accent)' })}${resultHtml(active, true)}
      <button type="button" class="btn ghost" data-stop="${active.id}">Encerrar agora</button></section>`
    : `<section class="card">${cardHead('pulse', 'Novo experimento', { color: 'var(--accent)' })}
      <div class="ex-pre">${PRESETS.map((p, i) => `<button type="button" class="chip" data-pre="${i}">${esc(p.name)}</button>`).join('')}</div>
      <form class="ex-form">
        <label>Hábito<select name="habit">${habitOpts}</select></label>
        <label>Combinado<select name="mode"><option value="evitar">Evitar todo dia</option><option value="fazer">Fazer todo dia</option></select></label>
        <label>Duração<select name="days"><option value="14">2 semanas</option><option value="21">3 semanas</option><option value="28">4 semanas</option></select></label>
        <label>Começa<select name="start"><option value="${d.today}">Hoje</option><option value="${addD(d.today, 1)}">Amanhã</option></select></label>
        <button type="submit" class="btn">Começar</button>
      </form>
      <p class="note">Marque no Registro do dia como sempre (o hábito, ou "Doente"). Os dias fora do combinado e os dias doentes não contam. O efeito de cada dia é lido na manhã seguinte: REC, HRV da noite, FC de repouso e sono. "Melhor" ou "pior" só aparece com 7+ dias cumpridos e quando a diferença passa do vai e vem normal dos seus dias.</p></section>`}
    ${past.length ? `<section class="card">${cardHead('book', 'Anteriores')}${past.map((x) => `<details class="ex-past"><summary><b>${esc(expName(x))}</b><small>${fmt(x.start)} – ${fmt(x.stopped ?? x.end)}</small></summary>${resultHtml(x, false)}
      <button type="button" class="btn ghost" data-del="${x.id}">Apagar</button></details>`).join('')}</section>` : ''}`;
  foldNotes(screen);
  const post = async (path, body) => { try { await api(path, { method: 'POST', body: JSON.stringify(body) }); } catch (e) { alertBox(e); } renderExperiments(screen, api); };
  const alertBox = (e) => { const p = document.createElement('p'); p.className = 'empty'; p.textContent = /409/.test(e.message) ? 'Já existe um experimento em andamento.' : `Não salvou: ${e.message}`; screen.append(p); };
  const f = screen.querySelector('.ex-form');
  screen.querySelectorAll('[data-pre]').forEach((b) => b.addEventListener('click', () => { const p = PRESETS[Number(b.dataset.pre)]; f.habit.value = p.habit; f.mode.value = p.mode;
    screen.querySelectorAll('[data-pre]').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); }));
  f?.addEventListener('submit', (e) => { e.preventDefault(); post('/api/experiments', { habit: f.habit.value, mode: f.mode.value, days: Number(f.days.value), start: f.start.value }); });
  screen.querySelector('[data-stop]')?.addEventListener('click', (e) => post('/api/experiments/stop', { id: Number(e.currentTarget.dataset.stop) }));
  screen.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', () => post('/api/experiments/stop', { id: Number(b.dataset.del), remove: true })));
}
const addD = (iso, n) => { const t = new Date(iso + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
