// Strain 0–21 (01/12): mesma conta de web/ui.js (s21), para textos do servidor (frase do dia, relatório, widget).
import { toRaw } from './scale.ts';
export const S21_K = 64.6;
export const s21 = (re: number) => Math.min(21, 21 * (1 - Math.exp(-Math.max(0, re) / S21_K)));
export const fs21 = (re: number | null | undefined) => (re == null ? '–' : (Math.round(s21(re) * 10) / 10).toFixed(1).replace('.', ','));

// Strain do dia (01/12, pedido do Luca): além dos treinos, entra o movimento do dia fora deles (calorias ativas da
// Garmin que não são de treino) e o estado de quem treinou: com a Prontidão baixa o mesmo treino pesa mais.
// Só para mostrar o Strain do dia; a carga (Fitness/Fadiga, semana) continua só com os treinos.
export const MOVE_K = 0.025; // carga por kcal ativa fora de treino (500 kcal de rotina ≈ carga 12,5 ≈ Strain 3,7)
export const fatigueF = (ready: number | null | undefined) => (ready == null ? 1 : Math.min(1.5, Math.max(0.8, 1 + 0.5 * (50 - toRaw(ready)) / 50))); // toRaw: a escala nova da Prontidão (25/12) não mexe no Strain
export const dayLoad = (train: number, moveKcal: number | null | undefined, ready: number | null | undefined) =>
  (Math.max(0, train) + MOVE_K * Math.max(0, moveKcal ?? 0)) * fatigueF(ready);
