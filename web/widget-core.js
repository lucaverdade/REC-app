// REC — desenho do widget (Scriptable). Baixado pelo script "REC" a cada atualização: mudanças aqui chegam sozinhas no iPhone.
// exporta: (APP, family) => ListWidget

const STOPS = ['#e2614f', '#d98aa6', '#b3a7e6', '#86c3f2', '#74e6ff'].map((h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)));
const hex = (c) => '#' + c.map((n) => Math.round(n).toString(16).padStart(2, '0')).join('');
function rgb(v) {
  if (v == null) return [107, 109, 117];
  const x = Math.max(0, Math.min(100, v)) / 25, i = Math.min(3, Math.floor(x)), k = x - i;
  return STOPS[i].map((a, j) => a + (STOPS[i + 1][j] - a) * k);
}
const col = (c, a = 1) => new Color(hex(c), a);

// anel: trilho tingido, arco grosso com ponta redonda, número grande com % ao lado
function ring(v, c, dim, S) {
  const W = S * 0.1, dc = new DrawContext();
  dc.size = new Size(S, S); dc.opaque = false; dc.respectScreenScale = true;
  const r = (S - W) / 2 - 2, cx = S / 2, cy = S / 2;
  const arc = (to, colorAt) => {
    const steps = Math.max(2, Math.ceil(to * 160));
    for (let s = 0; s < steps; s++) {
      const a1 = -Math.PI / 2 + 2 * Math.PI * to * (s / steps), a2 = -Math.PI / 2 + 2 * Math.PI * to * ((s + 1) / steps);
      const p = new Path(); p.move(new Point(cx + r * Math.cos(a1), cy + r * Math.sin(a1))); p.addLine(new Point(cx + r * Math.cos(a2), cy + r * Math.sin(a2)));
      dc.addPath(p); dc.setStrokeColor(colorAt(s / steps)); dc.setLineWidth(W); dc.strokePath();
    }
    // pontas redondas
    for (const t of [0, to]) {
      const a = -Math.PI / 2 + 2 * Math.PI * t;
      dc.setFillColor(colorAt(t / to)); dc.fillEllipse(new Rect(cx + r * Math.cos(a) - W / 2, cy + r * Math.sin(a) - W / 2, W, W));
    }
  };
  arc(1, () => col(c, 0.16));
  // arco em degradê pela escala de cores, do 0 até o valor do dia (igual ao app)
  if (v != null) arc(Math.max(0.02, v / 100), (k) => col(rgb(v * k), dim ? 0.45 : 1));
  const txt = v == null ? '–' : String(v), fs = S * 0.34, w = txt.length * fs * 0.56;
  dc.setFont(Font.semiboldRoundedSystemFont(fs)); dc.setTextColor(dim ? new Color('#ffffff', 0.5) : Color.white());
  dc.drawText(txt, new Point(cx - (w + fs * 0.32) / 2, cy - fs * 0.62));
  if (v != null) { dc.setFont(Font.mediumRoundedSystemFont(fs * 0.36)); dc.setTextColor(col(c, dim ? 0.5 : 0.9)); dc.drawText('%', new Point(cx - (w + fs * 0.32) / 2 + w + 2, cy - fs * 0.05)); }
  return dc.getImage();
}

function centered(parent, build) { const s = parent.addStack(); s.addSpacer(); build(s); s.addSpacer(); return s; }
function label(stack, t, size, color, weight = 'semibold') {
  const x = stack.addText(t); x.font = weight === 'bold' ? Font.boldRoundedSystemFont(size) : weight === 'regular' ? Font.regularRoundedSystemFont(size) : Font.semiboldRoundedSystemFont(size);
  x.textColor = color; x.lineLimit = 1; x.minimumScaleFactor = 0.7; return x;
}

const draw = async (APP, family) => {
  let d = null;
  try { d = await new Request(`${APP}/api/widget`).loadJSON(); } catch (e) { d = null; }
  const w = new ListWidget();
  w.url = APP; w.refreshAfterDate = new Date(Date.now() + 30 * 60 * 1000);
  if (!d || d.error) { w.backgroundColor = new Color('#0b0b0d'); label(w, 'REC: sem conexão', 13, new Color('#9a9ca3')); return w; }

  const wait = d.ready == null && d.readyPrev != null;
  const v = d.ready ?? d.readyPrev, c = rgb(v);
  // fundo: preto com um brilho da cor da Prontidão vindo de cima
  const g = new LinearGradient(); g.colors = [col(c, wait ? 0.14 : 0.32), new Color('#0b0b0d')]; g.locations = [0, 0.75]; w.backgroundGradient = g;
  const grey = new Color('#ffffff', 0.55), white = Color.white(), red = new Color('#e2614f'), green = new Color('#74e6ff');

  // 08/12: sinais contra a base (HRV em %, FC de repouso em bpm), sono, treino de hoje (se falta) e de amanhã
  const num = (x) => { const m = String(x ?? '').match(/-?[\d.,]+/); return m ? Number(m[0].replace(',', '.')) : null; };
  const sigTxt = (o, kind) => {
    if (!o) return { val: '–', d: '', bad: false };
    const v1 = num(o.v), b = num(o.base); let dd = '';
    if (v1 != null && b) { const x = kind === 'pct' ? Math.round(((v1 - b) / b) * 100) : Math.round(v1 - b); if (Math.abs(x) >= (kind === 'pct' ? 3 : 1)) dd = `${x > 0 ? '+' : '−'}${Math.abs(x)}${kind === 'pct' ? '%' : ''}`; }
    return { val: v1 == null ? '–' : String(v1), d: dd, bad: (o.z ?? 0) <= -1, good: (o.z ?? 0) >= 1 };
  };
  const hm = (m) => (m == null ? '–' : `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}`);
  const sesTxt = (p) => [p.label, p.min ? `${p.min} min` : null, p.zona].filter(Boolean).join(' · ');
  const pending = (d.planned ?? []).filter((p) => !p.done), tom = d.tomorrow ?? [];
  const cell = (parent, k, val, dl, bad, good, size = 20) => {
    const s = parent.addStack(); s.layoutVertically();
    label(s, k, 10, grey, 'regular');
    const r = s.addStack(); r.bottomAlignContent(); label(r, val, size, white, 'bold');
    if (dl) { r.addSpacer(2); label(r, dl, 10, bad ? red : good ? green : grey, 'semibold'); }
  };
  const sessions = (parent, max) => {
    let n = 0;
    if (pending.length && new Date().getHours() < 20) {
      label(parent, 'Hoje', 10, grey, 'regular');
      for (const p of pending.slice(0, 1)) { label(parent, sesTxt(p), 13, white); n++; }
      parent.addSpacer(4);
    }
    label(parent, 'Amanhã', 10, grey, 'regular');
    if (!tom.length) label(parent, 'Descanso', 13, white);
    for (const p of tom.slice(0, Math.max(1, max - n))) label(parent, sesTxt(p), 13, white);
  };
  const H = sigTxt(d.hrv, 'pct'), R = sigTxt(d.rhr, 'abs');

  if (family === 'small') {
    w.setPadding(12, 12, 12, 12);
    w.addSpacer();
    centered(w, (s) => { const im = s.addImage(ring(v, c, wait, 200)); im.imageSize = new Size(96, 96); });
    w.addSpacer(6);
    centered(w, (s) => label(s, wait ? 'ontem · esperando a noite' : `REC ${d.rec ?? '–'} · HRV ${H.val}`, 12, grey));
    if (tom[0]) { w.addSpacer(2); centered(w, (s) => label(s, `Amanhã: ${tom[0].label}`, 11, white)); }
    w.addSpacer();
    return w;
  }

  // médio: anel à esquerda; à direita, alerta (se houver), REC · HRV · FC de repouso e o treino
  w.setPadding(14, 14, 14, 14);
  const row = w.addStack(); row.centerAlignContent();
  const left = row.addStack(); left.layoutVertically(); left.centerAlignContent();
  const im = left.addImage(ring(v, c, wait, 240)); im.imageSize = new Size(family === 'large' ? 130 : 108, family === 'large' ? 130 : 108);
  if (wait) { left.addSpacer(2); const lb = left.addStack(); lb.size = new Size(108, 0); lb.addSpacer(); label(lb, 'ontem', 11, grey, 'regular'); lb.addSpacer(); }
  row.addSpacer(14);
  const right = row.addStack(); right.layoutVertically();
  if (d.title) { label(right, d.title.replace(/\.$/, ''), 12, red); right.addSpacer(4); }
  const nums = right.addStack(); nums.spacing = 12;
  cell(nums, 'REC', d.rec == null ? '–' : String(d.rec), '', false, false);
  cell(nums, 'HRV', H.val, H.d, H.bad, H.good);
  cell(nums, 'FC rep.', R.val, R.d, R.bad, R.good);
  if (family === 'large') {
    right.addSpacer(8);
    const n2 = right.addStack(); n2.spacing = 12;
    cell(n2, 'Sono', hm(d.sleep), '', false, false, 18);
    cell(n2, 'Strain', String(d.strain ?? 0), d.target ? `/${d.target}` : '', false, false, 18);
    cell(n2, 'Forma', d.form == null ? '–' : `${d.form > 0 ? '+' : d.form < 0 ? '−' : ''}${Math.abs(d.form)}%`, '', false, false, 18);
  }
  right.addSpacer(8);
  sessions(right, family === 'large' ? 3 : 1);
  return w;
};
if (typeof module !== 'undefined') module.exports = draw; // modo carregador (importModule)
