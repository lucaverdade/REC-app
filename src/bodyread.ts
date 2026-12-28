// Leitura do corpo v2 (01/12): três partes, sempre a partir dos dados, sem rótulo inventado ("prova").
// 1) Estado: cruza os sinais da noite (HRV, FC de repouso, respiração, sono, estresse) com a tendência de 7 noites.
// 2) Por quê: pontua cada causa possível com os dados (treino de ontem, dia muito pesado nos últimos dias, carga
//    acumulada, sono, registro) e cita as 1–2 mais fortes, com número.
// 3) O que esperar: quanto cada causa costuma durar e a partir de quando desconfiar; conta há quantos dias está fora.

export type ReadState = 'recuperado' | 'normal' | 'cansaco' | 'acumulada' | 'noite' | 'voltando' | 'divida' | 'estresse' | 'doenca' | 'fora';
export interface ReadIn {
  date: string;
  z: { hrv: number | null; rhr: number | null; resp: number | null; sleep: number | null; stress: number | null };
  hrvPct: number | null;            // HRV da noite × base, em % (−15 = 15% abaixo)
  rhrDiff: number | null;           // FC de repouso − base, em bpm
  hrv7: 'acima' | 'estavel' | 'fadiga' | 'risco' | null; hrv7Days: number;   // tendência de 7 noites e há quantos dias nela
  offStreak: number;                // dias seguidos (até hoje) com HRV ou FC de repouso z ≤ −1
  illness: boolean;                 // padrão de doença (2+ sinais ruins com respiração ou FC)
  loads: { date: string; load: number }[];   // carga por dia, últimos 7 dias antes de hoje (mais antigo primeiro)
  typical: number | null;           // carga de um dia típico de treino (mediana dos dias com treino, 120 dias)
  maxYear: number | null; max90: number | null;   // maior carga de um dia no ano / em 90 dias (sem os últimos 7)
  acwr: number | null;              // carga de 7 dias ÷ média semanal de 4 semanas
  sleepH: number | null; sleepBase: number | null; debtH: number | null;
  tagsYesterday: string[];
  bedLateMin?: number | null; wakeEarlyMin?: number | null; bedAt?: string | null; // 17/12: horário da noite × o seu normal
  prev?: { date: string; hrvPct: number | null; rhrDiff: number | null; sleepH?: number | null }[]; // 2 dias anteriores (mais antigo primeiro)
}
export interface ReadOut { state: ReadState; title: string; tone: 'ok' | 'atencao' | 'alerta'; lines: string[]; causes: string[] }

const TITLE: Record<ReadState, string> = {
  recuperado: 'Recuperado.', normal: 'Corpo no normal.', cansaco: 'Provável cansaço de treino.', acumulada: 'Carga acumulada.',
  noite: 'Noite ruim.', voltando: 'Voltando ao normal.', divida: 'Sono atrasado.', estresse: 'Estresse fora do treino.', doenca: 'Possível doença.', fora: 'Sinais abaixo do normal.',
};
const WD = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const addD = (iso: string, n: number) => { const t = new Date(iso + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
const wd = (iso: string) => WD[new Date(iso + 'T12:00:00Z').getUTCDay()];
const dm = (iso: string) => `${iso.slice(8)}/${iso.slice(5, 7)}`;
const until = (iso: string) => `${wd(iso)} (${dm(iso)})`;
const ago = (n: number) => (n === 1 ? 'ontem' : `há ${n} dias`);
const x1 = (r: number) => `${r.toFixed(1).replace('.', ',')}×`;
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const nd = (n: number) => (n >= 8 ? '8 dias ou mais' : `${n} dias`); // a série vem de 8 dias
const join = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} e ${xs[xs.length - 1]}` : xs[0] ?? '');

interface Cause { k: string; score: number; why: string; expect: string; days: number }

export function bodyRead(i: ReadIn): ReadOut {
  const zh = i.z.hrv ?? 0, zr = i.z.rhr ?? 0, zp = i.z.resp ?? 0;
  // sinais fora do normal hoje, com número
  const sig: string[] = [];
  if (zh <= -0.7) sig.push(i.hrvPct != null ? `HRV ${Math.abs(Math.round(i.hrvPct))}% abaixo da base` : 'HRV abaixo da base');
  if (zr <= -0.7) sig.push(i.rhrDiff != null && i.rhrDiff >= 1 ? `FC de repouso ${Math.round(i.rhrDiff)} bpm acima` : 'FC de repouso acima do normal');
  if (zp <= -1) sig.push('respiração acima do normal');
  const off = sig.length > 0;

  // ---- causas, cada uma com força (score), frase com dado e quanto costuma durar ----
  const C: Cause[] = [];
  const typ = i.typical && i.typical > 0 ? i.typical : null;
  const y = i.loads[i.loads.length - 1];
  const yR = typ && y ? y.load / typ : null;
  // dia muito pesado nos últimos 7 dias (o mais pesado); ontem entra aqui também se for extremo
  const bigs = typ ? i.loads.map((x) => ({ ...x, r: x.load / typ, n: Math.round((Date.parse(i.date) - Date.parse(x.date)) / 864e5) })).filter((x) => x.r >= 2.5) : [];
  const big = bigs.sort((a, b) => b.load - a.load)[0] ?? null;
  if (big) {
    const rank = i.maxYear != null && big.load >= i.maxYear ? 'o dia mais pesado do ano' : i.max90 != null && big.load >= i.max90 ? 'o dia mais pesado dos últimos 3 meses' : `um dia ${x1(big.r)} o seu dia típico de treino`;
    const back = addD(big.date, big.r >= 5 ? 4 : 3);
    C.push({ k: 'pesado', score: 3.2 - 0.4 * Math.max(0, big.n - 1) + Math.min(1, (big.r - 2.5) / 5),
      why: big.n === 1 ? `ontem foi ${rank}` : `${big.n} dias depois ${rank.startsWith('o ') ? `do ${rank.slice(2)}` : `de ${rank}`} (${wd(big.date)})`,
      expect: big.n <= (big.r >= 5 ? 4 : 3) ? `Costuma voltar até ${until(back)}; se não voltar, olhe sono e sinais de doença.` : `Já passou do tempo que um dia assim costuma pedir.`, days: big.r >= 5 ? 4 : 3 });
  }
  if (y && yR != null && yR >= 1.4 && (!big || big.date !== y.date)) {
    C.push({ k: 'ontem', score: 2.0 + Math.min(1.2, (yR - 1.4) * 1.2), why: `ontem foi ${x1(yR)} o seu dia típico de treino`,
      expect: big ? 'As duas cargas se somam: conte com 2–3 dias.' : 'Costuma passar em 1–2 noites.', days: big ? 3 : 2 });
  }
  // semana acima do normal; se um dia extremo explica a semana sozinho (e o HRV de 7 noites não caiu), não repete
  const hrvDown = i.hrv7 === 'fadiga' || i.hrv7 === 'risco';
  if (((i.acwr != null && i.acwr >= 1.25) || (hrvDown && (i.acwr ?? 0) >= 1.1)) && (!big || hrvDown)) {
    const pct = i.acwr != null ? Math.round((i.acwr - 1) * 100) : null;
    C.push({ k: 'acumulada', score: 1.6 + (i.hrv7 === 'fadiga' || i.hrv7 === 'risco' ? 0.8 : 0) + Math.min(0.6, ((i.acwr ?? 1) - 1.25) * 2),
      why: `${i.hrv7 === 'fadiga' || i.hrv7 === 'risco' ? `HRV de 7 noites caindo há ${i.hrv7Days} ${i.hrv7Days === 1 ? 'dia' : 'dias'}, com ` : ''}a semana ${pct != null && pct > 0 ? `${pct}% acima` : 'acima'} do seu normal`,
      expect: 'Volta com uma semana mais leve.', days: 7 });
  }
  // 17/12 (Luca): sono curto sozinho já derruba HRV e sobe a FC de repouso. Vem antes do treino: só dá para culpar o
  // treino quando a noite foi normal (até 30 min abaixo da base) e não há nada no registro.
  const shortMin = i.sleepH != null && i.sleepBase != null ? Math.round((i.sleepBase - i.sleepH) * 60) : 0;
  if (shortMin >= 30) {
    const m = shortMin, sh = i.sleepH as number;
    C.push({ k: 'sono', score: 4 + Math.min(1, (m - 30) / 90), why: `você dormiu ${Math.floor(sh)}h${String(Math.round((sh % 1) * 60)).padStart(2, '0')}, ${m >= 60 ? `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}` : `${m} min`} abaixo da sua base`, expect: 'Uma noite normal costuma resolver.', days: 1 });
  } else if (i.debtH != null && i.debtH >= 5) {
    C.push({ k: 'divida', score: 1.2, why: `o sono está ${Math.round(i.debtH)} h atrasado nas últimas 2 semanas`, expect: 'Volta com algumas noites acima da base.', days: 4 });
  }
  const T = new Set(i.tagsYesterday);
  if (T.has('alcool')) C.push({ k: 'alcool', score: 4.4, why: 'você marcou álcool ontem', expect: 'Costuma ser só essa noite.', days: 1 });
  if (T.has('saida')) C.push({ k: 'saida', score: 3.8, why: 'você saiu à noite ontem', expect: 'Costuma ser só essa noite.', days: 1 });
  if (T.has('estresse') || (i.z.stress ?? 0) <= -1) C.push({ k: 'estresse', score: T.has('estresse') ? 1.8 : 1.2, why: T.has('estresse') ? 'você marcou estresse alto ontem' : 'o estresse de ontem ficou acima do seu normal',
    expect: 'Passa quando o dia acalma; treino forte por cima pesa mais.', days: 2 });
  if (T.has('viagem')) C.push({ k: 'viagem', score: 3.6, why: 'você marcou viagem', expect: 'Fuso, cama e horário costumam mexer por 1–2 noites.', days: 2 });
  if (T.has('calor')) C.push({ k: 'calor', score: 3.2, why: 'você marcou calor', expect: 'Noite quente costuma afetar só aquela noite.', days: 1 });
  if (T.has('jantar') || T.has('jantar_pesado')) C.push({ k: 'jantar', score: 3.0, why: `jantar ${T.has('jantar_pesado') ? 'pesado' : 'tarde'} ontem`, expect: 'Costuma ser só essa noite.', days: 1 });
  // 21/12 (Luca): o que ele marca em "Noite passada" é só registro; não vira causa na frase
  if (i.bedLateMin != null && i.bedLateMin >= 60 && !T.has('dormi_tarde')) C.push({ k: 'horario', score: 3.3, why: `você foi dormir ${i.bedAt ? `às ${i.bedAt}, ` : ''}${Math.floor(i.bedLateMin / 60)}h${String(i.bedLateMin % 60).padStart(2, '0')} mais tarde que o seu normal`, expect: 'Horário fora do normal costuma afetar só essa noite.', days: 1 });
  else if (i.wakeEarlyMin != null && i.wakeEarlyMin >= 60 && !T.has('despertador') && !T.has('acordei_cedo')) C.push({ k: 'horario', score: 3.1, why: `você acordou ${Math.floor(i.wakeEarlyMin / 60)}h${String(i.wakeEarlyMin % 60).padStart(2, '0')} mais cedo que o seu normal`, expect: 'Costuma ser só essa noite.', days: 1 });
  if (T.has('doente')) C.push({ k: 'doente', score: 3.5, why: 'você marcou "Doente"', expect: 'Treino leve ou nada até os sinais voltarem.', days: 7 });
  C.sort((a, b) => b.score - a.score);

  // ---- estado ----
  const loadCause = C.find((c) => c.k === 'pesado' || c.k === 'ontem' || c.k === 'acumulada');
  const LIFE = ['alcool', 'saida', 'sono', 'jantar', 'calor', 'viagem', 'noite_reg', 'horario'];
  const lifeCause = C.find((c) => LIFE.includes(c.k));
  // 28/12 (Luca): sono atrasado de 2 semanas não é "noite curta". Depois de dormir o normal ou mais, a leitura é outra:
  // sinais bem melhores que ontem = voltando; senão, sono atrasado.
  const sleptOk = i.sleepH != null && i.sleepBase != null && shortMin < 30;
  const debt = C.find((c) => c.k === 'divida') ?? null;
  const yd = i.prev?.[i.prev.length - 1] ?? null;
  const upH = yd?.hrvPct != null && i.hrvPct != null ? i.hrvPct - yd.hrvPct : 0, upR = yd?.rhrDiff != null && i.rhrDiff != null ? yd.rhrDiff - i.rhrDiff : 0;
  const better = sleptOk && ((upH >= 10 && upR >= 0) || (upR >= 2 && upH >= 0)) && ((yd?.hrvPct ?? 0) <= -10 || (yd?.rhrDiff ?? 0) >= 3);
  let state: ReadState;
  if (!off) {
    state = zh >= 0.7 && zr > -0.3 ? 'recuperado' : 'normal';
  } else if (C[0]?.k === 'doente' || (i.illness && (!loadCause || loadCause.score < 2.4))) {
    state = 'doenca';
  } else if (better && !lifeCause) {
    state = 'voltando';
  } else if (debt && sleptOk && !lifeCause && !loadCause) {
    state = 'divida';
  } else if (C.length && C[0].score >= 1.2) {
    const k = C[0].k;
    state = lifeCause ? 'noite' : k === 'pesado' || k === 'ontem' ? 'cansaco' : k === 'acumulada' ? 'acumulada' : k === 'estresse' ? 'estresse' : k === 'divida' ? 'divida' : 'noite';
  } else state = 'fora';

  // ---- frases ----
  const lines: string[] = [];
  let tone: ReadOut['tone'] = 'atencao';
  const top = C.filter((c) => c.score >= 1.2).slice(0, 2);
  if (state === 'recuperado' || state === 'normal') {
    tone = 'ok';
    if (big && big.n >= 2) lines.push(`De volta ao normal ${big.n} dias depois ${i.maxYear != null && big.load >= i.maxYear ? 'do dia mais pesado do ano' : `de um dia ${x1(big.r)} o seu típico`}: o corpo absorveu o esforço.`);
    else if (state === 'recuperado') lines.push(yR != null && yR >= 1.4 ? `HRV ${i.hrvPct != null ? `${Math.round(i.hrvPct)}% ` : ''}acima da base mesmo depois de um treino forte ontem: o corpo está absorvendo bem a carga.` : `HRV ${i.hrvPct != null ? `${Math.round(i.hrvPct)}% ` : ''}acima da base: sistema nervoso descansado.`);
    else if (i.hrv7 === 'fadiga' || i.hrv7 === 'risco') lines.push(`A noite foi normal, mas o HRV de 7 noites está abaixo da faixa há ${i.hrv7Days} ${i.hrv7Days === 1 ? 'dia' : 'dias'}: vale não emendar dias fortes.`);
    return { state, title: TITLE[state], tone, lines, causes: top.map((c) => c.k) };
  }
  const sigTxt = cap(join(sig));
  if (state === 'doenca') {
    tone = 'alerta';
    const n = i.offStreak;
    // 11/12: evolução da doença — melhorando, estável ou recaída (com a causa provável), contra o pior dos 2 dias anteriores
    const tr = (() => {
      const P = (i.prev ?? []).filter((p) => p.hrvPct != null || p.rhrDiff != null);
      if (!P.length || i.hrvPct == null || i.rhrDiff == null) return null;
      const ref = P[0], yd = P[P.length - 1];
      const pc = (x: number) => `${Math.abs(Math.round(x))}% ${x < 0 ? 'abaixo' : 'acima'}`, bp = (x: number) => `${x > 0 ? '+' : x < 0 ? '−' : ''}${Math.abs(Math.round(x))}`;
      const dH = ref.hrvPct != null ? i.hrvPct - ref.hrvPct : 0, dR = ref.rhrDiff != null ? i.rhrDiff - ref.rhrDiff : 0;
      const yH = yd.hrvPct != null ? i.hrvPct - yd.hrvPct : 0, yR = yd.rhrDiff != null ? i.rhrDiff - yd.rhrDiff : 0;
      if (yH <= -6 || yR >= 2) {
        const why = C.filter((c) => ['sono', 'alcool', 'saida', 'ontem', 'pesado', 'estresse', 'viagem', 'jantar', 'calor'].includes(c.k)).slice(0, 2).map((c) => c.why);
        const parts = [yH <= -6 && yd.hrvPct != null ? `HRV de ${pc(yd.hrvPct)} para ${pc(i.hrvPct)}` : null, yR >= 2 && yd.rhrDiff != null ? `FC de repouso de ${bp(yd.rhrDiff)} para ${bp(i.rhrDiff)} bpm` : null].filter(Boolean);
        return `Piorou desde ontem (${parts.join(', ')}): ${why.length ? `${join(why)}.` : 'sem sono curto, treino ou registro que explique — pode ser a doença voltando.'}`;
      }
      const better = (dH >= 3 && dR <= 0) || (dR <= -2 && dH >= -2) || (dH >= 6);
      if (better) {
        const parts = [ref.hrvPct != null && dH >= 3 ? `HRV de ${pc(ref.hrvPct)} para ${pc(i.hrvPct)}` : null, ref.rhrDiff != null && dR <= -1 ? `FC de repouso de ${bp(ref.rhrDiff)} para ${bp(i.rhrDiff)} bpm` : null].filter(Boolean);
        const left = [Math.abs(i.hrvPct) >= 7 ? 'o HRV' : null, i.rhrDiff >= 2 ? 'a FC de repouso' : null].filter(Boolean);
        return `Melhorando em 2 dias: ${parts.join(' e ')}.${left.length ? (left.length > 1 ? ` Faltam ${join(left as string[])} voltarem ao normal.` : ` Falta ${left[0]} voltar ao normal.`) : ' Os dois estão quase no normal.'}`;
      }
      return 'Sem mudança nos últimos 2 dias.';
    })();
    lines.push(`${sigTxt}${n >= 2 ? ` há ${nd(n)}` : ''}, ${C[0]?.k === 'doente' ? 'e você marcou "Doente".' : loadCause ? `e o treino recente não explica tanto (${loadCause.why}).` : lifeCause ? `e isto pode explicar só uma parte: ${lifeCause.why}.` : 'sem treino pesado, álcool ou noite curta que expliquem.'}`);
    if (tr) lines.unshift(tr);
    lines.push(n >= 6 ? `Já são ${Math.min(n, 8)}${n > 8 ? ' ou mais' : ''} dias fora do normal: se não voltar com descanso, ou se tiver febre, falta de ar ou dor no peito, vale ver um médico. Intensidade só depois de HRV e FC de repouso voltarem ao normal por 2 dias.`
      : n >= 3 ? 'Três dias ou mais nesse padrão: trate como doença e tire o treino forte até HRV e FC de repouso voltarem ao normal por 2 dias.' : 'Se amanhã continuar, o padrão fica mais claro; se voltar, era uma noite ruim.');
    return { state, title: TITLE[state], tone, lines, causes: top.map((c) => c.k) };
  }
  if (state === 'fora') {
    lines.push(`${sigTxt}, sem nada no treino, no sono ou no registro que explique.`);
    lines.push(i.offStreak >= 3 ? `Já são ${nd(i.offStreak)}: vale olhar estresse e sinais de doença.` : 'Uma noite assim acontece; se repetir amanhã, vale atenção.');
    if (i.offStreak >= 3) tone = 'alerta';
    return { state, title: TITLE[state], tone, lines, causes: [] };
  }
  const h0 = (x: number) => { const m = Math.round(x * 60); return `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}`; };
  if (state === 'voltando' && yd) {
    const pc = (x: number) => `${Math.abs(Math.round(x))}% ${x < 0 ? 'abaixo' : 'acima'}`, bp = (x: number) => `${Math.round(x) > 0 ? '+' : Math.round(x) < 0 ? '−' : ''}${Math.abs(Math.round(x))}`;
    const same = yd.hrvPct != null && i.hrvPct != null && (yd.hrvPct < 0) === (i.hrvPct < 0);
    const parts = [upH >= 4 && yd.hrvPct != null && i.hrvPct != null ? `HRV de ${same ? `${Math.abs(Math.round(yd.hrvPct))}%` : pc(yd.hrvPct)} para ${pc(i.hrvPct)} da base` : null,
      upR >= 1 && yd.rhrDiff != null && i.rhrDiff != null ? `FC de repouso de ${bp(yd.rhrDiff)} para ${bp(i.rhrDiff)} bpm` : null].filter(Boolean) as string[];
    lines.push(`Você dormiu ${h0(i.sleepH as number)} e o corpo reagiu: ${join(parts)}.`);
    const left = [zh <= -0.7 ? 'o HRV' : null, zr <= -0.7 ? 'a FC de repouso' : null, zp <= -1 ? 'a respiração' : null].filter(Boolean) as string[];
    lines.push(`Ainda ${left.length > 1 ? 'faltam' : 'falta'} ${join(left)} ${left.length > 1 ? 'voltarem' : 'voltar'}.${debt ? ` ${cap(debt.why)}: mais algumas noites acima da base ajudam.` : ''}`);
    return { state, title: TITLE[state], tone, lines, causes: debt ? ['divida'] : [] };
  }
  if (state === 'divida' && debt) {
    lines.push(`${sigTxt}. Você dormiu ${h0(i.sleepH as number)} esta noite, mas ${debt.why}.`);
    if (i.offStreak >= 4) { tone = 'alerta'; lines.push(`Já são ${nd(i.offStreak)} fora do normal: vale olhar também estresse e sinais de doença.`); }
    else lines.push(debt.expect);
    return { state, title: TITLE[state], tone, lines, causes: ['divida'] };
  }
  // cansaço, carga acumulada, noite ruim, estresse: sinais + as 1–2 causas mais fortes
  const main0 = () => top[0];
  const low = (t: string) => (/^[A-Z]{2}/.test(t) ? t : t.charAt(0).toLowerCase() + t.slice(1)); // não vira "hRV"
  if (state === 'noite' && lifeCause) {
    const lifes = C.filter((c) => LIFE.includes(c.k)).slice(0, 2);
    lines.push(`${sigTxt}: ${join(lifes.map((c, k) => (k === 0 ? c.why : low(c.why))))}. Isso costuma mexer no HRV e na FC de repouso.`);
    if (loadCause) lines.push(`O treino também pode somar (${loadCause.why}), mas com ${lifeCause.k === 'sono' ? 'a noite curta' : lifeCause.k === 'horario' || lifeCause.k === 'noite_reg' ? 'a noite atrapalhada' : 'isso no meio'} não dá para separar.`);
    if (i.offStreak > 2) { tone = 'alerta'; lines.push(`Já são ${nd(i.offStreak)} fora do normal: se continuar depois de uma noite normal, aí aponta para o treino ou para doença.`); }
    else lines.push(`${lifeCause.expect} Se os sinais continuarem depois de uma noite normal, aí sim aponta para o treino.`);
    return { state, title: lifeCause.k === 'sono' ? 'Noite curta.' : lifeCause.k === 'noite_reg' || lifeCause.k === 'horario' ? 'Noite fora do normal.' : ({ alcool: 'Efeito do álcool.', saida: 'Efeito da saída.', viagem: 'Efeito da viagem.', calor: 'Efeito do calor.', jantar: 'Efeito do jantar.' } as Record<string, string>)[lifeCause.k] ?? TITLE.noite, tone, lines, causes: lifes.map((c) => c.k) };
  }
  if (state === 'cansaco') {
    // 17/12 (Luca): a ligação entre UM dia de treino e o HRV/FC de repouso dos dias seguintes é fraca nos estudos; não afirma
    lines.push(`${sigTxt}, com a noite normal e nada no registro.`);
    lines.push(`O treino pode ter relação (${main0().why}), mas um dia de treino sozinho raramente explica isso; estresse, algo que atrapalhou a noite sem você notar ou começo de doença também mexem. Se algo atrapalhou, marque em "Noite passada".`);
    if (i.offStreak > 3) { tone = 'alerta'; lines.push(`Já são ${nd(i.offStreak)} fora do normal: vale olhar estresse e sinais de doença.`); }
    else lines.push('Se amanhã, depois de uma noite normal, continuar, vale aliviar a intensidade.');
    return { state, title: tone === 'alerta' ? 'Fora do normal há dias.' : 'Sinais abaixo do normal.', tone, lines, causes: top.map((c) => c.k) };
  }
  const whys = top.map((c, k) => (k === 0 ? c.why : low(c.why)));
  lines.push(`${sigTxt}: ${join(whys)}.`);
  if (state === 'acumulada') lines.push('A noite foi normal e não há nada no registro; a queda do HRV de 7 noites junto com a semana acima do normal é o sinal mais confiável de carga acumulada.');
  // o que esperar: a causa principal manda; se já passou do tempo dela, avisa
  const main = top[0];
  const since = main.k === 'pesado' && big ? big.n : main.k === 'ontem' ? 1 : null;
  if (since != null && i.offStreak > since + 1) { tone = 'alerta'; lines.push(`Já estava fora do normal antes (há ${nd(i.offStreak)}): o treino pesou, mas não começou isso. Olhe sono, estresse e sinais de doença.`); }
  else if (i.offStreak > main.days + 1) { tone = 'alerta'; lines.push(`Já são ${nd(i.offStreak)} fora do normal, mais do que ${main.k === 'pesado' || main.k === 'ontem' ? 'o treino' : 'isso'} costuma pedir: olhe sono, estresse e sinais de doença.`); }
  else if (top.some((c) => c.k === 'pesado') && top.some((c) => c.k === 'ontem')) lines.push('As duas cargas se somam: conte com 2–3 dias até voltar.');
  else lines.push(main.expect);
  // título: quando o tempo já passou do esperado, o nome do estado vira o que de fato importa
  const title = tone !== 'alerta' ? TITLE[state] : since != null && i.offStreak > since + 1 ? 'Fora do normal há dias.' : TITLE[state];
  return { state, title, tone, lines, causes: top.map((c) => c.k) };
}
