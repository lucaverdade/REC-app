// Carbo do treino (01/12, ideia original da aba Nutrição; inspirado no Polar FuelWise).
// Faixas das diretrizes de nutrição esportiva para endurance (ex.: Jeukendrup; ACSM/ISSN): até ~75 min não precisa;
// 75–120 min leve 30–60 g/h; mais longo ou intenso 60–90 g/h. Valor fixo por faixa para virar conta de gel/garrafa.
export interface FuelUnits { gel: number; garrafa: number }
export const FUEL_DEFAULT: FuelUnits = { gel: 25, garrafa: 30 };
export function fuelPlan(min: number | null | undefined, zona: string | null | undefined, chave: boolean, units: FuelUnits = FUEL_DEFAULT) {
  if (!min || min < 75) return null;
  const z = Number(String(zona ?? '').match(/Z(\d)/gi)?.map((x) => x.slice(1)).sort().at(-1) ?? 2);
  const gph = min > 180 ? 75 : min > 120 || z >= 3 || chave ? 60 : 45;
  const h = min / 60, total = Math.round(gph * h);
  const garrafas = units.garrafa > 0 ? Math.max(0, Math.round(h)) : 0;
  const geis = units.gel > 0 ? Math.max(0, Math.ceil((total - garrafas * units.garrafa) / units.gel)) : 0;
  return { gph, total, garrafas, geis };
}
