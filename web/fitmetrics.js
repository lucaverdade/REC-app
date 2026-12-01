// Métricas tiradas do arquivo do relógio (01/12), no navegador. Funções puras: recebem [{t (s), hr, speed (m/s), dist (m)}].
// 1) Recuperação da FC: quanto a FC cai em 60 s depois de um esforço forte seguido de parada (Apple Watch "Cardio Recovery").
// 2) Durabilidade: eficiência (velocidade ÷ FC) dos minutos 10–60 contra a da 2ª hora em diante, em treinos ≥ 90 min
//    (TrainingPeaks "decoupling"). Positivo = perdeu eficiência (mais FC para a mesma velocidade).
// 3) Teste de limiar (Friel): melhor bloco de 30 min; FC de limiar = média dos últimos 20 min; pace/velocidade do bloco.

const at = (R, i, t) => { // FC interpolada no tempo t, procurando a partir do índice i
  for (let k = i; k < R.length - 1; k++) {
    if (R[k + 1].t >= t) { const a = R[k], b = R[k + 1]; if (a.hr == null || b.hr == null) return null; if (b.t - a.t > 15) return null; return a.hr + ((t - a.t) / Math.max(1, b.t - a.t)) * (b.hr - a.hr); }
  }
  return null;
};
const avg = (v) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : null);
const median = (v) => { if (!v.length) return null; const s = [...v].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };

export function hrRecovery(recs, sport) {
  const R = recs.filter((r) => r.t != null && r.hr != null);
  if (R.length < 120) return null;
  const maxHr = Math.max(...R.map((r) => r.hr));
  const moving = sport === 'corrida' ? 1.6 : sport === 'bike' ? 2.5 : 0.4; // m/s
  const ev = [];
  let i = 30;
  while (i < R.length - 10) {
    const r = R[i], prevFast = R.slice(Math.max(0, i - 30), i).filter((x) => (x.speed ?? 0) >= moving).length >= 20;
    // parou: velocidade baixa agora e nos próximos ~50 s, vindo de esforço forte (≥ 85% da FC máx. do treino)
    const stopped = (r.speed ?? 0) < moving * 0.5 && prevFast && r.hr >= 0.85 * maxHr;
    if (stopped) {
      const end = R.findIndex((x, k) => k > i && x.t >= r.t + 55);
      const still = end > 0 && R.slice(i, end).every((x) => (x.speed ?? 0) < moving * 0.6);
      const h60 = still ? at(R, i, r.t + 60) : null;
      if (h60 != null) { ev.push({ t: r.t - R[0].t, from: r.hr, drop: Math.round(r.hr - h60) }); i = end + 30; continue; }
    }
    i++;
  }
  // fim do arquivo: se o relógio seguiu gravando parado depois do esforço
  if (!ev.length) {
    const lastFast = R.map((x) => (x.speed ?? 0) >= moving).lastIndexOf(true);
    if (lastFast > 0 && R[lastFast].hr >= 0.8 * maxHr && R.at(-1).t - R[lastFast].t >= 60) {
      const h60 = at(R, lastFast, R[lastFast].t + 60);
      if (h60 != null) ev.push({ t: R[lastFast].t - R[0].t, from: R[lastFast].hr, drop: Math.round(R[lastFast].hr - h60), end: true });
    }
  }
  if (!ev.length) return { n: 0, drop: null, events: [] };
  return { n: ev.length, drop: median(ev.map((e) => e.drop)), events: ev.slice(0, 12) };
}

export function durability(recs, sport) {
  const R = recs.filter((r) => r.t != null && r.hr != null && r.hr > 60);
  if (R.length < 60) return null;
  const t0 = R[0].t, T = R.at(-1).t - t0;
  if (T < 90 * 60) return null;
  const moving = sport === 'corrida' ? 1.6 : sport === 'bike' ? 3 : null;
  if (!moving) return null;
  const ef = (a, b) => { const xs = R.filter((r) => r.t - t0 >= a && r.t - t0 < b && (r.speed ?? 0) >= moving); if (xs.length < 60) return null; const v = avg(xs.map((x) => x.speed)), h = avg(xs.map((x) => x.hr)); return { v, h, ef: v / h }; };
  const A = ef(600, 3600), B = ef(3600, T + 1);
  if (!A || !B) return null;
  return { decoup: Math.round((A.ef / B.ef - 1) * 1000) / 10, hrA: Math.round(A.h), hrB: Math.round(B.h), vA: A.v, vB: B.v, min: Math.round(T / 60) };
}

export function thresholdTest(recs, sport) {
  const R = recs.filter((r) => r.t != null && r.hr != null && r.dist != null);
  if (R.length < 100) return null;
  const W = 30 * 60;
  let best = null;
  for (let i = 0, j = 0; i < R.length; i++) {
    while (j < R.length && R[j].t - R[i].t < W) j++;
    if (j >= R.length) break;
    const v = (R[j].dist - R[i].dist) / (R[j].t - R[i].t);
    if (!best || v > best.v) best = { i, j, v };
  }
  if (!best) return null;
  const blk = R.slice(best.i, best.j + 1), tEnd = R[best.j].t;
  const last20 = blk.filter((r) => r.t >= tEnd - 20 * 60);
  const lthr = Math.round(avg(last20.map((r) => r.hr)));
  return { lthr, speed: best.v, pace: sport === 'corrida' ? 1000 / best.v : null, kmh: best.v * 3.6, startMin: Math.round((R[best.i].t - R[0].t) / 60) };
}

// Zonas de Joe Friel a partir do limiar (5 zonas). FC: % da FC de limiar. Corrida: pace em % do pace de limiar.
export function frielZones(lthr, paceS, sport) {
  const hr = sport === 'bike'
    ? [[0, 0.81], [0.81, 0.89], [0.90, 0.93], [0.94, 0.99], [1.0, 1.06]]
    : [[0, 0.85], [0.85, 0.89], [0.90, 0.94], [0.95, 0.99], [1.0, 1.06]];
  const zones = hr.map(([a, b], k) => ({ z: k + 1, lo: k ? Math.round(lthr * a) : null, hi: Math.round(lthr * b) }));
  if (paceS && sport === 'corrida') {
    const pz = [[1.29, null], [1.14, 1.29], [1.06, 1.13], [0.99, 1.05], [null, 0.99]];
    zones.forEach((z, k) => { const [slow, fast] = [pz[k][1], pz[k][0]]; z.paceLo = fast != null ? Math.round(paceS * fast) : null; z.paceHi = slow != null ? Math.round(paceS * slow) : null; });
  }
  return zones;
}
