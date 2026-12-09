// Alerta de possível início de doença (A6). Usa os z do REC (negativo = pior que o seu normal):
// respiração, FC de repouso, HRV e estresse. Um dia é "suspeito" com 2+ sinais em z ≤ −1,
// sendo pelo menos um deles respiração ou FC de repouso.
// Alerta: 2 dias seguidos suspeitos; ou hoje suspeito + você marcou "Doente" no diário (ontem ou hoje).
type Z = { resp: number | null; rhr: number | null; hrv: number | null; stress: number | null };
const LABEL: Record<keyof Z, string> = { resp: 'respiração', rhr: 'FC de repouso', hrv: 'HRV', stress: 'estresse' };

const signals = (z: Z) => (Object.keys(LABEL) as (keyof Z)[]).filter((k) => z[k] != null && (z[k] as number) <= -1);
const suspect = (z: Z) => { const s = signals(z); return s.length >= 2 && (s.includes('resp') || s.includes('rhr')); };

export function illnessAlert(today: Z | null, yesterday: Z | null, sickTagged: boolean) {
  if (!today || !suspect(today)) return null;
  const both = yesterday != null && suspect(yesterday);
  if (!both && !sickTagged) return null;
  const s = signals(today).map((k) => LABEL[k]);
  const list = s.length > 1 ? `${s.slice(0, -1).join(', ')} e ${s[s.length - 1]}` : s[0];
  return {
    kind: 'doenca',
    text: both
      ? `${list[0].toUpperCase() + list.slice(1)} fora do seu normal há 2 dias seguidos: padrão comum no início de doença.`
      : `${list[0].toUpperCase() + list.slice(1)} fora do seu normal hoje, e você marcou "Doente".`,
  };
}

// Aviso cedo (09/12, guia de HRV do Luca + calibração nos dados dele): numa noite só, 2 de 3 entre HRV, FC de repouso
// e respiração em z ≤ −1,5, sem treino muito pesado ontem nem álcool marcado. Nos dados de out/25–nov/26: ~0,8 aviso por mês;
// na influenza de julho/26 avisou em 08/07, um dia antes do alerta de 2 dias. Não pinta a Prontidão: só pede para observar.
export function earlyAlert(today: Z | null, ctx: { hardYesterday?: boolean; alcohol?: boolean; sleepLonger?: number | null }) {
  if (!today || ctx.hardYesterday || ctx.alcohol) return null;
  const keys = (['hrv', 'rhr', 'resp'] as const).filter((k) => today[k] != null && (today[k] as number) <= -1.5);
  if (keys.length < 2) return null;
  const s = keys.map((k) => LABEL[k]), list = s.length > 2 ? `${s.slice(0, -1).join(', ')} e ${s[s.length - 1]}` : s.join(' e ');
  const extra = ctx.sleepLonger != null && ctx.sleepLonger >= 1 ? ` E você dormiu ${Math.round(ctx.sleepLonger * 10) / 10 === Math.round(ctx.sleepLonger) ? Math.round(ctx.sleepLonger) : (Math.round(ctx.sleepLonger * 10) / 10).toString().replace('.', ',')} h a mais que o normal, outro sinal comum.` : '';
  return { kind: 'fora', text: `${list[0].toUpperCase() + list.slice(1)} bem fora do seu normal, sem treino pesado ou álcool que expliquem. Pode ser o começo de alguma coisa ou só uma noite ruim: hoje sem intensidade; amanhã fica mais claro.${extra}` };
}

// HRV alto demais (09/12, Bellenger 2016): HRV muito acima e FC de repouso abaixo do normal com cansaço relatado
// pode ser saturação do freio vagal em sobrecarga, não recuperação ótima.
export function vagalTrap(today: Z | null, feelLow: boolean) {
  if (!today || !feelLow) return null;
  if ((today.hrv ?? 0) < 1.5 || (today.rhr ?? 0) < 1) return null;
  return { kind: 'vagal', text: 'HRV bem acima e FC de repouso abaixo do normal, mas você marcou que está cansado: em sobrecarga isso pode ser excesso de freio, não recuperação. Não trate como dia para carga.' };
}
