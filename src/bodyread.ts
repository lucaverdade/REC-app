// Leitura do corpo (01/12): frases que explicam o que os números da manhã provavelmente querem dizer,
// cruzando os sinais (z contra a base) com o que aconteceu antes: esforço muito grande nos últimos dias, treino forte
// ontem, sono curto e o que foi marcado no Registro (álcool, estresse, viagem, calor, doente).
// Regras fixas, sem IA. Diz o provável motivo e quando vale desconfiar ("se passar de X dias…").

export interface ReadIn {
  date: string;
  z: { hrv: number | null; rhr: number | null; resp: number | null; sleep: number | null; stress: number | null };
  rec: number | null;
  illness: boolean;                  // padrão de doença (2+ sinais ruins, com respiração ou FC)
  offStreak: number;                 // dias seguidos (até hoje) com HRV ou FC de repouso z ≤ −1
  big: { date: string; daysAgo: number; what: string } | null;   // esforço muito grande nos últimos 7 dias (prova, longão extremo)
  hardYesterday: boolean;            // treino forte ontem (Strain ≥ 14)
  tagsYesterday: string[];
  sleepH: number | null; sleepBase: number | null;
}
export interface ReadOut { title: string | null; lines: string[]; tone: 'ok' | 'atencao' | 'alerta' }

const wd = (iso: string) => new Date(iso + 'T12:00:00Z').toLocaleDateString('pt-BR', { weekday: 'long', timeZone: 'UTC' }).replace('-feira', '');
const addD = (iso: string, n: number) => { const t = new Date(iso + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
const dm = (iso: string) => `${iso.slice(8)}/${iso.slice(5, 7)}`;
const bad = (v: number | null, lim = -1) => v != null && v <= lim;
const good = (v: number | null, lim = 0.7) => v != null && v >= lim;

const TAG_WHY: Record<string, string> = {
  alcool: 'Você marcou álcool ontem: ele costuma baixar o HRV e subir a FC na noite seguinte.',
  estresse: 'Você marcou estresse alto ontem: pesa no HRV da noite mesmo sem treino.',
  viagem: 'Você marcou viagem: fuso, cama diferente e horário mexem nos sinais por 1–2 noites.',
  calor: 'Você marcou calor: noite quente sobe a FC e derruba o HRV.',
  jantar_pesado: 'Jantar pesado ontem: a digestão à noite sobe a FC de repouso.',
  jantar: 'Jantar tarde ontem: a digestão à noite sobe a FC de repouso.',
  saida: 'Você saiu à noite ontem: sono mais curto ou mais tarde costuma aparecer no HRV.',
  doente: 'Você marcou "Doente": os sinais fora do normal combinam com isso.',
  remedio: 'Você marcou remédio: alguns mexem na FC e no HRV.',
};

export function bodyRead(i: ReadIn): ReadOut {
  const L: string[] = [];
  const zhrv = i.z.hrv, zrhr = i.z.rhr, zresp = i.z.resp;
  const offSignals = [bad(zhrv) && 'HRV', bad(zrhr) && 'FC de repouso', bad(zresp) && 'respiração'].filter(Boolean) as string[];
  const list = offSignals.length > 1 ? `${offSignals.slice(0, -1).join(', ')} e ${offSignals[offSignals.length - 1]}` : offSignals[0];
  const shortSleep = i.sleepH != null && i.sleepBase != null && i.sleepH < i.sleepBase - 1;
  const tagLines = i.tagsYesterday.filter((t) => TAG_WHY[t]).map((t) => TAG_WHY[t]);

  // 1) depois de um esforço muito grande (prova): o "padrão de doença" provavelmente é o esforço
  if (i.big && offSignals.length) {
    const d = i.big.daysAgo, when = d === 1 ? 'ontem' : `${wd(i.big.date)} (${dm(i.big.date)})`;
    if (d <= 3) {
      return { tone: 'atencao', title: `Corpo ainda pagando o esforço ${de(i.big.what)}.`, lines: [
        `${cap(list)} fora do normal ${d === 1 ? `um dia depois ${de(i.big.what)}` : `${d} dias depois ${de(i.big.what)} de ${when}`}: é a resposta esperada a um esforço desse tamanho, não necessariamente doença.`,
        `Costuma voltar ao normal em 2 a 4 dias. Se ainda estiver assim em ${dm(addD(i.big.date, 5))}, a recuperação está lenta ou tem outra coisa junto (doença, sono, estresse).`,
        ...tagLines,
      ] };
    }
    return { tone: 'alerta', title: 'Recuperação mais lenta que o normal.', lines: [
      `Já são ${d} dias desde ${i.big.what} e ${list} ${offSignals.length > 1 ? 'continuam' : 'continua'} fora do normal. Depois de 4–5 dias, só o esforço já não explica bem.`,
      i.illness ? 'Com respiração ou FC de repouso juntas fora do normal, vale considerar início de doença.' : 'Vale olhar sono, estresse e alimentação desses dias; e manter o treino leve até os sinais voltarem.',
      ...tagLines,
    ] };
  }
  // 2) padrão de doença sem esforço grande que explique
  if (i.illness) {
    const why = tagLines.length ? tagLines : [shortSleep ? 'A noite foi curta, o que piora os sinais, mas sozinha não costuma tirar respiração e FC do normal.' : 'Sem treino muito pesado, álcool ou noite curta no registro que expliquem.'];
    return { tone: 'alerta', title: 'Corpo brigando com algo.', lines: [
      `${cap(list)} fora do normal${i.offStreak >= 2 ? ` há ${i.offStreak} dias seguidos` : ''}: é o padrão que costuma aparecer no começo de uma doença.`,
      ...why,
      i.offStreak >= 3 ? 'Já são 3 dias ou mais: se tiver sintoma, trate como doença e tire o treino forte.' : 'Se amanhã continuar, o padrão fica mais forte; se voltar, era só uma noite ruim.',
    ] };
  }
  // 3) sinais ruins isolados: o motivo mais provável
  if (bad(zhrv) || bad(zrhr)) {
    const what = bad(zhrv) && bad(zrhr) ? 'HRV abaixo e FC de repouso acima do normal' : bad(zhrv) ? 'HRV abaixo do normal' : 'FC de repouso acima do normal';
    const causes = [...tagLines];
    if (shortSleep) causes.push('A noite foi bem mais curta que a sua base, o que sozinho já derruba os sinais.');
    if (i.big) causes.push(`Ainda pode ser efeito ${de(i.big.what)} de ${dm(i.big.date)}.`);
    if (i.offStreak >= 3) {
      // vários dias seguidos: um treino só não explica; o padrão é de carga acumulada, sono ou algo fora do treino
      const n = i.offStreak >= 8 ? '8 dias ou mais' : `${i.offStreak} dias`;
      return { tone: 'alerta', title: null, lines: [`${what} há ${n} seguidos.`, `Um treino só não explica tanto tempo: costuma ser carga acumulada sem descanso suficiente, sono curto em sequência ou algo fora do treino (estresse, começo de doença).`, ...causes] };
    }
    if (i.hardYesterday) causes.unshift('O treino forte de ontem é o motivo mais provável: costuma passar em 1–2 noites.');
    if (!causes.length) causes.push('Nada no registro explica (treino, álcool, sono, estresse). Uma noite assim acontece; se repetir amanhã, vale atenção.');
    return { tone: 'atencao', title: null, lines: [`${what}.`, ...causes] };
  }
  // 4) voltou ao normal depois de um esforço grande
  if (i.big && i.big.daysAgo >= 2) {
    L.push(`Sinais de volta ao normal ${i.big.daysAgo} dias depois ${de(i.big.what)}: o corpo absorveu o esforço.`);
    return { tone: 'ok', title: null, lines: L };
  }
  // 5) dia bom: diz por quê, em uma linha
  if (good(zhrv) && !bad(zrhr)) L.push(i.hardYesterday ? 'HRV acima da base mesmo depois de treino forte: o corpo está absorvendo bem a carga.' : 'HRV acima da base: sistema nervoso descansado.');
  else if (good(i.z.sleep) && (zhrv ?? 0) > -0.5) L.push('Noite longa segurando os sinais no normal.');
  return { tone: 'ok', title: null, lines: L };
}
const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const de = (w: string) => (w.startsWith('a ') ? `da ${w.slice(2)}` : w.startsWith('o ') ? `do ${w.slice(2)}` : `de ${w}`);
