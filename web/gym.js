// Academia (21/12): tela por cima para marcar os exercícios feitos (em qualquer ordem) e a carga de cada um.
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const kgTxt = (v) => (v == null ? '' : String(v).replace('.', ','));
const dm = (d) => `${d.slice(8)}/${d.slice(5, 7)}`;

export async function openGym(api, date) {
  document.querySelector('.gym-ov')?.remove();
  const ov = document.createElement('div');
  ov.className = 'gym-ov'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', 'Exercícios da academia');
  ov.innerHTML = '<div class="gym-panel"><p class="empty">Carregando…</p></div>';
  document.body.append(ov); document.body.classList.add('no-scroll');
  const close = () => { document.activeElement?.blur?.(); ov.remove(); document.body.classList.remove('no-scroll'); window.dispatchEvent(new CustomEvent('rec:gym', { detail: { date } })); };
  ov.addEventListener('click', (e) => { if (e.target === ov) close(); });
  let g;
  try { g = await api(`/api/gym?date=${date}`, { method: 'GET' }); }
  catch (e) { ov.querySelector('.gym-panel').innerHTML = `<p class="empty">Não carregou: ${esc(e.message)}</p><button type="button" class="gym-x" aria-label="Fechar">×</button>`; ov.querySelector('.gym-x').onclick = close; return; }
  const all = g.sessions.flatMap((s) => s.ex);
  const count = () => `${all.filter((x) => x.done).length} de ${all.length}`;
  ov.querySelector('.gym-panel').innerHTML = `
    <div class="gym-head"><div><b>${esc(g.sessions.length === 1 ? g.sessions[0].title : 'Academia')}</b><small class="gym-count">${count()} feitos</small></div>
      <button type="button" class="gym-x" aria-label="Fechar">×</button></div>
    ${g.sessions.length ? g.sessions.map((s) => `
      ${g.sessions.length > 1 ? `<p class="gym-sub">${esc(s.title)}</p>` : ''}${s.note ? `<p class="gym-note">${esc(s.note)}</p>` : ''}
      <ul class="gym-list">${s.ex.map((x) => `<li class="gym-ex${x.done ? ' is-done' : ''}" data-key="${esc(x.key)}" data-name="${esc(x.name)}">
        <button type="button" class="gym-ck" role="checkbox" aria-checked="${x.done}" aria-label="${esc(x.name)}"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 10.5l3.2 3.2L15 7"/></svg></button>
        <span class="gym-t"><b>${esc(x.name)}</b><small>${[x.sets, x.last ? `última ${kgTxt(x.last.kg)} kg (${dm(x.last.date)})` : null].filter(Boolean).map(esc).join(' · ')}</small></span>
        <span class="gym-st"><button type="button" data-st="-2" aria-label="Menos 2 kg em ${esc(x.name)}">−</button><label class="gym-kg"><input type="text" inputmode="decimal" placeholder="${x.last ? kgTxt(x.last.kg) : '–'}" value="${kgTxt(x.kg)}" aria-label="Carga em kg, ${esc(x.name)}"><i>kg</i></label><button type="button" data-st="2" aria-label="Mais 2 kg em ${esc(x.name)}">+</button></span>
      </li>`).join('')}</ul>`).join('') : '<p class="empty">Sem academia no plano deste dia.</p>'}
    <p class="gym-foot">Fica salvo a cada toque. A carga vai para o relatório do treinador.</p>`;
  ov.querySelector('.gym-x').onclick = close;
  const save = async (li) => {
    const kgRaw = li.querySelector('input').value.trim().replace(',', '.');
    const kg = kgRaw === '' ? null : Number(kgRaw);
    if (kgRaw !== '' && !Number.isFinite(kg)) { li.querySelector('input').classList.add('bad'); return; }
    li.querySelector('input').classList.remove('bad');
    try { await api('/api/gym', { method: 'POST', body: JSON.stringify({ date, key: li.dataset.key, name: li.dataset.name, done: li.classList.contains('is-done'), kg }) }); }
    catch { li.classList.add('is-err'); }
  };
  ov.querySelectorAll('.gym-ex').forEach((li) => {
    const x = all.find((e) => e.key === li.dataset.key);
    li.querySelector('.gym-ck').addEventListener('click', () => {
      const on = !li.classList.contains('is-done');
      li.classList.toggle('is-done', on); li.querySelector('.gym-ck').setAttribute('aria-checked', String(on)); if (x) x.done = on;
      // marcou feito sem digitar carga: usa a da última vez
      const inp = li.querySelector('input'); if (on && !inp.value && x?.last) inp.value = kgTxt(x.last.kg);
      ov.querySelector('.gym-count').textContent = `${count()} feitos`;
      save(li);
    });
    li.querySelector('input').addEventListener('change', () => save(li));
    // 24/12: − e + ajustam de 2 em 2 kg a partir da última carga (digitar continua valendo); salva quando você para de tocar
    let tm = null;
    li.querySelectorAll('[data-st]').forEach((b) => b.addEventListener('click', () => {
      const inp = li.querySelector('input'), cur = Number((inp.value || kgTxt(x?.last?.kg) || '').replace(',', '.')) || 0;
      inp.value = kgTxt(Math.max(0, cur + Number(b.dataset.st))) ; clearTimeout(tm); tm = setTimeout(() => save(li), 500);
    }));
  });
}
