// Strain 0–21 (01/12): mesma conta de web/ui.js (s21), para textos do servidor (frase do dia, relatório, widget).
export const S21_K = 64.6;
export const s21 = (re: number) => Math.min(21, 21 * (1 - Math.exp(-Math.max(0, re) / S21_K)));
export const fs21 = (re: number | null | undefined) => (re == null ? '–' : (Math.round(s21(re) * 10) / 10).toFixed(1).replace('.', ','));
