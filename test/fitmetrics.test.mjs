import { hrRecovery, durability, thresholdTest, frielZones } from '../web/fitmetrics.js';
let fail = 0; const ok = (c, m) => { if (!c) { fail++; console.log('FALHA', m); } };
// intervalos de corrida: 4 × (4 min forte FC→172, 2 min parado com FC caindo 30 bpm em 60 s)
const R = []; let t = 0, d = 0, hr = 120;
for (let k = 0; k < 600; k++, t++) { hr = Math.min(150, hr + 0.1); d += 3; R.push({ t, hr, speed: 3, dist: d }); }
for (let rep = 0; rep < 4; rep++) {
  for (let k = 0; k < 240; k++, t++) { hr = Math.min(172, hr + 0.3); d += 4.2; R.push({ t, hr, speed: 4.2, dist: d }); }
  for (let k = 0; k < 120; k++, t++) { hr = k < 60 ? 172 - k * 0.5 : hr - 0.1; R.push({ t, hr, speed: 0.2, dist: d }); }
}
const r = hrRecovery(R, 'corrida'); ok(r && r.n === 4 && Math.abs(r.drop - 30) <= 2, `recuperação ${JSON.stringify(r && { n: r.n, drop: r.drop })}`);
// longão 2 h com FC subindo 10 bpm na 2ª hora para a mesma velocidade
const L = []; for (let s = 0; s < 7200; s += 5) L.push({ t: s, hr: s < 3600 ? 140 : 140 + ((s - 3600) / 3600) * 14, speed: 3.0, dist: s * 3 });
const du = durability(L, 'corrida'); ok(du && du.decoup > 3 && du.decoup < 6, `durabilidade ${du?.decoup}`);
// teste: 10 min aquecendo, 30 min forte (FC 165→172), 10 min soltando
const T = []; let dd = 0; for (let s = 0; s < 3000; s += 2) { const hard = s >= 600 && s < 2400; const sp = hard ? 4.0 : 2.8; dd += sp * 2; T.push({ t: s, hr: hard ? 165 + ((s - 600) / 1800) * 7 : 140, speed: sp, dist: dd }); }
const th = thresholdTest(T, 'corrida'); ok(th && Math.abs(th.lthr - 170) <= 2 && Math.abs(th.pace - 250) < 3, `limiar ${JSON.stringify(th)}`);
const z = frielZones(170, 250, 'corrida'); ok(z[3].lo === 162 && z[3].hi === 168 && z[1].paceLo === 285, JSON.stringify(z[3]) + JSON.stringify(z[1]));
console.log(fail ? `fit: ${fail} falha(s)` : 'fit OK'); if (fail) process.exit(1);
