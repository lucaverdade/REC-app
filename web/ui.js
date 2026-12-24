// Padrão visual (04/11): cartão único, cabeçalho com ícone, explicação atrás do ⓘ, números que contam.
const P = (d) => `<svg viewBox="0 0 24 24" class="ic" aria-hidden="true">${d}</svg>`;
export const ICON = {
  moon: P('<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>'),
  bolt: P('<path d="M13 3L5 14h6l-1 7 8-11h-6z"/>'),
  clock: P('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'),
  smile: P('<circle cx="12" cy="12" r="8.5"/><path d="M8.5 14.5c1.8 2 5.2 2 7 0M9 9.8h.01M15 9.8h.01"/>'),
  book: P('<path d="M5 5.5A2.5 2.5 0 0 1 7.5 3H19v15H7.5A2.5 2.5 0 0 0 5 20.5z"/><path d="M5 20.5A2.5 2.5 0 0 1 7.5 18H19v3H7.5"/>'),
  trend: P('<path d="M4 17l5-5 4 3 7-8"/><path d="M15 7h5v5"/>'),
  flag: P('<path d="M6 21V4h11l-2.5 4L17 12H6"/>'),
  sun: P('<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6 6 6M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4"/>'),
  cloud: P('<path d="M7 18h10a4 4 0 0 0 .4-8 6 6 0 0 0-11.5 1.6A3.2 3.2 0 0 0 7 18z"/>'),
  partly: P('<circle cx="8" cy="8" r="3"/><path d="M8 2.5v1.2M2.5 8h1.2M4.1 4.1l.9.9M12 4.1l-.8.8"/><path d="M9 19h8.5a3.5 3.5 0 0 0 .3-7 5 5 0 0 0-9.6 1.4A2.9 2.9 0 0 0 9 19z"/>'),
  rain: P('<path d="M7 15h10a4 4 0 0 0 .4-8 6 6 0 0 0-11.5 1.6A3.2 3.2 0 0 0 7 15z"/><path d="M9 18l-1 2.5M13 18l-1 2.5M17 18l-1 2.5"/>'),
  flame: P('<path d="M12 3c1 4 5 5.5 5 10a5 5 0 0 1-10 0c0-2.5 1.5-3.5 2-5 .8 1.5 2 2 3 2-1-2.5-.5-5 0-7z"/>'),
  check: P('<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M8.5 12.2l2.4 2.4 4.8-5"/>'),
  fork: P('<path d="M7 3v7a2 2 0 0 0 4 0V3M9 12v9M16.5 3C15 4 14.5 6 14.5 9v3.5H17V3zM17 12.5V21"/>'),
  route: P('<circle cx="6" cy="18" r="2"/><circle cx="18" cy="6" r="2"/><path d="M8 18h7a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h7"/>'),
  heart: P('<path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.5-7 10-7 10z"/>'),
  swim: P('<path d="M3 17c2 0 2-1.5 4.5-1.5S9.5 17 12 17s2.5-1.5 4.5-1.5S19 17 21 17M3 12.5c2 0 2-1.5 4.5-1.5S9.5 12.5 12 12.5 14.5 11 16.5 11 19 12.5 21 12.5"/><circle cx="15" cy="6" r="1.8"/>'),
  bike: P('<circle cx="6" cy="16" r="3.5"/><circle cx="18" cy="16" r="3.5"/><path d="M6 16l4-7h5l3 7M10 9l3 7M14 6h2"/>'),
  run: P('<circle cx="14.5" cy="4.5" r="1.8"/><path d="M8 21l3-6 3 2v5M6.5 12l3.5-4 4 1 2 3 3 1"/>'),
  gel: P('<path d="M9 3h6l-1 3v12a2 2 0 0 1-4 0V6z"/><path d="M10 11h4"/>'),
  gear: P('<circle cx="12" cy="12" r="3"/><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7"/><circle cx="12" cy="12" r="6.5"/>'),
  // 17/11: ícones com significado próprio (antes vários cartões dividiam lua, raio e livro)
  wave: P('<path d="M3 12c2 0 2.5-5 4.5-5S10 17 12 17s2.5-10 4.5-10S19 12 21 12"/>'),
  layers: P('<path d="M12 4l8.5 4.5L12 13 3.5 8.5z"/><path d="M3.5 12.5L12 17l8.5-4.5M3.5 16.5L12 21l8.5-4.5"/>'),
  grid: P('<rect x="4" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5"/>'),
  ring: P('<circle cx="12" cy="12" r="8.5" opacity=".35"/><path d="M12 3.5a8.5 8.5 0 0 1 8.2 10.7"/>'),
  pulse: P('<path d="M3 12h4l2-5 4 10 2-5h6"/>'),
  bars: P('<path d="M5 20v-6M10 20V9M15 20v-9M20 20V5"/>'),
  stopwatch: P('<circle cx="12" cy="13" r="7.5"/><path d="M12 9v4l2.5 1.5M10 2.5h4"/>'),
};

/** Cabeçalho de cartão: ícone + título (+ valor à direita) (+ ⓘ que abre a explicação). */
export function cardHead(icon, title, { right = '', info = '', color = '' } = {}) {
  return `<header class="ch"${color ? ` style="--ic:${color}"` : ''}>${ICON[icon] ?? ''}<h2>${title}</h2>${right ? `<span class="ch-r">${right}</span>` : ''}${info ? '<button type="button" class="info-btn" aria-label="Como funciona" aria-expanded="false">i</button>' : ''}</header>${info ? `<div class="card-info" hidden>${info}</div>` : ''}`;
}

// ⓘ: abre e fecha a explicação do cartão (um único ouvinte para o app todo)
if (!window.__infoBound) {
  window.__infoBound = true;
  document.addEventListener('click', (e) => {
    const b = e.target.closest?.('.info-btn'); if (!b) return;
    const inf = b.closest('.card')?.querySelector('.card-info'); if (!inf) return;
    inf.hidden = !inf.hidden; b.setAttribute('aria-expanded', String(!inf.hidden));
  });
}

/** Números que contam até o valor (respeita "reduzir movimento"). Usa data-count="valor" e data-dec. */
export function countUp(root) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  root.querySelectorAll('[data-count]').forEach((el) => {
    const to = Number(el.dataset.count); if (!Number.isFinite(to)) return;
    const dec = Number(el.dataset.dec ?? 0), t0 = performance.now(), dur = 700;
    const fmt = (v) => v.toLocaleString('pt-BR', { minimumFractionDigits: dec, maximumFractionDigits: dec });
    const step = (t) => { const k = Math.min(1, (t - t0) / dur), e = 1 - (1 - k) ** 3; el.textContent = fmt(to * e); if (k < 1) requestAnimationFrame(step); };
    el.textContent = fmt(0); requestAnimationFrame(step);
  });
}

// cor contínua da Prontidão (04/11, opção C3): brasa → rosa-claro → lavanda → azul → gelo
const READY_STOPS = ['#e2614f', '#d98aa6', '#b3a7e6', '#86c3f2', '#74e6ff'].map((h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)));
export function readyColor(v) {
  if (v == null) return 'var(--mute)';
  const x = Math.max(0, Math.min(100, v)) / 25, i = Math.min(3, Math.floor(x)), k = x - i;
  return `rgb(${READY_STOPS[i].map((c, j) => Math.round(c + (READY_STOPS[i + 1][j] - c) * k)).join(',')})`;
}


/** Anel herói (05/11): arco em degradê até o valor, ponta luminosa, brilho que respira e número que conta.
 *  stops: cores ao longo do arco (do início ao fim); frac 0–1. animateRings(root) dispara a animação. */
export function heroRing({ id = '', frac = 0, text = '–', count = null, dec = 0, unit = '', stops = null, color = 'var(--mute)', sub = '', aria = '', size = '', attrs = '', empty = false, mark = null }) {
  const f = empty ? 0 : Math.max(0.015, Math.min(1, frac));
  const cs = stops ?? [`color-mix(in srgb, ${color} 45%, transparent)`, color];
  const g = cs.map((c, i) => `${c} calc(var(--p) * ${(i / (cs.length - 1)).toFixed(3)} * 1turn)`).join(', ');
  const end = cs[cs.length - 1];
  const tag = id ? 'button type="button"' : 'div';
  return `<${tag} class="hring${size ? ` hring--${size}` : ''}${empty ? ' is-empty' : ''}"${id ? ` data-ring="${id}"` : ''} data-p="${f}" ${aria ? `aria-label="${aria.replace(/"/g, '&quot;')}"` : ''} ${attrs}
    style="--grad: conic-gradient(${g}, transparent 0); --end: ${end}; --start: ${cs[0]}">
    <span class="hr-ring">
      <span class="hr-glow"></span><span class="hr-track"></span><span class="hr-arc"></span>
      ${empty ? '' : '<span class="hr-cap"></span><span class="hr-start"></span>'}
      ${mark != null && mark > 0 ? `<span class="hr-mark" style="--m:${Math.min(1, mark).toFixed(4)}"></span>` : ''}
      <span class="hr-val"><span><span${count != null ? ` data-count="${count}" data-dec="${dec}"` : ''}>${text}</span>${unit && !empty ? `<small>${unit}</small>` : ''}</span></span>
    </span>
    ${sub ? `<span class="rt-sub">${sub}</span>` : ''}
  </${id ? 'button' : 'div'}>`;
}
export function animateRings(root) {
  requestAnimationFrame(() => requestAnimationFrame(() => root.querySelectorAll('.hring').forEach((h) => h.style.setProperty('--p', h.dataset.p))));
}
export const readyStops = (v) => [0, 0.25, 0.5, 0.75, 1].map((k) => readyColor(v == null ? 0 : v * k));

// Strain 0–21 (01/12): escala com teto, como a do Whoop, calibrada no histórico do Luca. Por baixo continua a carga
// (TRIMP na régua do Relative Effort), que soma por semana e alimenta Fitness/Fadiga. Só o dia e cada treino viram 0–21:
// 21 × (1 − e^(−carga/64,6)). Dia típico de treino ≈ 8, top 10% dos dias ≈ 14, longão de 3 h ≈ 17, 70.3 ≈ 21.
export const S21_K = 64.6;
export const s21 = (re) => (re == null ? null : Math.min(21, 21 * (1 - Math.exp(-Math.max(0, Number(re)) / S21_K))));
export const fs21 = (re) => (re == null ? '–' : (Math.round(s21(re) * 10) / 10).toFixed(1).replace('.', ','));
export const s21Band = (x) => { if (x == null) return ''; const v = Math.round(x * 10) / 10; return v < 10 ? 'leve' : v < 14 ? 'moderado' : v < 18 ? 'alto' : 'máximo'; };

// 24/12: um só desenho para treino em todas as telas: círculo vazado = previsto, cheio = feito, meio = parcial, traço = não feito
export const stIcon = (st) => `<svg class="ts-st is-${st}" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.5"/>${st === 'feito' ? '<path d="M7.8 12.4l2.8 2.8 5.6-6"/>' : st === 'parcial' ? '<path d="M12 2.5a9.5 9.5 0 0 1 0 19z" class="half"/>' : st === 'nao_feito' ? '<path d="M8.5 12h7"/>' : ''}</svg>`;
/** Linhas de treino. Cada item: { sport, title, sub, status, planned, done, href, after, desc }. */
export const sesRows = (xs) => `<ul class="srows">${xs.map((x) => { const v = x.done ?? x.planned;
  const inner = `${stIcon(x.status ?? 'previsto')}<span><b>${x.title}</b><small>${x.sub ?? ''}</small>${x.desc ? `<em class="ses-desc">${x.desc}</em>` : ''}</span>${v != null ? `<span class="ts-v${x.done == null ? ' is-plan' : ''}"><b>${fs21(v)}</b><small>${x.done == null ? 'previsto' : x.planned != null ? `de ${fs21(x.planned)}` : 'Strain'}</small></span>` : ''}`;
  return `<li style="--c:var(--${x.sport}, var(--strain))">${x.href ? `<a class="srow" href="${x.href}">${inner}</a>` : `<div class="srow">${inner}</div>`}${x.after ?? ''}</li>`; }).join('')}</ul>`;
