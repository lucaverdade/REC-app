// Agrupamento dos tipos Garmin nas modalidades do app.
// Hyrox: o Luca registra como "Cardio" no relógio, que chega como indoor_cardio.
export type Sport = 'bike' | 'corrida' | 'natacao' | 'hyrox' | 'academia' | 'outro';

const MAP: Record<string, Sport> = {
  cycling: 'bike', indoor_cycling: 'bike', road_biking: 'bike', virtual_ride: 'bike',
  running: 'corrida', treadmill_running: 'corrida', track_running: 'corrida', trail_running: 'corrida',
  lap_swimming: 'natacao', open_water_swimming: 'natacao',
  indoor_cardio: 'hyrox',
  // 21/12: boxe do Garmin entra no mesmo grupo (o treinador planeja o boxe como "hyrox")
  boxing: 'hyrox', kickboxing: 'hyrox', mixed_martial_arts: 'hyrox', hiit: 'hyrox',
  strength_training: 'academia',
};

export const sportOf = (type: string): Sport => MAP[type] ?? 'outro';

export const SPORT_LABEL: Record<Sport, string> = {
  bike: 'Bike', corrida: 'Corrida', natacao: 'Natação', hyrox: 'Hyrox', academia: 'Academia', outro: 'Outro',
};

/** 21/12: o treino planejado casa com a atividade da mesma modalidade; sem nenhuma, um planejado de Hyrox/outro aceita uma atividade "outro". */
export const sportFits = (plan: Sport, act: Sport, exact: boolean) => (exact ? plan === act : (plan === 'hyrox' || plan === 'outro') && act === 'outro');
