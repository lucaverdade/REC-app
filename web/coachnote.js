// Comentário para o treinador (14/12): por treino, por dia e da semana. Vai para o relatório do treinador na hora.
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function noteBox({ key, date, title = '', text = '', reply = '', label = 'Comentário para o treinador', ph = 'Ex.: perna pesada no 3º tiro' }) {
  return `<details class="cn${text ? ' has' : ''}" data-cn-key="${esc(key)}" data-cn-date="${esc(date)}" data-cn-title="${esc(title)}">
    <summary><span class="cn-l">${esc(label)}</span>${text ? `<span class="cn-t">${esc(text)}</span>` : ''}</summary>
    <textarea rows="3" maxlength="800" placeholder="${esc(ph)}">${esc(text)}</textarea>
    <div class="cn-row"><small class="cn-s"></small><button type="button" class="chip" data-cn-save>Salvar</button></div>
  </details>${reply ? `<div class="cn-reply"><small>Resposta do treinador</small><p>${esc(reply)}</p></div>` : ''}`;
}

export function bindNotes(root, api, onSaved) {
  if (root._cnBound) return; root._cnBound = true;
  root.addEventListener('click', async (ev) => {
    const b = ev.target.closest('[data-cn-save]'); if (!b) return;
    const box = b.closest('.cn'), ta = box.querySelector('textarea'), st = box.querySelector('.cn-s');
    const text = ta.value.trim();
    b.disabled = true; st.textContent = 'Salvando…';
    try {
      await api('/api/coach-notes', { method: 'POST', body: JSON.stringify({ key: box.dataset.cnKey, date: box.dataset.cnDate, title: box.dataset.cnTitle, text }) });
      st.textContent = text ? 'Salvo. Já está no relatório do treinador.' : 'Apagado.';
      box.classList.toggle('has', !!text);
      let t = box.querySelector('.cn-t');
      if (text) { if (!t) { t = document.createElement('span'); t.className = 'cn-t'; box.querySelector('summary').append(t); } t.textContent = text; } else t?.remove();
      onSaved?.(box.dataset.cnKey, text);
    } catch (e) { st.textContent = `Não salvou: ${e.message}`; }
    b.disabled = false;
  });
}
