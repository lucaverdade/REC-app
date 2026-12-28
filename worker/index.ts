// REC — Worker: API + rotina da manhã. Os arquivos do app (web/) são servidos como assets estáticos.
import { recWithNap, computeRec, WEIGHTS, phi, type Contributor, type DailyInput } from '../src/rec.ts';
import { alerts, comment, contributors, type RecRow } from '../src/today.ts';
import { matchDay } from '../src/match.ts';
import { hrFromText, weightedRate, type RateRow } from '../src/planload.ts';
import { SPORT_LABEL, sportOf, type Sport } from '../src/sports.ts';
import { acwr, formZone, pmc, strainHR, ZONE_FALLBACK } from '../src/load.ts';
import { DISTANCES, predictAll, vdotFromRun, vdotOn, type DistKey } from '../src/predict.ts';
import { bedtimeTarget, debtLevel, irregularNights, regularity, regularityScore, responseNeed, sleepDebt, sleepNeedTonight, type SleepNight } from '../src/sleep.ts';
import { HABITS, HABIT_KEYS, NIGHT_KEYS, impact } from '../src/habits.ts';
import { type ReadyFlags } from '../src/readiness.ts';
import { hrvTrendNow } from '../src/hrvtrend.ts';
import { illnessAlert, earlyAlert, vagalTrap } from '../src/illness.ts';
import { bodyRead } from '../src/bodyread.ts';
import { calibration, spearman } from '../src/calibration.ts';
import { cumulativeStress, loadFocus, trainingStatus, workoutInsights } from '../src/insights.ts';
import { ARACAJU, climatology, parseForecast, type HourRow } from '../src/weather.ts';
import { longTrend } from '../src/longtrend.ts';
import { dailySummary, recTrend } from '../src/daily.ts';
import { dayHeadline } from '../src/headline.ts';
import { strainTargetV2 } from '../src/target.ts';
import { toShow } from '../src/scale.ts';
import { fs21, s21, dayLoad, fatigueF, MOVE_K } from '../src/strain21.ts';
import { analyzeExperiment, type ExpDay } from '../src/experiment.ts';
import { heatPct, heatAdjPace, dewPoint } from '../src/heat.ts';
import { fuelPlan, FUEL_DEFAULT, type FuelUnits } from '../src/fuel.ts';
import { checkDoc, convert, sessionToIcu, type IcuSession, type Lthr } from '../src/icu.ts';
import { checkPlan, splitNotes } from '../src/plancheck.ts';
import { readiness, scoreFromParts, setReadyWeights, READY_DEFAULT, READY_WEIGHTS, type ReadyWeights } from '../src/readiness.ts';
import { recoveryVerdict } from '../src/verdict.ts';
import { fetchActivities, fetchActivityFile, fetchFitnessAge, fetchDayCalories, fetchCaloriesRange, fetchProfileVo2, fetchWeighIns, probeGarmin, fetchIntraday, fetchDays, fetchHrZones, GarminError, hasKey, parseHrZones, type GarminActivity, type GarminDay } from './garmin.ts';
import SCHEMA from './schema.sql';

export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  APP_TOKEN?: string;         // secret opcional: se existir, o app pede código
  GARMIN_API_KEY?: string;    // secret: chave pessoal da Garmin
  GARMIN_BASE_URL?: string;   // só para testes locais com servidor simulado
  GITHUB_TOKEN?: string;      // secret opcional: token do GitHub (só "Contents: read and write" no repositório) para publicar o relatório do treinador
  GITHUB_REPO?: string;       // padrão lucaverdade/REC-app
  GITHUB_BRANCH?: string;     // padrão main
  GITHUB_API?: string;        // só para testes locais
  STRAVA_CLIENT_ID?: string;     // secret (30/11): app criado em strava.com/settings/api
  STRAVA_CLIENT_SECRET?: string; // secret
  STRAVA_API?: string;           // só para testes locais (padrão https://www.strava.com)
  INTERVALS_API_KEY?: string;    // secret (02/12): Intervals.icu → Settings → Developer Settings
  INTERVALS_ATHLETE_ID?: string; // secret: ex. i123456
  INTERVALS_API?: string;        // só para testes locais (padrão https://intervals.icu)
}

const RACE = { name: 'Ironman 70.3 Aracaju', date: '2026-11-29' };
const K: Contributor[] = ['hrv', 'rhr', 'sleep', 'resp', 'stress'];

// --- datas no fuso de Brasília (UTC−3, sem horário de verão) ---
const brtToday = () => new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10);
const addDays = (iso: string, n: number) => {
  const d = new Date(iso + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86400_000);

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });

// --- REC: recalcula os últimos `keep` dias usando 200 dias de histórico ---
async function recompute(env: Env, upTo: string, keep = 10) {
  const from = addDays(upTo, -200);
  const { results } = await env.DB.prepare(
    'SELECT date, hrv, rhr, sleep_h, resp, stress FROM daily_metrics WHERE date BETWEEN ?1 AND ?2 ORDER BY date',
  ).bind(from, upTo).all<DailyInput>();
  const all = computeRec(results);
  // 11/12: em dia doente (marcado ou padrão de doença nos sinais), dormir acima da base não vira crédito no REC —
  // sono longo é sinal comum de doença (guia de HRV do Luca). Dormir menos continua contando contra.
  const { results: dt } = await env.DB.prepare("SELECT date FROM habit_tags WHERE tag = 'doente' AND date BETWEEN ?1 AND ?2").bind(addDays(upTo, -keep - 1), upTo).all<{ date: string }>();
  const sickTag = new Set(dt.map((x) => x.date)), byDate = new Map(all.map((r) => [r.date, r]));
  for (const r of all) {
    if (r.date <= addDays(upTo, -keep) || r.rec == null || r.z.sleep == null || r.z.sleep <= 0) continue;
    const prev = byDate.get(addDays(r.date, -1));
    const zz = (x: typeof r | undefined) => (x ? { hrv: x.z.hrv, rhr: x.z.rhr, resp: x.z.resp, stress: x.z.stress } : null);
    if (!sickTag.has(r.date) && !illnessAlert(zz(r), zz(prev), sickTag.has(addDays(r.date, -1)))) continue;
    let num = 0, wsum = 0;
    for (const k of Object.keys(WEIGHTS) as Contributor[]) { const v = k === 'sleep' ? 0 : r.z[k]; if (v == null) continue; num += WEIGHTS[k] * v; wsum += WEIGHTS[k]; }
    r.z.sleep = 0; r.rec = phi(num / wsum) * 100;
  }
  const recs = all.filter((r) => r.date > addDays(upTo, -keep));
  const cols = ['date', 'rec', 'raw', ...K.map((k) => 'z_' + k), ...K.map((k) => 'v_' + k), ...K.map((k) => 'b_' + k), 'computed_at'];
  const stmt = env.DB.prepare(
    `INSERT OR REPLACE INTO rec_daily (${cols.join(', ')}) VALUES (${cols.map((_, i) => '?' + (i + 1)).join(', ')})`,
  );
  const now = new Date().toISOString();
  if (!recs.length) return 0; // banco vazio: nada a gravar (D1 recusa lote vazio)
  await env.DB.batch(recs.map((r) => stmt.bind(r.date, r.rec == null ? null : toShow(r.rec), r.rec, ...K.map((k) => r.z[k]), ...K.map((k) => r.value[k]), ...K.map((k) => r.base[k]), now)));
  return recs.length;
}

const i_raceDay = (d: string) => daysBetween(d, RACE.date) === 0 || daysBetween(d, RACE.date) === 1;

/** A noite de hoje já chegou? (HRV e sono da manhã atual) */
async function hasTonight(env: Env, date: string) {
  const r = await env.DB.prepare('SELECT hrv, sleep_h FROM daily_metrics WHERE date = ?1').bind(date).first<{ hrv: number | null; sleep_h: number | null }>();
  return !!r && r.hrv !== null && r.sleep_h !== null;
}

// --- banco: cria as tabelas sozinho no primeiro acesso (sem CLI) ---
let schemaReady = false;
let wAt = 0;
async function ensureSchema(env: Env) {
  if (schemaReady) {
    // pesos da Prontidão (recalibração 30/11): relidos a cada minuto no máximo
    if (Date.now() - wAt > 60e3) { wAt = Date.now(); setReadyWeights(await getSetting<ReadyWeights>(env, 'ready_weights')); }
    return;
  }
  const stmts = SCHEMA.split('\n').filter((l) => !l.trim().startsWith('--')).join('\n')
    .split(';').map((x) => x.trim()).filter(Boolean);
  await env.DB.batch(stmts.map((q) => env.DB.prepare(q)));
  // migrações de colunas (ignora "duplicate column" quando já existem)
  for (const q of ['ALTER TABLE daily_metrics ADD COLUMN sleep_start TEXT', 'ALTER TABLE daily_metrics ADD COLUMN sleep_end TEXT', 'ALTER TABLE daily_metrics ADD COLUMN nap_h REAL', 'DROP TABLE IF EXISTS activity_fit', 'ALTER TABLE daily_metrics ADD COLUMN spo2_avg REAL', 'ALTER TABLE daily_metrics ADD COLUMN spo2_low REAL', 'ALTER TABLE daily_metrics ADD COLUMN bb_wake REAL', 'ALTER TABLE daily_metrics ADD COLUMN bb_high REAL', 'ALTER TABLE daily_metrics ADD COLUMN kcal_total REAL', 'ALTER TABLE daily_metrics ADD COLUMN kcal_active REAL', 'ALTER TABLE daily_metrics ADD COLUMN kcal_bmr REAL', 'ALTER TABLE activities ADD COLUMN z_orig TEXT', 'ALTER TABLE activities ADD COLUMN te_label TEXT', 'ALTER TABLE activities ADD COLUMN z_err TEXT', 'ALTER TABLE activities ADD COLUMN vo2 REAL', 'ALTER TABLE activities ADD COLUMN z_src TEXT', 'ALTER TABLE activities ADD COLUMN name TEXT', 'ALTER TABLE activities ADD COLUMN kcal REAL', 'ALTER TABLE activities ADD COLUMN kcal_bmr REAL', 'ALTER TABLE activities ADD COLUMN elev REAL', 'ALTER TABLE activities ADD COLUMN speed REAL', 'ALTER TABLE activities ADD COLUMN maxspeed REAL', 'ALTER TABLE activities ADD COLUMN power REAL', 'ALTER TABLE activities ADD COLUMN te_ana REAL', 'ALTER TABLE activities ADD COLUMN cadence REAL', 'ALTER TABLE activities ADD COLUMN s_id TEXT', 'ALTER TABLE activities ADD COLUMN s_name TEXT', 'ALTER TABLE activities ADD COLUMN s_desc TEXT', 'ALTER TABLE activities ADD COLUMN s_re REAL']) {
    try { await env.DB.prepare(q).run(); } catch { /* já existe */ }
  }
  try { await env.DB.prepare('ALTER TABLE activities ADD COLUMN trimp REAL').run(); } catch { /* já existe */ }
  // 25/12: escala nova do REC. `raw` = conta antiga; linha com rec e sem raw ainda está na escala antiga. Pode repetir sem risco:
  // o UPDATE só pega linha sem raw.
  try { await env.DB.prepare('ALTER TABLE rec_daily ADD COLUMN raw REAL').run(); } catch { /* já existe */ }
  const { results: oldRec } = await env.DB.prepare('SELECT date, rec FROM rec_daily WHERE rec IS NOT NULL AND raw IS NULL').all<{ date: string; rec: number }>();
  for (let i = 0; i < oldRec.length; i += 90) await env.DB.batch(oldRec.slice(i, i + 90).map((r) =>
    env.DB.prepare('UPDATE rec_daily SET raw = rec, rec = ?2 WHERE date = ?1 AND raw IS NULL').bind(r.date, toShow(r.rec))));
  // nutrição e peso (30/11)
  await env.DB.batch([
    env.DB.prepare('CREATE TABLE IF NOT EXISTS meals (id INTEGER PRIMARY KEY AUTOINCREMENT, date TEXT NOT NULL, time TEXT, name TEXT, kcal REAL, p REAL, c REAL, g REAL, created_at TEXT)'),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS meals_date ON meals(date)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS weights (date TEXT PRIMARY KEY, kg REAL, feel TEXT, updated_at TEXT)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS plan_override (week TEXT PRIMARY KEY, json TEXT NOT NULL, at TEXT NOT NULL)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS plan_moves (id INTEGER PRIMARY KEY AUTOINCREMENT, at TEXT, kind TEXT, from_date TEXT, to_date TEXT, title TEXT, reason TEXT, before TEXT, after TEXT, undone INTEGER DEFAULT 0)'),
    env.DB.prepare("UPDATE activities SET sport = 'hyrox' WHERE type IN ('boxing', 'kickboxing', 'mixed_martial_arts', 'hiit') AND sport <> 'hyrox'"),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS gym_log (date TEXT NOT NULL, key TEXT NOT NULL, name TEXT, done INTEGER NOT NULL DEFAULT 0, kg REAL, at TEXT, PRIMARY KEY (date, key))'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS coach_notes (key TEXT PRIMARY KEY, date TEXT NOT NULL, title TEXT, text TEXT NOT NULL, at TEXT NOT NULL)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS illness (id INTEGER PRIMARY KEY AUTOINCREMENT, start TEXT NOT NULL, end TEXT, note TEXT)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS act_metrics (id TEXT PRIMARY KEY, hrr60 REAL, hrr_n INTEGER, decoup REAL, dur_hra REAL, dur_hrb REAL, dur_min INTEGER, lat REAL, lon REAL, temp REAL, dew REAL, heat_pct REAL, fit_at TEXT, heat_at TEXT)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS thresholds (date TEXT NOT NULL, sport TEXT NOT NULL, lthr INTEGER, pace REAL, kmh REAL, act_id TEXT, PRIMARY KEY (date, sport))'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS fuel_log (date TEXT NOT NULL, idx INTEGER NOT NULL, planned_g INTEGER, done TEXT, PRIMARY KEY (date, idx))'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS pains (date TEXT PRIMARY KEY, kind TEXT NOT NULL, sport TEXT, level INTEGER, updated_at TEXT)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS experiments (id INTEGER PRIMARY KEY AUTOINCREMENT, habit TEXT NOT NULL, mode TEXT NOT NULL, start TEXT NOT NULL, days INTEGER NOT NULL, stopped TEXT, created_at TEXT)'),
  ]);
  try { await env.DB.prepare('ALTER TABLE weights ADD COLUMN src TEXT').run(); } catch { /* já existe */ }
  // Strain v3: calcula a coluna trimp de todas as atividades uma vez
  const sv = await env.DB.prepare("SELECT value FROM settings WHERE key = 'strain_v'").first<{ value: string }>();
  if (sv?.value !== '3') {
    const { results } = await env.DB.prepare('SELECT id, min, avghr FROM activities').all<{ id: string; min: number | null; avghr: number | null }>();
    const up = env.DB.prepare('UPDATE activities SET trimp = ?2 WHERE id = ?1');
    for (let i = 0; i < results.length; i += 400) await env.DB.batch(results.slice(i, i + 400).map((r) => up.bind(r.id, strainHR(r.min, r.avghr))));
    await env.DB.prepare("INSERT INTO settings (key, value) VALUES ('strain_v', '3') ON CONFLICT(key) DO UPDATE SET value = '3'").run();
    await env.DB.prepare("INSERT INTO settings (key, value) VALUES ('data_ver', '1') ON CONFLICT(key) DO UPDATE SET value = CAST(CAST(value AS INTEGER) + 1 AS TEXT)").run();
  }
  schemaReady = true;
}

async function writeDays(env: Env, days: GarminDay[]) {
  const st = env.DB.prepare(
    `INSERT INTO daily_metrics (date, hrv, rhr, sleep_h, sleep_score, resp, stress, sleep_start, sleep_end, nap_h, spo2_avg, spo2_low, bb_wake, bb_high, kcal_total, kcal_active, kcal_bmr, source, updated_at)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, 'garmin_api', datetime('now'))
     ON CONFLICT(date) DO UPDATE SET
       hrv = COALESCE(excluded.hrv, hrv), rhr = COALESCE(excluded.rhr, rhr), sleep_h = COALESCE(excluded.sleep_h, sleep_h),
       sleep_score = COALESCE(excluded.sleep_score, sleep_score), resp = COALESCE(excluded.resp, resp),
       stress = COALESCE(excluded.stress, stress), sleep_start = COALESCE(excluded.sleep_start, sleep_start),
       sleep_end = COALESCE(excluded.sleep_end, sleep_end), nap_h = COALESCE(excluded.nap_h, nap_h),
       spo2_avg = COALESCE(excluded.spo2_avg, spo2_avg), spo2_low = COALESCE(excluded.spo2_low, spo2_low),
       bb_wake = COALESCE(excluded.bb_wake, bb_wake), bb_high = COALESCE(excluded.bb_high, bb_high),
       kcal_total = COALESCE(excluded.kcal_total, kcal_total), kcal_active = COALESCE(excluded.kcal_active, kcal_active), kcal_bmr = COALESCE(excluded.kcal_bmr, kcal_bmr),
       source = 'garmin_api', updated_at = datetime('now')`,
  );
  const useful = days.filter((d) => [d.hrv, d.rhr, d.sleep_h, d.resp, d.stress, d.kcal_total].some((v) => v != null));
  if (useful.length) await env.DB.batch(useful.map((d) => st.bind(d.date, d.hrv, d.rhr, d.sleep_h, d.sleep_score, d.resp, d.stress, d.sleep_start, d.sleep_end, d.nap_h, d.spo2_avg ?? null, d.spo2_low ?? null, d.bb_wake ?? null, d.bb_high ?? null, d.kcal_total ?? null, d.kcal_active ?? null, d.kcal_bmr ?? null)));
  // fases do sono (tabela própria: o JSON da noite)
  const withStages = days.filter((d) => d.stages);
  if (withStages.length) {
    await env.DB.prepare('CREATE TABLE IF NOT EXISTS sleep_stages (date TEXT PRIMARY KEY, body TEXT NOT NULL)').run();
    const ss = env.DB.prepare('INSERT OR REPLACE INTO sleep_stages (date, body) VALUES (?1, ?2)');
    await env.DB.batch(withStages.map((d) => ss.bind(d.date, JSON.stringify(d.stages))));
  }
  return useful.length;
}

async function writeActivities(env: Env, acts: GarminActivity[]) {
  // remove linhas do export do mesmo treino (mesma data, hora e tipo) para não duplicar
  const del = env.DB.prepare(`DELETE FROM activities WHERE date = ?1 AND time = ?2 AND type = ?3 AND id <> ?4`);
  // linhas do CSV (id não numérico) do mesmo treino com hora arredondada diferente: mesma data e tipo, ±20 min e duração ±3 min
  const delCsv = env.DB.prepare(`DELETE FROM activities WHERE date = ?1 AND type = ?2 AND id <> ?3 AND id GLOB '*[^0-9]*'
    AND abs(COALESCE(min, 0) - ?4) < 3 AND time IS NOT NULL
    AND abs((CAST(substr(time, 1, 2) AS INTEGER) * 60 + CAST(substr(time, 4, 2) AS INTEGER)) - ?5) <= 20`);
  const ex = env.DB.prepare(`UPDATE activities SET name = ?2, kcal = ?3, kcal_bmr = ?4, elev = ?5, speed = ?6, maxspeed = ?7, power = ?8, te_ana = ?9, cadence = ?10, te_label = ?11, vo2 = ?12 WHERE id = ?1`);
  const st = env.DB.prepare(
    `INSERT INTO activities (id, date, time, type, sport, min, km, avghr, maxhr, load, te_aer, rpe, feel, z1, z2, z3, z4, z5)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, ?18)
     ON CONFLICT(id) DO UPDATE SET date = excluded.date, time = excluded.time, type = excluded.type, sport = excluded.sport,
       min = excluded.min, km = excluded.km, avghr = excluded.avghr, maxhr = excluded.maxhr, load = excluded.load, te_aer = excluded.te_aer,
       rpe = excluded.rpe, feel = excluded.feel,
       -- zonas recalculadas pelo arquivo FIT (zonas atuais) não são sobrescritas pelas da Garmin
       z1 = CASE WHEN activities.z_src = 'fit' THEN activities.z1 ELSE excluded.z1 END,
       z2 = CASE WHEN activities.z_src = 'fit' THEN activities.z2 ELSE excluded.z2 END,
       z3 = CASE WHEN activities.z_src = 'fit' THEN activities.z3 ELSE excluded.z3 END,
       z4 = CASE WHEN activities.z_src = 'fit' THEN activities.z4 ELSE excluded.z4 END,
       z5 = CASE WHEN activities.z_src = 'fit' THEN activities.z5 ELSE excluded.z5 END`,
  );
  if (!acts.length) return 0;
  const trimpSt = env.DB.prepare('UPDATE activities SET trimp = ?2 WHERE id = ?1');
  await env.DB.batch(acts.flatMap((a) => [
    del.bind(a.date, a.time, a.type, a.id),
    delCsv.bind(a.date, a.type, a.id, a.min ?? 0, Number(a.time.slice(0, 2)) * 60 + Number(a.time.slice(3, 5))),
    st.bind(a.id, a.date, a.time, a.type, sportOf(a.type), a.min, a.km, a.avghr, a.maxhr, a.load, a.te_aer, a.rpe, a.feel, ...a.z),
    trimpSt.bind(a.id, strainHR(a.min, a.avghr)),
    ...(a.extra ? [ex.bind(a.id, a.extra.name, a.extra.kcal, a.extra.kcal_bmr, a.extra.elev, a.extra.speed, a.extra.maxspeed, a.extra.power, a.extra.te_ana, a.extra.cadence, a.extra.te_label, a.extra.vo2)] : []),
  ]));
  return acts.length;
}

const garminMsg = (e: unknown) =>
  e instanceof GarminError
    ? e.where === 'sem_chave' ? 'sem_chave'
      : e.status === 401 || e.status === 403 ? `chave recusada pela Garmin (${e.status}). Confira a chave ou se ela venceu.`
      : e.status === 429 ? 'limite de requisições da Garmin; tente em alguns minutos.'
      : e.message
    : e instanceof Error ? e.message.slice(0, 300) : 'erro';

async function morningRoutine(env: Env, trigger: 'cron' | 'manual' | 'open') {
  await ensureSchema(env);
  const today = brtToday();
  // com a noite já no banco, a rotina vira "leve": só busca as atividades de ontem e hoje (treinos do dia)
  const light = await hasTonight(env, today);
  let status = 'ok', detail = '', changed = false;
  try {
    if (!hasKey(env)) {
      status = 'sem_dados'; detail = 'garmin: sem_chave';
    } else if (light && trigger !== 'manual') {
      const na = await writeActivities(env, await fetchActivities(env, addDays(today, -1), today));
      detail = `garmin: atividades (${na})`; changed = na > 0;
      // gasto do dia até agora (30/11): a Nutrição acompanha ao longo do dia
      try {
        const k = await fetchDayCalories(env, today);
        if (k?.total != null) {
          const prev = await env.DB.prepare('SELECT kcal_total FROM daily_metrics WHERE date = ?1').bind(today).first<{ kcal_total: number | null }>();
          await env.DB.prepare("INSERT INTO daily_metrics (date, kcal_total, kcal_active, kcal_bmr, source, updated_at) VALUES (?1, ?2, ?3, ?4, 'garmin_api', datetime('now')) ON CONFLICT(date) DO UPDATE SET kcal_total = excluded.kcal_total, kcal_active = excluded.kcal_active, kcal_bmr = excluded.kcal_bmr")
            .bind(today, k.total, k.active, k.bmr).run();
          if (Math.round(prev?.kcal_total ?? -1) !== Math.round(k.total)) changed = true;
        }
      } catch { /* sem resumo: fica o último */ }
      // 22/12: o Garmin às vezes entrega a noite antes de fechar os números (FC de repouso 43 no app × 39 no Garmin).
      // Revisa a noite de 30 em 30 min até o meio-dia; se HRV, FC de repouso, sono ou respiração mudarem, regrava e
      // refaz o REC de hoje. Depois, de hora em hora até 22 h, só para o cochilo (18/12).
      try {
        const hr = Number(new Date(Date.now() - 3 * 3600e3).toISOString().slice(11, 13));
        const last = await env.DB.prepare("SELECT value FROM settings WHERE key = 'nap_check_at'").first<{ value: string }>();
        const gap = hr < 12 ? 28 * 60e3 : 55 * 60e3;
        if (hr < 22 && (!last || Date.now() - Number(last.value) > gap)) {
          await env.DB.prepare("INSERT INTO settings (key, value) VALUES ('nap_check_at', ?1) ON CONFLICT(key) DO UPDATE SET value = ?1").bind(String(Date.now())).run();
          const prev = await env.DB.prepare('SELECT hrv, rhr, sleep_h, resp, nap_h FROM daily_metrics WHERE date = ?1').bind(today).first<{ hrv: number | null; rhr: number | null; sleep_h: number | null; resp: number | null; nap_h: number | null }>();
          const { days } = await fetchDays(env, today, today);
          const d0 = days.find((x) => x.date === today);
          if (d0 && prev) {
            const diff = (a: number | null | undefined, b: number | null | undefined, tol: number) => a != null && (b == null || Math.abs(a - b) > tol);
            const night = diff(d0.rhr, prev.rhr, 0.4) || diff(d0.hrv, prev.hrv, 0.4) || diff(d0.sleep_h, prev.sleep_h, 0.05) || diff(d0.resp, prev.resp, 0.05);
            const nap = d0.nap_h != null && Math.round((prev.nap_h ?? 0) * 60) !== Math.round(d0.nap_h * 60);
            if (night) { await writeDays(env, [d0]); await recompute(env, today, 2); changed = true; detail += `; noite revisada (FC ${prev.rhr}→${d0.rhr}, HRV ${prev.hrv}→${d0.hrv})`; }
            else if (nap) { await env.DB.prepare('UPDATE daily_metrics SET nap_h = ?2 WHERE date = ?1').bind(today, d0.nap_h).run(); changed = true; }
          }
        }
      } catch { /* revisão é extra */ }
    } else {
      const from = addDays(today, -2);
      const { days } = await fetchDays(env, from, today);
      const nd = await writeDays(env, days);
      const na = await writeActivities(env, await fetchActivities(env, from, today));
      detail = `garmin: ${nd} dias, ${na} atividades`; changed = nd > 0 || na > 0;
      await markFetched(env, 'days', from, addDays(today, -1)); await markFetched(env, 'acts', from, addDays(today, -1));
      if (!(await hasTonight(env, today))) status = 'sem_dados';
    }
    if (!(light && trigger !== 'manual')) detail += `; rec: ${await recompute(env, today)} dias`;
  } catch (e) {
    status = 'erro';
    detail = garminMsg(e);
  }
  await env.DB.prepare('INSERT INTO sync_log (trigger, status, detail) VALUES (?1, ?2, ?3)').bind(trigger, status, detail).run();
  try { const sv = await stravaSync(env); if ((sv as any).matched) changed = true; } catch { /* Strava é extra: falha não derruba a rotina */ }
  return { status, detail, changed };
}

// --- diagnóstico: API x banco (export), campo a campo ---
const FIELDS: [keyof GarminDay, number][] = [['hrv', 1], ['rhr', 1], ['sleep_h', 0.05], ['sleep_score', 1], ['resp', 0.2], ['stress', 1]];

async function garminCheck(env: Env, days: number) {
  const to = addDays(brtToday(), -1), from = addDays(to, -(days - 1));
  const { days: api, raw, detail } = await fetchDays(env, from, to);
  const { results: db } = await env.DB.prepare('SELECT date, hrv, rhr, sleep_h, sleep_score, resp, stress FROM daily_metrics WHERE date BETWEEN ?1 AND ?2')
    .bind(from, to).all<Record<string, number | null>>();
  const byDate = new Map(db.map((r) => [r.date as unknown as string, r]));
  const fields = FIELDS.map(([f, tol]) => {
    let nApi = 0, nDb = 0, both = 0, equal = 0, sum = 0;
    for (const a of api) {
      const x = a[f] as number | null, y = byDate.get(a.date)?.[f] ?? null;
      if (x !== null) nApi++;
      if (y !== null) nDb++;
      if (x !== null && y !== null) { both++; const d = Math.abs(x - y); sum += d; if (d <= tol) equal++; }
    }
    return { field: f, api: nApi, banco: nDb, ambos: both, iguais: equal, difMedia: both ? +(sum / both).toFixed(3) : null };
  });
  const sample = api.slice(-3).map((a) => ({ date: a.date, api: a, banco: byDate.get(a.date) ?? null }));
  return { from, to, fields, raw, detail, sample };
}


// --- Strain: minutos por zona de FC × peso da zona (ver src/load.ts) ---
// Strain v3 (05/11): coluna trimp (FC média, escala do Strava, ver src/load.ts); sem FC, zonas × 0,2
const STRAIN_SQL = `CASE WHEN trimp IS NOT NULL THEN trimp
  WHEN z1 IS NULL AND z2 IS NULL AND z3 IS NULL AND z4 IS NULL AND z5 IS NULL THEN NULL
  ELSE ${ZONE_FALLBACK} * (0.5 * MAX(0, COALESCE(min,0) - (COALESCE(z1,0)+COALESCE(z2,0)+COALESCE(z3,0)+COALESCE(z4,0)+COALESCE(z5,0)))
     + COALESCE(z1,0)*1 + COALESCE(z2,0)*2 + COALESCE(z3,0)*3 + COALESCE(z4,0)*4 + COALESCE(z5,0)*5) END`;

const SPORTS: Sport[] = ['bike', 'corrida', 'natacao', 'hyrox', 'academia', 'outro'];
const mondayOf = (d: string) => addDays(d, -((new Date(d + 'T00:00:00Z').getUTCDay() + 6) % 7));
const r1 = (x: number | null | undefined) => (x == null ? null : Math.round(x * 10) / 10);

// 18/12: memória por requisição (só em GET). A aba Hoje fazia ~70 consultas ao D1, várias repetidas
// (configurações, Strain diário, plano da semana, marcação de doente); agora cada uma sai uma vez por requisição.
let RQ: Map<string, unknown> | null = null;
let WRITES = 0; // escrita em andamento no mesmo isolate: memória desligada até ela acabar (nada de ler valor antigo)
function memo<T>(key: string, fn: () => Promise<T>): Promise<T> {
  if (!RQ || WRITES > 0) return fn();
  if (!RQ.has(key)) { const p = fn(); RQ.set(key, p); p.catch(() => RQ?.delete(key)); }
  return RQ.get(key) as Promise<T>;
}

/** Strain diário contínuo (0 em dia sem treino). */
async function dailyLoads(env: Env, from: string, to: string) {
  // uma consulta cobre todos os intervalos da requisição: guarda o maior já lido e recorta
  let m: Map<string, number>;
  const c = RQ?.get('loads') as { from: string; to: string; m: Map<string, number> } | undefined;
  if (c && from >= c.from && to <= c.to) m = c.m;
  else {
    const f = c ? (from < c.from ? from : c.from) : from, t = c ? (to > c.to ? to : c.to) : to;
    const { results } = await env.DB.prepare(`SELECT date, SUM(COALESCE(${STRAIN_SQL}, 0)) load FROM activities WHERE date BETWEEN ?1 AND ?2 GROUP BY date`)
      .bind(f, t).all<{ date: string; load: number }>();
    m = new Map(results.map((r) => [r.date, r.load]));
    RQ?.set('loads', { from: f, to: t, m });
  }
  const out: { date: string; load: number }[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push({ date: d, load: m.get(d) ?? 0 });
  return out;
}

// doença na Prontidão (08/12): "Doente" marcado no dia, ou o mesmo padrão do alerta de doença nos sinais do REC (hoje e ontem)
async function readyFlags(env: Env, from: string, to: string) { return memo(`rf:${from}:${to}`, () => readyFlags0(env, from, to)); }
async function readyFlags0(env: Env, from: string, to: string) {
  const { results: tg } = await env.DB.prepare("SELECT date FROM habit_tags WHERE tag = 'doente' AND date BETWEEN ?1 AND ?2").bind(addDays(from, -1), to).all<{ date: string }>();
  const tagged = new Set(tg.map((r) => r.date));
  const { results: zr } = await env.DB.prepare('SELECT date, z_hrv, z_rhr, z_resp, z_stress FROM rec_daily WHERE date BETWEEN ?1 AND ?2').bind(addDays(from, -1), to)
    .all<{ date: string; z_hrv: number | null; z_rhr: number | null; z_resp: number | null; z_stress: number | null }>();
  const zb = new Map(zr.map((r) => [r.date, { hrv: r.z_hrv, rhr: r.z_rhr, resp: r.z_resp, stress: r.z_stress }]));
  const out = new Map<string, ReadyFlags>();
  for (let d = from; d <= to; d = addDays(d, 1)) {
    if (tagged.has(d)) { out.set(d, { sick: 'marcado' }); continue; }
    if (illnessAlert(zb.get(d) ?? null, zb.get(addDays(d, -1)) ?? null, tagged.has(addDays(d, -1)))) out.set(d, { sick: 'dados' });
  }
  return out;
}

// Prontidão de um dia qualquer (mesma conta da aba Hoje): REC do dia + carga, véspera e sono até a véspera
async function readyOn(env: Env, date: string, rec?: number | null) { return memo(`ro:${date}:${rec === undefined ? 'u' : rec}`, () => readyOn0(env, date, rec)); }
async function readyOn0(env: Env, date: string, rec?: number | null) {
  if (rec === undefined) rec = (await env.DB.prepare('SELECT rec FROM rec_daily WHERE date = ?1').bind(date).first<{ rec: number | null }>())?.rec ?? null;
  const ls = (await dailyLoads(env, addDays(date, -400), addDays(date, -1))).map((x) => x.load);
  const { results: nights } = await env.DB.prepare('SELECT date, sleep_h, nap_h, sleep_start, sleep_end FROM daily_metrics WHERE date BETWEEN ?1 AND ?2 ORDER BY date').bind(addDays(date, -140), date).all<SleepNight>();
  const need = (await sleepBase(env, brtToday())).hours;
  const dh: number[] = [];
  for (let x = addDays(date, -120); x < date; x = addDays(x, 1)) { const v = sleepDebt(nights, need, x); if (v != null) dh.push(v); }
  return readiness(rec, ls, sleepDebt(nights, need, date), dh, undefined, undefined, (await readyFlags(env, date, date)).get(date));
}

// --- calibração contínua (04/11): backtest de 12 meses de REC e Prontidão + concordância com "como me sinto" ---
// Roda sob pedido (/api/backtest) e sozinho uma vez por mês (cron); o resultado de cada mês fica em settings.calib_log.
type CalibSnap = { scale?: number; month: string; at: string; days: number; rec: { mean: number; sd: number; zones: number[] }; ready: { mean: number; sd: number; zones: number[]; caps: number };
  corr: number | null; feel: { n: number; rhoRec: number | null; rhoReady: number | null } };
async function backtest(env: Env): Promise<CalibSnap> {
  const today = brtToday(), from = addDays(today, -365);
  const loads = await dailyLoads(env, addDays(from, -400), today);
  const li = new Map(loads.map((x, i) => [x.date, i]));
  const L = loads.map((x) => x.load);
  const { results: recs } = await env.DB.prepare('SELECT date, rec FROM rec_daily WHERE date BETWEEN ?1 AND ?2 AND rec IS NOT NULL ORDER BY date').bind(from, today).all<{ date: string; rec: number }>();
  const { results: nights } = await env.DB.prepare('SELECT date, sleep_h, nap_h, sleep_start, sleep_end FROM daily_metrics WHERE date BETWEEN ?1 AND ?2 ORDER BY date').bind(addDays(from, -140), today).all<SleepNight>();
  const need = (await sleepBase(env, today)).hours;
  const debt = new Map<string, number | null>();
  for (let x = addDays(from, -120); x <= today; x = addDays(x, 1)) debt.set(x, sleepDebt(nights, need, x));
  const { results: feels } = await env.DB.prepare('SELECT date, value FROM feel_notes WHERE date BETWEEN ?1 AND ?2').bind(from, today).all<{ date: string; value: number }>();
  const feelBy = new Map(feels.map((f) => [f.date, f.value]));
  const R: number[] = [], P: number[] = [], fr: [number, number, number][] = []; let caps = 0;
  for (const { date, rec } of recs) {
    const i = li.get(date); if (i == null) continue;
    const dh: number[] = []; for (let x = addDays(date, -120); x < date; x = addDays(x, 1)) { const v = debt.get(x); if (v != null) dh.push(v); }
    const r = readiness(rec, L, debt.get(date) ?? null, dh, undefined, i - 1);
    if (r.score == null) continue;
    R.push(rec); P.push(r.score); if (r.cap) caps++;
    const f = feelBy.get(date); if (f != null) fr.push([rec, r.score, f]);
  }
  const mean = (x: number[]) => (x.length ? x.reduce((a, b) => a + b, 0) / x.length : 0);
  const sd = (x: number[]) => { const m = mean(x); return Math.sqrt(mean(x.map((v) => (v - m) ** 2))); };
  const zones = (x: number[]) => [x.filter((v) => v <= 33).length, x.filter((v) => v > 33 && v <= 66).length, x.filter((v) => v > 66).length];
  const r1x = (v: number) => Math.round(v * 10) / 10, r2 = (v: number | null) => (v == null ? null : Math.round(v * 100) / 100);
  const pear = (a: number[], b: number[]) => { if (a.length < 3) return null; const ma = mean(a), mb = mean(b); let n = 0, da = 0, db = 0; for (let k = 0; k < a.length; k++) { n += (a[k] - ma) * (b[k] - mb); da += (a[k] - ma) ** 2; db += (b[k] - mb) ** 2; } return da && db ? n / Math.sqrt(da * db) : null; };
  return {
    scale: 2, month: today.slice(0, 7), at: today, days: R.length,
    rec: { mean: r1x(mean(R)), sd: r1x(sd(R)), zones: zones(R) },
    ready: { mean: r1x(mean(P)), sd: r1x(sd(P)), zones: zones(P), caps },
    corr: r2(pear(R, P)),
    feel: { n: fr.length, rhoRec: r2(spearman(fr.map((x) => x[0]), fr.map((x) => x[2]))), rhoReady: r2(spearman(fr.map((x) => x[1]), fr.map((x) => x[2]))) },
  };
}
async function monthlyCalib(env: Env, force = false) {
  const log = ((await getSetting<CalibSnap[]>(env, 'calib_log')) ?? []).filter((x) => x.scale === 2); // conferências de antes de 25/12 estavam na escala antiga
  const month = brtToday().slice(0, 7);
  if (!force && log.some((x) => x.month === month)) return log;
  const snap = await backtest(env);
  const next = [...log.filter((x) => x.month !== month), snap].slice(-24);
  await setSetting(env, 'calib_log', next);
  return next;
}

// --- nutrição: dias pausados (pausa atual + histórico) e déficit × REC do dia seguinte (01/12) ---
async function pausedDays(env: Env) {
  const cur = await getSetting<{ since: string; until: string }>(env, 'nu_pause');
  const log = (await getSetting<{ since: string; until: string }[]>(env, 'nu_pause_log')) ?? [];
  const all = [...log, ...(cur ? [cur] : [])];
  return (d: string) => all.some((p) => d >= p.since && d <= p.until);
}
async function deficitRec(env: Env) {
  const today = brtToday(), from = addDays(today, -180);
  const [{ results: ins }, { results: outs }, { results: recs }, paused] = await Promise.all([
    env.DB.prepare('SELECT date, SUM(kcal) kcal, SUM(p) p FROM meals WHERE date BETWEEN ?1 AND ?2 GROUP BY date').bind(from, today).all<{ date: string; kcal: number | null; p: number | null }>(),
    env.DB.prepare('SELECT date, kcal_total, hrv FROM daily_metrics WHERE date BETWEEN ?1 AND ?2').bind(from, today).all<{ date: string; kcal_total: number | null; hrv: number | null }>(),
    env.DB.prepare('SELECT date, rec FROM rec_daily WHERE date BETWEEN ?1 AND ?2').bind(from, addDays(today, 1)).all<{ date: string; rec: number | null }>(),
    pausedDays(env),
  ]);
  const out = new Map(outs.map((r) => [r.date, r])), rec = new Map(recs.map((r) => [r.date, r.rec]));
  // dia válido: passou, não pausado, com refeições (≥ 800 kcal registradas: dia registrado de verdade) e gasto da Garmin
  const days = ins.filter((x) => x.date < today && !paused(x.date) && (x.kcal ?? 0) >= 800 && out.get(x.date)?.kcal_total != null)
    .map((x) => { const n = addDays(x.date, 1); return { date: x.date, bal: Math.round((x.kcal as number) - (out.get(x.date)!.kcal_total as number)), recNext: rec.get(n) ?? null, hrvNext: out.get(n)?.hrv ?? null }; })
    .filter((x) => x.recNext != null);
  const G = [['superavit', 'Sobrou (acima de +200)', 200, 1e9], ['manter', 'Perto do gasto (−200 a +200)', -200, 200], ['leve', 'Déficit leve (−200 a −500)', -500, -200], ['grande', 'Déficit grande (abaixo de −500)', -1e9, -500]] as const;
  const avg = (v: number[]) => (v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 10) / 10 : null);
  const groups = G.map(([k, label, lo, hi]) => { const g = days.filter((x) => x.bal > lo && x.bal <= hi);
    return { k, label, n: g.length, rec: avg(g.map((x) => x.recNext as number)), hrv: avg(g.filter((x) => x.hrvNext != null).map((x) => x.hrvNext as number)) }; });
  const r = days.length >= 10 ? spearman(days.map((x) => x.bal), days.map((x) => x.recNext as number)) : null;
  return { n: days.length, need: 14, rho: r == null ? null : Math.round(r * 100) / 100, groups, days: days.slice(-60) };
}

// --- análises de treino (01/12): calor, corrida depois da bike, recuperação da FC, durabilidade, limiar ---
const INDOOR = /indoor|virtual|treadmill|trainer|pool|esteira/i;
const toSec = (hhmm: string | null) => (hhmm ? Number(hhmm.slice(0, 2)) * 3600 + Number(hhmm.slice(3, 5)) * 60 : null);
type RunRow = { id: string; date: string; time: string | null; type: string | null; min: number; km: number; avghr: number | null };

/** Clima das corridas na rua sem clima ainda: Open-Meteo horário (arquivo + últimos dias), média das horas do treino. */
async function heatFill(env: Env, from: string, to: string) {
  const { results } = await env.DB.prepare(`SELECT a.id, a.date, a.time, a.type, a.min, m.lat, m.lon FROM activities a LEFT JOIN act_metrics m ON m.id = a.id
    WHERE a.sport = 'corrida' AND a.date BETWEEN ?1 AND ?2 AND a.min >= 10 AND a.time IS NOT NULL AND (m.heat_at IS NULL) ORDER BY a.date`).bind(from, to).all<{ id: string; date: string; time: string; type: string | null; min: number; lat: number | null; lon: number | null }>();
  const todo = results.filter((r) => !INDOOR.test(r.type ?? ''));
  if (!todo.length) return 0;
  // um pedido por local (arredondado), cobrindo o intervalo de datas
  const groups = new Map<string, typeof todo>();
  for (const r of todo) { const la = r.lat ?? BSB.lat, lo = r.lon ?? BSB.lon, k = `${la.toFixed(1)},${lo.toFixed(1)}`; groups.set(k, [...(groups.get(k) ?? []), r]); }
  const stmts: D1PreparedStatement[] = [];
  for (const [k, rs] of [...groups].slice(0, 6)) {
    const [la, lo] = k.split(',');
    const d0 = rs[0].date, d1 = rs[rs.length - 1].date, recent = d1 >= addDays(brtToday(), -5);
    const hours = new Map<string, { t: number; d: number }>();
    const take = (j: any) => { const H = j?.hourly; if (!H?.time) return; H.time.forEach((t: string, i: number) => { const tt = H.temperature_2m?.[i], dd = H.dew_point_2m?.[i] ?? (H.relative_humidity_2m?.[i] != null && tt != null ? dewPoint(tt, H.relative_humidity_2m[i]) : null); if (tt != null && dd != null) hours.set(t, { t: tt, d: dd }); }); };
    try {
      const q = `latitude=${la}&longitude=${lo}&hourly=temperature_2m,dew_point_2m,relative_humidity_2m&timezone=America%2FSao_Paulo`;
      if (d0 < addDays(brtToday(), -5)) take(await (await fetch(`https://archive-api.open-meteo.com/v1/archive?${q}&start_date=${d0}&end_date=${recent ? addDays(brtToday(), -6) : d1}`)).json());
      if (recent) take(await (await fetch(`https://api.open-meteo.com/v1/forecast?${q}&past_days=7&forecast_days=1`)).json());
    } catch { continue; }
    for (const r of rs) {
      const st = toSec(r.time)!, en = st + r.min * 60, hs: { t: number; d: number }[] = [];
      for (let h = Math.floor(st / 3600); h <= Math.floor(en / 3600) && h < 24; h++) { const x = hours.get(`${r.date}T${String(h).padStart(2, '0')}:00`); if (x) hs.push(x); }
      if (!hs.length) continue;
      const t = hs.reduce((a, x) => a + x.t, 0) / hs.length, d = hs.reduce((a, x) => a + x.d, 0) / hs.length;
      stmts.push(env.DB.prepare("INSERT INTO act_metrics (id, temp, dew, heat_pct, heat_at) VALUES (?1, ?2, ?3, ?4, datetime('now')) ON CONFLICT(id) DO UPDATE SET temp = excluded.temp, dew = excluded.dew, heat_pct = excluded.heat_pct, heat_at = excluded.heat_at")
        .bind(r.id, Math.round(t * 10) / 10, Math.round(d * 10) / 10, heatPct(t, d)));
    }
  }
  for (let i = 0; i < stmts.length; i += 50) await env.DB.batch(stmts.slice(i, i + 50));
  return stmts.length;
}

/** Corrida depois da bike: corrida que começa até 20 min depois do fim de uma bike no mesmo dia. Eficiência = velocidade ÷ FC,
 * contra a mediana das corridas descansadas dos 120 dias anteriores com FC média parecida (±6 bpm; senão ±10; senão todas). */
function brickOf(run: RunRow, bikes: { date: string; time: string | null; min: number }[], fresh: (RunRow & { pct: number | null })[], heat: Map<string, number>) {
  const rs = toSec(run.time); if (rs == null || !run.avghr || !run.km) return null;
  const bike = bikes.find((b) => b.date === run.date && b.time && rs - (toSec(b.time)! + b.min * 60) >= -120 && rs - (toSec(b.time)! + b.min * 60) <= 20 * 60);
  if (!bike) return null;
  const adj = (r: RunRow) => { const p = (r.min * 60) / r.km, h = heat.get(r.id); return h != null ? heatAdjPace(p, h) : p; };
  const ef = (r: RunRow) => 1000 / adj(r) / (r.avghr as number);
  // 01/12 (correção): compara só com corridas descansadas de duração parecida (0,7–1,4×) e FC média parecida (±6 bpm).
  // Antes a duração não entrava, e uma meia de 111 min era comparada com corridas curtas e fortes. Sem 3 parecidas, não mostra.
  const pool = fresh.filter((r) => r.date < run.date && r.date >= addDays(run.date, -180) && r.avghr && r.min >= run.min * 0.7 && r.min <= run.min * 1.4);
  const near = pool.filter((r) => Math.abs((r.avghr as number) - (run.avghr as number)) <= 6);
  if (near.length < 3) return null;
  const efs = near.map(ef).sort((a, b) => a - b), base = efs[Math.floor(efs.length / 2)];
  const cost = Math.round((ef(run) / base - 1) * 1000) / 10;
  return { bikeMin: Math.round(bike.min), runMin: Math.round(run.min), km: Math.round(run.km * 10) / 10, hr: Math.round(run.avghr), pace: Math.round(adj(run)), freshPace: Math.round(1000 / (base * (run.avghr as number))), cost, n: near.length };
}

async function runAnalysis(env: Env) {
  const today = brtToday(), from = addDays(today, -365);
  await heatFill(env, addDays(today, -180), today).catch(() => 0);
  const [{ results: runs }, { results: bikes }, { results: met }, { results: th }] = await Promise.all([
    env.DB.prepare("SELECT id, date, time, type, min, km, avghr FROM activities WHERE sport = 'corrida' AND date BETWEEN ?1 AND ?2 AND min >= 10 AND km > 0 ORDER BY date").bind(from, today).all<RunRow>(),
    env.DB.prepare("SELECT date, time, min FROM activities WHERE sport = 'bike' AND date BETWEEN ?1 AND ?2 AND min >= 20").bind(from, today).all<{ date: string; time: string | null; min: number }>(),
    env.DB.prepare('SELECT m.*, a.date, a.sport, a.min amin, a.type FROM act_metrics m JOIN activities a ON a.id = m.id WHERE a.date BETWEEN ?1 AND ?2').bind(from, today).all<Record<string, any>>(),
    env.DB.prepare('SELECT * FROM thresholds ORDER BY date DESC LIMIT 20').all<Record<string, any>>(),
  ]);
  const heat = new Map(met.filter((m) => m.heat_pct != null).map((m) => [m.id as string, m.heat_pct as number]));
  const isBrick = (r: RunRow) => bikes.some((b) => b.date === r.date && b.time && r.time && Math.abs(toSec(r.time)! - (toSec(b.time)! + b.min * 60)) <= 20 * 60);
  const fresh = runs.filter((r) => !isBrick(r) && !INDOOR.test(r.type ?? '')).map((r) => ({ ...r, pct: heat.get(r.id) ?? null }));
  const bricks = runs.map((r) => { const b = brickOf(r, bikes, fresh, heat); return b ? { id: r.id, date: r.date, ...b } : null; }).filter(Boolean);
  const heatRuns = runs.filter((r) => heat.has(r.id) && r.date >= addDays(today, -180)).map((r) => { const m = met.find((x) => x.id === r.id)!, p = (r.min * 60) / r.km;
    return { id: r.id, date: r.date, km: Math.round(r.km * 10) / 10, hr: r.avghr, pace: Math.round(p), adj: Math.round(heatAdjPace(p, m.heat_pct)), pct: m.heat_pct, temp: m.temp, dew: m.dew }; });
  const hrr = met.filter((m) => m.hrr60 != null && m.hrr_n > 0).map((m) => ({ id: m.id, date: m.date, sport: m.sport, drop: m.hrr60, n: m.hrr_n })).sort((a, b) => a.date.localeCompare(b.date));
  const dur = met.filter((m) => m.decoup != null).map((m) => ({ id: m.id, date: m.date, sport: m.sport, decoup: m.decoup, hrA: m.dur_hra, hrB: m.dur_hrb, min: m.dur_min, indoor: INDOOR.test(m.type ?? '') })).sort((a, b) => a.date.localeCompare(b.date));
  const { n: pending } = (await env.DB.prepare(`SELECT COUNT(*) n FROM activities a LEFT JOIN act_metrics m ON m.id = a.id WHERE a.sport IN ('corrida','bike') AND a.date >= ?1 AND a.min >= 20 AND (m.fit_at IS NULL) AND a.id GLOB '[0-9]*'`).bind(from).first<{ n: number }>())!;
  return { bricks, heat: heatRuns, hrr, durability: dur, thresholds: th, pending };
}

// --- Plano → Intervals.icu → relógio (02/12): só bike e corrida, de hoje até 7 dias à frente ---
const icuOn = (env: Env) => !!(env.INTERVALS_API_KEY && env.INTERVALS_ATHLETE_ID);
async function icuFetch(env: Env, path: string, init: RequestInit = {}) {
  const base = env.INTERVALS_API ?? 'https://intervals.icu';
  const r = await fetch(`${base}/api/v1/athlete/${encodeURIComponent(env.INTERVALS_ATHLETE_ID ?? '0')}${path}`, { ...init,
    headers: { Authorization: `Basic ${btoa(`API_KEY:${env.INTERVALS_API_KEY}`)}`, 'Content-Type': 'application/json', ...(init.headers ?? {}) } });
  if (!r.ok) throw new Error(`Intervals.icu ${r.status}`);
  return r.status === 204 ? null : r.json().catch(() => null);
}
async function icuSessions(env: Env, req: Request) {
  const today = brtToday(), end = addDays(today, 7), out: IcuSession[] = [];
  for (const mon of [...new Set([mondayOf(today), mondayOf(end)])]) {
    const pl = await readPlan(env, req, mon);
    for (const [date, list] of Object.entries(pl?.dias ?? {})) {
      if (date < today || date > end) continue;
      (list ?? []).forEach((p, idx) => { const sp = normSport(p.modalidade); if (sp === 'bike' || sp === 'corrida') out.push({ date, idx, sport: sp, titulo: p.titulo ?? null, minutos: p.minutos ?? null, zona: p.zona ?? null, blocos: (p as any).blocos ?? null, detalhe: p.detalhe ?? null }); });
    }
  }
  return out.sort((a, b) => (a.date + a.idx).localeCompare(b.date + b.idx));
}
// assinatura curta de um evento: o app compara o que está no plano com o que foi enviado (02/12)
const icuSig = (e: unknown) => { const t = JSON.stringify(e); let h = 5381; for (let i = 0; i < t.length; i++) h = ((h * 33) ^ t.charCodeAt(i)) >>> 0; return h.toString(36); };
type IcuState = { hash?: string; sent?: Record<string, string>; at?: string; n?: number; deleted?: number; error?: string | null; lthr?: Lthr; lthrAt?: string; check?: Record<string, { ok: boolean | null; bad: string[]; fb?: boolean }>; };
// FC de limiar cadastrada no Intervals (24/12): é ela que transforma "% LTHR" em bpm lá dentro
async function icuLthr(env: Env, st: IcuState | null): Promise<{ lthr: Lthr; at: string }> {
  if (st?.lthr?.corrida && st.lthr.bike && st.lthrAt === brtToday()) return { lthr: st.lthr, at: st.lthrAt };
  try {
    const xs = ((await icuFetch(env, '/sport-settings')) ?? []) as { types?: string[]; lthr?: number }[];
    const of = (t: string) => Number(xs.find((x) => x.types?.includes(t))?.lthr) || null;
    return { lthr: { corrida: of('Run'), bike: of('Ride') }, at: brtToday() };
  } catch { return { lthr: st?.lthr ?? {}, at: st?.lthrAt ?? '' }; }
}
async function icuSync(env: Env, req: Request, force = false) {
  if (!icuOn(env)) return { ok: false, reason: 'sem_chave' };
  const st = await getSetting<IcuState>(env, 'icu_state'), L = await icuLthr(env, st), ses = await icuSessions(env, req);
  const cv = ses.map((x) => convert(x, L.lthr)), ev = cv.map((c) => c.event);
  const hash = JSON.stringify(ev);
  if (!force && st?.hash === hash && st.sent) return { ok: true, unchanged: true, n: ev.length };
  try {
    if (ev.length) await icuFetch(env, '/events/bulk?upsert=true', { method: 'POST', body: JSON.stringify(ev) });
    // apaga do Intervals o que saiu do plano (só eventos do REC, de hoje em diante; testes ficam)
    type Ev = { id: number; external_id?: string; workout_doc?: Record<string, unknown> | null };
    const today = brtToday(), keep = new Set(ev.map((e) => e.external_id));
    const list = async () => ((await icuFetch(env, `/events?oldest=${today}&newest=${addDays(today, 14)}&category=WORKOUT&resolve=true`)) ?? []) as Ev[];
    let cur = await list(), deleted = 0;
    for (const e of cur) if (e.external_id?.startsWith('rec-2') && !keep.has(e.external_id)) { await icuFetch(env, `/events/${e.id}`, { method: 'DELETE' }); deleted++; }
    const sent = Object.fromEntries(ev.map((e) => [e.external_id, icuSig(e)]));
    // 24/12: relê o que o Intervals entendeu e confere passo a passo. Treino com problema vai de novo só com zonas (o formato
    // que já chegou certo no relógio em 02/12) e é conferido outra vez.
    const check: NonNullable<IcuState['check']> = {};
    const verify = (cs: typeof cv, fb = false) => { for (const c of cs) { const b = checkDoc(c.steps, cur.find((e) => e.external_id === c.event.external_id)?.workout_doc as Record<string, any> | null); check[c.event.external_id] = { ok: b == null ? null : !b.length, bad: b ?? [], ...(fb ? { fb } : {}) }; } };
    verify(cv);
    const redo = ses.filter((_, i) => check[cv[i].event.external_id].ok === false).map((x) => convert(x, {}, true));
    if (redo.length) { await icuFetch(env, '/events/bulk?upsert=true', { method: 'POST', body: JSON.stringify(redo.map((c) => c.event)) }); cur = await list(); verify(redo, true); }
    await setSetting(env, 'icu_state', { hash, at: new Date().toISOString(), n: ev.length, deleted, error: null, sent, lthr: L.lthr, lthrAt: L.at, check });
    await bumpData(env);
    return { ok: true, n: ev.length, deleted, check };
  } catch (e) {
    await setSetting(env, 'icu_state', { ...(st ?? {}), at: new Date().toISOString(), error: String((e as Error).message) });
    return { ok: false, reason: String((e as Error).message) };
  }
}
// treinos de teste (amanhã): três jeitos de escrever, para ver qual chega melhor no relógio
// 24/12: os três usam o conversor de verdade, com os jeitos que o treinador escreve
const ICU_TESTS = (d: string, lthr?: Lthr) => {
  const t = (k: string, sport: 'corrida' | 'bike', minutos: number, blocos: string[]) => ({ ...convert({ date: d, idx: 0, sport, titulo: `REC teste ${k}`, minutos, zona: null, blocos, detalhe: null }, lthr).event, external_id: `rec-test-${k}` });
  return [t('A', 'corrida', 25, ["20' FC ≤145 (~6:00–6:30/km)", '4×15" strides r60" andando']), t('B', 'corrida', 45, ["10' Z1–Z2", '5×1 km a 4:30–4:35 (FC ≤165) r60"', "10' Z1"]), t('C', 'bike', 65, ["15' Z1", "4×8' FC 152–160 r2' Z1", "10' Z1"])];
};

// --- experimentos (01/12) ---
async function experimentsPayload(env: Env) {
  const today = brtToday();
  const { results: ex } = await env.DB.prepare('SELECT id, habit, mode, start, days, stopped FROM experiments ORDER BY start DESC').all<{ id: number; habit: string; mode: 'evitar' | 'fazer'; start: string; days: number; stopped: string | null }>();
  const lbl = new Map<string, string>(HABITS.map((h) => [h.key, h.label]));
  if (!ex.length) return { today, list: [], habits: HABITS };
  const from = addDays(ex.reduce((a, x) => (x.start < a ? x.start : a), ex[0].start), -30), to = today;
  const [{ results: tg }, { results: rd }, { results: dm }, loads] = await Promise.all([
    env.DB.prepare('SELECT date, tag FROM habit_tags WHERE date BETWEEN ?1 AND ?2').bind(from, to).all<{ date: string; tag: string }>(),
    env.DB.prepare('SELECT date, rec FROM rec_daily WHERE date BETWEEN ?1 AND ?2').bind(from, to).all<{ date: string; rec: number | null }>(),
    env.DB.prepare('SELECT date, hrv, rhr, sleep_h FROM daily_metrics WHERE date BETWEEN ?1 AND ?2').bind(from, to).all<{ date: string; hrv: number | null; rhr: number | null; sleep_h: number | null }>(),
    dailyLoads(env, from, to),
  ]);
  const tags = new Map<string, string[]>(); for (const t of tg) tags.set(t.date, [...(tags.get(t.date) ?? []), t.tag]);
  const recB = new Map(rd.map((r) => [r.date, r.rec])), dmB = new Map(dm.map((r) => [r.date, r])), ldB = new Map(loads.map((l) => [l.date, l.load]));
  const days: ExpDay[] = [];
  for (let d = from; d < to; d = addDays(d, 1)) { const n = addDays(d, 1), m = dmB.get(n);
    days.push({ date: d, tags: tags.get(d) ?? [], load: ldB.get(d) ?? 0, next: { rec: recB.get(n) ?? null, hrv: m?.hrv ?? null, rhr: m?.rhr ?? null, sleep: m?.sleep_h ?? null } }); }
  return { today, habits: HABITS, list: ex.map((x) => {
    const len = x.stopped ? Math.max(1, daysBetween(x.start, x.stopped) + 1) : x.days;
    return { id: x.id, habit: x.habit, label: lbl.get(x.habit) ?? x.habit, mode: x.mode, start: x.start, days: x.days, stopped: x.stopped,
      ...analyzeExperiment({ habit: x.habit, mode: x.mode, start: x.start, days: len }, days, today) };
  }) };
}

// --- recalibração da Prontidão (30/11, depois da prova) ---
// Para cada dia com "como me sinto": as 4 partes (z) da Prontidão. Busca em grade os pesos (passo 0,05; corpo ≥ 0,4,
// porque o corpo manda) que mais acompanham as notas (Spearman). Confere em metades (dias pares × ímpares) para não
// decorar ruído e mostra como ficaria a distribuição em 12 meses. Só recomenda com 40+ notas e ganho que se sustenta.
async function recalibReady(env: Env) {
  const { results: feels } = await env.DB.prepare('SELECT f.date, f.value feel, r.rec FROM feel_notes f JOIN rec_daily r ON r.date = f.date WHERE r.rec IS NOT NULL ORDER BY f.date').all<{ date: string; feel: number; rec: number }>();
  const today = brtToday(), from = addDays(today, -365);
  const first = feels[0]?.date ?? today, start = first < from ? first : from;
  const loads = await dailyLoads(env, addDays(start, -400), today);
  const li = new Map(loads.map((x, i) => [x.date, i])), L = loads.map((x) => x.load);
  const { results: nights } = await env.DB.prepare('SELECT date, sleep_h, nap_h, sleep_start, sleep_end FROM daily_metrics WHERE date BETWEEN ?1 AND ?2 ORDER BY date').bind(addDays(start, -140), today).all<SleepNight>();
  const need = (await sleepBase(env, today)).hours;
  const debt = new Map<string, number | null>();
  for (let x = addDays(start, -120); x <= today; x = addDays(x, 1)) debt.set(x, sleepDebt(nights, need, x));
  const partsOn = (date: string, rec: number) => {
    const i = li.get(date); if (i == null) return null;
    const dh: number[] = []; for (let x = addDays(date, -120); x < date; x = addDays(x, 1)) { const v = debt.get(x); if (v != null) dh.push(v); }
    return readiness(rec, L, debt.get(date) ?? null, dh, undefined, i - 1).parts;
  };
  const rows = feels.map((f) => ({ date: f.date, feel: f.feel, rec: f.rec, parts: partsOn(f.date, f.rec) })).filter((r) => r.parts) as { date: string; feel: number; rec: number; parts: ReturnType<typeof partsOn> & object }[];
  const rhoOf = (w: ReadyWeights, rs = rows) => { const sc = rs.map((r) => scoreFromParts(r.parts, r.rec, w).score); const ok = rs.filter((_, k) => sc[k] != null); return ok.length >= 5 ? spearman(sc.filter((x) => x != null) as number[], ok.map((r) => r.feel)) : null; };
  // grade
  const grid: ReadyWeights[] = [];
  for (let c = 40; c <= 85; c += 5) for (let l = 0; l <= 100 - c; l += 5) for (let o = 0; o <= 100 - c - l; o += 5) grid.push({ corpo: c / 100, carga: l / 100, ontem: o / 100, sono: (100 - c - l - o) / 100 });
  const best = (rs: typeof rows) => { let b = { w: { ...READY_DEFAULT } as ReadyWeights, rho: rhoOf(READY_DEFAULT, rs) ?? -1 }; for (const w of grid) { const r = rhoOf(w, rs); if (r != null && r > b.rho + 1e-9) b = { w, rho: r }; } return b; };
  const cur = READY_WEIGHTS, rhoCur = rhoOf(cur), rhoDef = rhoOf(READY_DEFAULT);
  const all = rows.length >= 10 ? best(rows) : null;
  // metades: ajusta numa, testa na outra (as duas direções)
  const A = rows.filter((_, k) => k % 2 === 0), B = rows.filter((_, k) => k % 2 === 1);
  let holdout: number | null = null;
  if (rows.length >= 20) {
    const bA = best(A), bB = best(B);
    const gA = (rhoOf(bA.w, B) ?? 0) - (rhoOf(cur, B) ?? 0), gB = (rhoOf(bB.w, A) ?? 0) - (rhoOf(cur, A) ?? 0);
    holdout = Math.round(((gA + gB) / 2) * 100) / 100;
  }
  // distribuição em 12 meses com os pesos propostos × atuais
  const { results: yr } = await env.DB.prepare('SELECT date, rec FROM rec_daily WHERE date BETWEEN ?1 AND ?2 AND rec IS NOT NULL ORDER BY date').bind(from, today).all<{ date: string; rec: number }>();
  const yrParts = yr.map((r) => ({ rec: r.rec, p: partsOn(r.date, r.rec) })).filter((x) => x.p);
  const dist = async (w: ReadyWeights) => {
    const v: number[] = [];
    for (const r of yrParts) { const sc = scoreFromParts(r.p!, r.rec, w).score; if (sc != null) v.push(sc); }
    const m = v.reduce((a, b) => a + b, 0) / (v.length || 1), sdv = Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / (v.length || 1));
    return { n: v.length, mean: Math.round(m), sd: Math.round(sdv), zones: [v.filter((x) => x <= 33).length, v.filter((x) => x > 33 && x <= 66).length, v.filter((x) => x > 66).length] };
  };
  const r2 = (x: number | null | undefined) => (x == null ? null : Math.round(x * 100) / 100);
  const gain = all && rhoCur != null ? all.rho - rhoCur : null;
  const recommend = !!all && rows.length >= 40 && gain != null && gain >= 0.05 && holdout != null && holdout > 0;
  const custom = !!(await getSetting<ReadyWeights>(env, 'ready_weights'));
  return {
    n: rows.length, target: 40, custom,
    current: { w: cur, rho: r2(rhoCur) }, standard: { w: READY_DEFAULT, rho: r2(rhoDef) },
    best: all ? { w: all.w, rho: r2(all.rho) } : null, gain: r2(gain), holdout, recommend,
    dist: all ? { current: await dist(cur), best: await dist(all.w) } : null,
  };
}

// --- semana da prova (04/11): reta final — noites, sono, taper e Prontidão; aparece a partir de 28 dias ---
async function finalStretch(env: Env, today: string, projection: { raceDay?: { formPct: number | null } | null; end?: { formPct: number | null } | null } | null) {
  const days = daysBetween(today, RACE.date);
  if (days > 28 || days < 0) return null;
  const { results: nights } = await env.DB.prepare('SELECT date, sleep_h, nap_h, sleep_start, sleep_end FROM daily_metrics WHERE date BETWEEN ?1 AND ?2 ORDER BY date').bind(addDays(today, -140), today).all<SleepNight>();
  const need = (await sleepBase(env, today)).hours;
  const last7 = nights.filter((n) => n.date > addDays(today, -7) && n.sleep_h != null).map((n) => n.sleep_h as number);
  const loads = await dailyLoads(env, addDays(today, -41), today);
  const sum = (a: { load: number }[]) => a.reduce((x, y) => x + y.load, 0);
  const wk = sum(loads.slice(-7)), prior = [1, 2, 3, 4].map((k) => sum(loads.slice(-7 * (k + 1), -7 * k)));
  const peak = Math.max(...prior, 1), avg4 = prior.reduce((a, b) => a + b, 0) / 4;
  const ready: { date: string; v: number | null }[] = [];
  for (let k = 6; k >= 0; k--) { const d = addDays(today, -k); ready.push({ date: d, v: (await readyOn(env, d)).score }); }
  const fp = projection?.raceDay?.formPct ?? null; // só quando o plano publicado chega até a prova
  return {
    nights: days, // noites até a prova, contando a de hoje
    sleep7: last7.length ? Math.round((last7.reduce((a, b) => a + b, 0) / last7.length) * 100) / 100 : null, sleepBase: need,
    debt: (() => { const v = sleepDebt(nights, need, today); return v == null ? null : Math.round(v * 100) / 100; })(),
    strain7: Math.round(wk), strainAvg4: Math.round(avg4), strainPeak: Math.round(peak),
    vsAvg: avg4 > 1 ? Math.round((wk / avg4 - 1) * 100) : null, vsPeak: Math.round((wk / peak - 1) * 100),
    ready: ready.map((x) => ({ date: x.date, v: x.v == null ? null : Math.round(x.v) })),
    formRace: fp == null ? null : Math.round(fp), formIdeal: [5, 20],
  };
}

// --- relatório da prova (04/11): etapas e transições do dia × plano; dias até REC e HRV voltarem à base ---
async function raceReport(env: Env, req: Request, date: string) {
  const { results: acts } = await env.DB.prepare(`SELECT id, time, type, sport, COALESCE(s_name, name) name, s_desc, min, km, avghr, maxhr, ${STRAIN_SQL} strain FROM activities WHERE date = ?1 ORDER BY time`).bind(date)
    .all<{ id: string; time: string | null; type: string; sport: Sport; name: string | null; min: number; km: number | null; avghr: number | null; maxhr: number | null; strain: number | null }>();
  const multi = acts.find((a) => a.type === 'multi_sport') ?? null;
  const legs = acts.filter((a) => a !== multi && ['natacao', 'bike', 'corrida'].includes(a.sport));
  const pace = (a: (typeof legs)[number]) => {
    if (!a.km || !a.min) return null;
    if (a.sport === 'natacao') { const s = (a.min * 60) / (a.km * 10); return `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')} /100 m`; }
    if (a.sport === 'bike') return `${(a.km / (a.min / 60)).toFixed(1).replace('.', ',')} km/h`;
    const s = (a.min * 60) / a.km; return `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')} /km`;
  };
  // horários com segundos e transições da Garmin (1 chamada por dia de prova, guardada): a tabela só tem HH:MM
  type Det = { at: string; s: Record<string, string>; trans: { s: string; min: number }[] };
  let det = await getSetting<Det>(env, `rr_${date}`);
  if ((!det || (date >= addDays(brtToday(), -3) && Date.now() - Date.parse(det.at) > 6 * 3600e3)) && legs.length && hasKey(env)) {
    try {
      const list = await fetchActivities(env, date, date);
      det = { at: new Date().toISOString(), s: Object.fromEntries(list.filter((x) => x.start_s).map((x) => [x.id, x.start_s as string])),
        trans: list.filter((x) => /transition/i.test(x.type) && x.min != null && x.start_s).map((x) => ({ s: x.start_s as string, min: x.min as number })) };
      await setSetting(env, `rr_${date}`, det);
    } catch { /* fica com HH:MM */ }
  }
  const toSec = (t: string | null | undefined) => (t ? Number(t.slice(0, 2)) * 3600 + Number(t.slice(3, 5)) * 60 + (t.length >= 8 ? Number(t.slice(6, 8)) : 0) : null);
  const startS = (a: (typeof legs)[number]) => toSec(det?.s[a.id] ?? a.time);
  const items: { kind: 'leg' | 'trans'; label: string; min: number; km?: number | null; pace?: string | null; avghr?: number | null; strain?: number | null; id?: string; sport?: Sport }[] = [];
  legs.forEach((a, i) => {
    if (i > 0) {
      const p = legs[i - 1], ps = startS(p), st = startS(a);
      const end = ps == null ? null : ps + p.min * 60;
      // transição registrada pela Garmin entre as duas etapas; senão, o intervalo entre o fim de uma e o início da outra
      const tr = det?.trans.find((t) => { const ts = toSec(t.s)!; return end != null && st != null && ts >= end - 90 && ts <= st + 30; });
      const gap = tr ? tr.min : end != null && st != null ? (st - end) / 60 : null;
      if (gap != null && gap >= 0 && gap <= 30) items.push({ kind: 'trans', label: `T${i}`, min: Math.round(gap * 100) / 100 });
    }
    items.push({ kind: 'leg', label: SPORT_LABEL[a.sport], sport: a.sport, id: a.id, min: Math.round(a.min * 10) / 10, km: a.km, pace: pace(a), avghr: a.avghr, strain: a.strain == null ? null : Math.round(a.strain) });
  });
  const total = multi ? multi.min : (() => { const f = legs[0], l = legs[legs.length - 1]; const fs = f && startS(f), ls = l && startS(l); return fs != null && ls != null ? (ls - fs) / 60 + l.min : items.reduce((a, x) => a + x.min, 0); })();
  let plan: any = null;
  try { const r = await env.ASSETS.fetch(new Request(new URL('/plan/prova.json', req.url))); if (r.ok) plan = await r.json(); } catch {}
  // volta à base: REC ≥ média dos 30 dias antes da prova; HRV ≥ base do próprio dia
  const { results: rd } = await env.DB.prepare('SELECT date, rec, v_hrv, b_hrv FROM rec_daily WHERE date BETWEEN ?1 AND ?2 ORDER BY date').bind(addDays(date, -30), addDays(date, 21)).all<{ date: string; rec: number | null; v_hrv: number | null; b_hrv: number | null }>();
  const pre = rd.filter((x) => x.date < date && x.rec != null).map((x) => x.rec as number);
  const recBase = pre.length ? pre.reduce((a, b) => a + b, 0) / pre.length : null;
  const after = rd.filter((x) => x.date > date);
  const firstOk = (f: (x: (typeof rd)[number]) => boolean) => { const x = after.find(f); return x ? daysBetween(date, x.date) : null; };
  return {
    date, total: Math.round(total * 100) / 100, official: !!multi, items, targets: plan?.pace ?? null,
    recovery: {
      recBase: recBase == null ? null : Math.round(recBase), daysRec: recBase == null ? null : firstOk((x) => x.rec != null && x.rec >= recBase),
      daysHrv: firstOk((x) => x.v_hrv != null && x.b_hrv != null && x.v_hrv >= x.b_hrv), daysSince: Math.max(0, daysBetween(date, brtToday())),
      series: after.slice(0, 14).map((x) => ({ date: x.date, rec: x.rec == null ? null : Math.round(x.rec) })),
    },
  };
}

// --- zonas de treino (04/11, estilo Strava): % do tempo em cada zona de FC no período, por modalidade, × período anterior ---
async function hrZonesCached(env: Env) {
  type Z = Record<string, { floors: number[]; max: number | null }>;
  const c = await getSetting<{ day: string; zones: Z | null }>(env, 'hr_zones');
  if (c && c.day === brtToday()) return c.zones;
  let zones: Z | null = c?.zones ?? null;
  if (hasKey(env)) { try { const z = parseHrZones(await fetchHrZones(env)); if (Object.keys(z).length) zones = z; } catch { /* fica o último conhecido */ } }
  await setSetting(env, 'hr_zones', { day: brtToday(), zones });
  return zones;
}
async function zonesDist(env: Env, sport: string, days: number) {
  const today = brtToday(), from = addDays(today, -(days - 1)), pFrom = addDays(from, -days), pTo = addDays(from, -1);
  const sp = ['corrida', 'bike', 'natacao'].includes(sport) ? sport : null;
  const q = `SELECT SUM(MAX(0, COALESCE(min,0) - (COALESCE(z1,0)+COALESCE(z2,0)+COALESCE(z3,0)+COALESCE(z4,0)+COALESCE(z5,0)))) b,
    SUM(COALESCE(z1,0)) z1, SUM(COALESCE(z2,0)) z2, SUM(COALESCE(z3,0)) z3, SUM(COALESCE(z4,0)) z4, SUM(COALESCE(z5,0)) z5, COUNT(*) n
    FROM activities WHERE date BETWEEN ?1 AND ?2 AND (z1 IS NOT NULL OR z2 IS NOT NULL OR z3 IS NOT NULL OR z4 IS NOT NULL OR z5 IS NOT NULL)
    AND ${sp ? 'sport = ?3' : "sport IN ('corrida','bike','natacao','hyrox')"}`;
  const run = async (a: string, b: string) => {
    const st = env.DB.prepare(q); const r = await (sp ? st.bind(a, b, sp) : st.bind(a, b)).first<Record<string, number | null>>();
    const mins = ['b', 'z1', 'z2', 'z3', 'z4', 'z5'].map((k) => r?.[k] ?? 0), tot = mins.reduce((x, y) => x + y, 0);
    return { mins: mins.map((m) => Math.round(m)), total: Math.round(tot), n: r?.n ?? 0, pct: mins.map((m) => (tot ? Math.round((m / tot) * 1000) / 10 : 0)) };
  };
  const cur = await run(from, today), prev = await run(pFrom, pTo);
  const zones = await hrZonesCached(env);
  const zk = sp ?? 'default', z = zones?.[zk] ?? zones?.default ?? null;
  const ranges = z ? [`< ${z.floors[0]}`, `${z.floors[0]}–${z.floors[1] - 1}`, `${z.floors[1]}–${z.floors[2] - 1}`, `${z.floors[2]}–${z.floors[3] - 1}`, `${z.floors[3]}–${z.floors[4] - 1}`, `≥ ${z.floors[4]}`] : null;
  return { sport: sp ?? 'todas', days, from, to: today, cur, prev, ranges };
}

// --- séries para Corpo e Treino → Evolução (04/11) ---
/** Prontidão de cada dia num intervalo, numa passada só (mesma conta da aba Hoje). */
/** Calorias ativas fora de treino por dia (ativo do dia da Garmin − ativo dos treinos). Só dias com o ativo do dia. */
async function moveKcalBy(env: Env, from: string, to: string) { return memo(`mk:${from}:${to}`, () => moveKcalBy0(env, from, to)); }
async function moveKcalBy0(env: Env, from: string, to: string) {
  const [{ results: dm }, { results: ac }] = await Promise.all([
    env.DB.prepare('SELECT date, kcal_active FROM daily_metrics WHERE date BETWEEN ?1 AND ?2 AND kcal_active IS NOT NULL').bind(from, to).all<{ date: string; kcal_active: number }>(),
    env.DB.prepare('SELECT date, SUM(COALESCE(kcal, 0) - COALESCE(kcal_bmr, 0)) k FROM activities WHERE date BETWEEN ?1 AND ?2 GROUP BY date').bind(from, to).all<{ date: string; k: number }>(),
  ]);
  const a = new Map(ac.map((r) => [r.date, r.k]));
  return new Map(dm.map((r) => [r.date, Math.max(0, r.kcal_active - (a.get(r.date) ?? 0))]));
}

async function readinessSeries(env: Env, from: string, to: string) {
  const loads = await dailyLoads(env, addDays(from, -400), to);
  const li = new Map(loads.map((x, i) => [x.date, i]));
  const { results: recs } = await env.DB.prepare('SELECT date, rec FROM rec_daily WHERE date BETWEEN ?1 AND ?2 ORDER BY date').bind(from, to).all<{ date: string; rec: number | null }>();
  const { results: nights } = await env.DB.prepare('SELECT date, sleep_h, nap_h, sleep_start, sleep_end FROM daily_metrics WHERE date BETWEEN ?1 AND ?2 ORDER BY date').bind(addDays(from, -140), to).all<SleepNight>();
  const need = (await sleepBase(env, brtToday())).hours;
  const debt = new Map<string, number | null>();
  for (let x = addDays(from, -120); x <= to; x = addDays(x, 1)) debt.set(x, sleepDebt(nights, need, x));
  const recBy = new Map(recs.map((r) => [r.date, r.rec]));
  const L = loads.map((x) => x.load); // um vetor só: a Prontidão de cada dia usa até a véspera (sem copiar)
  const out: { date: string; rec: number | null; ready: number | null; strain: number; strainDay: number; sleep: number | null }[] = [];
  const sleepBy = new Map(nights.map((n) => [n.date, n.sleep_h]));
  const move = await moveKcalBy(env, from, to);
  const rf = await readyFlags(env, from, to);
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const i = li.get(d) ?? -1, rec = recBy.get(d) ?? null;
    let ready: number | null = null;
    if (rec != null && i >= 0) {
      const dh: number[] = []; for (let x = addDays(d, -120); x < d; x = addDays(x, 1)) { const v = debt.get(x); if (v != null) dh.push(v); }
      ready = readiness(rec, L, debt.get(d) ?? null, dh, undefined, i - 1, rf.get(d)).score;
    }
    const tr = i >= 0 ? loads[i].load : 0;
    out.push({ date: d, rec: rec == null ? null : Math.round(rec), ready: ready == null ? null : Math.round(ready), strain: Math.round(tr), strainDay: Math.round(dayLoad(tr, move.get(d), ready) * 10) / 10, sleep: sleepBy.get(d) ?? null });
  }
  return out;
}

/** Calendário do mês: Strain e modalidades por dia, Prontidão e REC. */
async function monthPayload(env: Env, ym: string) {
  const from = `${ym}-01`, last = new Date(Date.UTC(Number(ym.slice(0, 4)), Number(ym.slice(5)), 0)).toISOString().slice(0, 10);
  const today = brtToday(), to = last > today ? today : last;
  const { results: acts } = await env.DB.prepare(`SELECT date, sport, min, ${STRAIN_SQL} strain FROM activities WHERE date BETWEEN ?1 AND ?2 ORDER BY time`).bind(from, last).all<{ date: string; sport: Sport; min: number | null; strain: number | null }>();
  const series = to >= from ? await readinessSeries(env, from, to) : [];
  const sb = new Map(series.map((x) => [x.date, x]));
  const days = [];
  for (let d = from; d <= last; d = addDays(d, 1)) {
    const a = acts.filter((x) => x.date === d);
    const s = sb.get(d);
    days.push({ date: d, future: d > today, strain: Math.round(a.reduce((x, y) => x + (y.strain ?? 0), 0)), min: Math.round(a.reduce((x, y) => x + (y.min ?? 0), 0)),
      sports: [...new Set(a.map((x) => x.sport))], rec: s?.rec ?? null, ready: s?.ready ?? null });
  }
  const done = days.filter((x) => !x.future);
  return { ym, days, total: { strain: done.reduce((a, x) => a + x.strain, 0), hours: Math.round(done.reduce((a, x) => a + x.min, 0) / 6) / 10, days: done.filter((x) => x.strain > 0).length } };
}

/** Noite em detalhe: fases, FC, horários e comparação com as 14 noites anteriores. */
async function sleepPayload(env: Env, date: string) {
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS sleep_stages (date TEXT PRIMARY KEY, body TEXT NOT NULL)').run();
  const st = await env.DB.prepare('SELECT body FROM sleep_stages WHERE date = ?1').bind(date).first<{ body: string }>();
  const m = await env.DB.prepare('SELECT sleep_h, sleep_score, sleep_start, sleep_end, nap_h, resp FROM daily_metrics WHERE date = ?1').bind(date).first<Record<string, any>>();
  const r = await env.DB.prepare('SELECT v_hrv, b_hrv, v_rhr, b_rhr FROM rec_daily WHERE date = ?1').bind(date).first<Record<string, number | null>>();
  const { results: prev } = await env.DB.prepare('SELECT d.date, d.sleep_h, s.body FROM daily_metrics d LEFT JOIN sleep_stages s ON s.date = d.date WHERE d.date BETWEEN ?1 AND ?2 AND d.sleep_h IS NOT NULL').bind(addDays(date, -14), addDays(date, -1)).all<{ date: string; sleep_h: number; body: string | null }>();
  const mean = (x: number[]) => (x.length ? x.reduce((a, b) => a + b, 0) / x.length : null);
  const stg = prev.map((p) => (p.body ? JSON.parse(p.body) : null)).filter(Boolean);
  const avgStage = (k: string) => { const v = stg.map((x: any) => x[k]).filter((y: any) => typeof y === 'number'); return v.length >= 3 ? Math.round(mean(v)!) : null; };
  return {
    date, need: (await sleepBase(env, brtToday())).hours,
    night: m ? { h: m.sleep_h, score: m.sleep_score, start: m.sleep_start, end: m.sleep_end, nap: m.nap_h, resp: m.resp } : null,
    stages: st ? JSON.parse(st.body) : null,
    hrv: r ? { v: r.v_hrv, base: r.b_hrv } : null, rhr: r ? { v: r.v_rhr, base: r.b_rhr } : null,
    avg14: { h: mean(prev.map((p) => p.sleep_h)), deep: avgStage('deep'), light: avgStage('light'), rem: avgStage('rem'), awake: avgStage('awake'), n: prev.length },
  };
}

// --- relatório para o chat de treino (04/11): Markdown com o estado do corpo e da carga, publicado no GitHub ---
// Arquivos: relatorio/ultimo.md (sempre o mais recente) e relatorio/AAAA-MM-DD.md (histórico). Sai sozinho quando a
// noite chega e de novo às 20 h (com o treino do dia). Só números e fatos; quem decide o treino é o chat de treino.
const fx = (v: number | null | undefined, d = 0) => (v == null ? '–' : (Math.round(v * 10 ** d) / 10 ** d).toString().replace('.', ','));
const hmx = (h: number | null | undefined) => { if (h == null) return '–'; const m = Math.round(h * 60); return `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}`; };
const sgn = (v: number | null | undefined) => (v == null ? '–' : `${v > 0 ? '+' : ''}${fx(v)}`);
async function coachReport(env: Env, req: Request) {
  const today = brtToday(), from = addDays(today, -13);
  const d = await todayPayload(env, today, req);
  const li = await loadInsightsPayload(env).catch(() => null);
  const st31 = await stress31Payload(env).catch(() => null);
  const series = await readinessSeries(env, from, today);
  const { results: rd } = await env.DB.prepare('SELECT date, v_hrv, b_hrv, v_rhr, b_rhr FROM rec_daily WHERE date BETWEEN ?1 AND ?2').bind(from, today).all<{ date: string } & Record<string, any>>();
  const { results: dm } = await env.DB.prepare('SELECT date, sleep_h, hrv, rhr FROM daily_metrics WHERE date BETWEEN ?1 AND ?2').bind(from, today).all<{ date: string } & Record<string, any>>();
  const { results: acts } = await env.DB.prepare(`SELECT date, sport, min, rpe, ${STRAIN_SQL} strain FROM activities WHERE date BETWEEN ?1 AND ?2 ORDER BY date, time`).bind(from, today).all<Record<string, any>>();
  const { results: feels } = await env.DB.prepare('SELECT date, value FROM feel_notes WHERE date BETWEEN ?1 AND ?2').bind(from, today).all<{ date: string; value: number }>();
  const { results: tags } = await env.DB.prepare('SELECT date, tag FROM habit_tags WHERE date BETWEEN ?1 AND ?2').bind(from, today).all<{ date: string; tag: string }>();
  const wk = await weekPayload(env, req, 0);
  const lbl = new Map<string, string>(HABITS.map((h) => [h.key, h.label]));
  const by = <T extends { date: string }>(xs: T[]) => new Map(xs.map((x) => [x.date, x]));
  const rdB = by(rd), dmB = by(dm), fB = by(feels);
  const r = d.ready, L: string[] = [];
  const sig = (k: string) => d.contributors?.find((c: any) => c.key === k);
  const season = await seasonPayload(env, req).then((x) => x.season).catch(() => null);
  const ph = season?.current ? season.phases[season.current.index] : null, phWk = season?.weeks.find((w) => w.monday === mondayOf(today));
  L.push(`# REC · relatório para o treinador · ${today}`, '');
  L.push(`Gerado ${new Date(Date.now() - 3 * 3600e3).toISOString().slice(11, 16)} (Brasília).${ph ? ` Fase: ${ph.nome !== ph.tipo ? ph.nome : PHASE_NAME[ph.tipo]} (${PHASE_NAME[ph.tipo]}), semana ${season!.current!.week} de ${season!.current!.of}${ph.band ? `; carga esperada por semana ${ph.band[0]}–${ph.band[1]}, feita nesta semana ${phWk?.strain ?? 0}` : ''}.` : ''}${season?.race && season.race.days >= 0 ? ` Prova-alvo: ${season.race.name} em ${season.race.days} dias.` : ''}`, '');
  const ills = await illList(env, addDays(today, -365)).catch(() => []);
  if (ills.length) L.push(`**Doença:** ${ills.map((x) => `${x.end ? '' : 'DOENTE AGORA, '}${x.start.slice(8)}/${x.start.slice(5, 7)}${x.end ? `–${x.end.slice(8)}/${x.end.slice(5, 7)}` : ' até hoje'} (${x.days} ${x.days === 1 ? 'dia' : 'dias'})${x.note ? `: ${x.note}` : ''}`).join(' · ')}. Dias doentes aparecem como "Doente" no diário; não compare carga e sinais desses dias com os normais.`, '');
  // 14/12: o que o Luca mudou no plano pelo app (decisão dele: manter, e ajustar o resto da semana em volta)
  const { results: mv } = await env.DB.prepare("SELECT at, kind, from_date, to_date, title, reason FROM plan_moves WHERE undone = 0 AND at >= ?1 ORDER BY id").bind(addDays(today, -7)).all<{ at: string; kind: string; from_date: string; to_date: string | null; title: string; reason: string | null }>().catch(() => ({ results: [] as never[] }));
  if (mv.length) {
    const dm = (d: string) => `${d.slice(8)}/${d.slice(5, 7)}`;
    L.push(`**Mudanças que o Luca fez no plano (7 dias; manter e ajustar o resto em volta):** ${mv.map((m) => `${m.title}: ${m.kind === 'skip' ? `pulado (${dm(m.from_date)})` : m.kind === 'unskip' ? `voltou (${dm(m.from_date)})` : m.kind === 'swap' ? `trocado ${dm(m.from_date)} ↔ ${dm(m.to_date!)}` : `${dm(m.from_date)} → ${dm(m.to_date!)}`}${m.reason ? ` (${m.reason})` : ''}`).join(' · ')}.`, '');
  }
  // 14/12: comentários do Luca para o treinador (por treino, por dia e da semana)
  {
    const { results: cn } = await env.DB.prepare('SELECT key, date, title, text FROM coach_notes WHERE date >= ?1 OR at >= ?1 ORDER BY date, key').bind(addDays(today, -7)).all<{ key: string; date: string; title: string | null; text: string }>().catch(() => ({ results: [] as never[] }));
    if (cn.length) {
      const rep = await coachReplies(env, req);
      const wd = (x: string) => `${new Date(x + 'T12:00:00Z').toLocaleDateString('pt-BR', { weekday: 'short', timeZone: 'UTC' }).replace('.', '')} ${x.slice(8)}/${x.slice(5, 7)}`;
      L.push('**Comentários do Luca (7 dias; leia antes de decidir):**');
      for (const c of cn) L.push(`- ${c.key.startsWith('week:') ? `semana de ${c.date.slice(8)}/${c.date.slice(5, 7)}` : wd(c.date)}${c.title ? ` · ${c.title}` : ''}: ${c.text.replace(/\s*\n\s*/g, ' / ')} [${rep[c.key] ? 'respondido' : `responder: ${c.key}`}]`);
      L.push('');
    }
  }
  L.push('## Hoje (manhã)', '');
  L.push(`- **Prontidão:** ${r?.score == null ? '– (noite ainda não chegou' + (d.readyPrev != null ? `; ontem ${Math.round(d.readyPrev)}%` : '') + ')' : `${Math.round(r.score)}%`}${r?.cap ? ` — ${r.cap}` : ''}`);
  if (r?.parts) for (const p of r.parts) L.push(`  - ${p.label}: ${p.detail}${p.z != null ? ` (z ${sgn(Math.round(p.z * 10) / 10)})` : ''}`);
  L.push(`- **REC:** ${d.rec ?? '–'}${d.day?.trend ? ` (${d.day.trend.txt})` : ''}`);
  for (const k of ['hrv', 'rhr', 'sleep', 'resp', 'stress']) { const c = sig(k); if (c) L.push(`  - ${k === 'hrv' ? 'HRV da noite' : c.label}: ${c.value ?? '–'}${c.base != null ? ` (base ${c.base})` : ''}${k === 'hrv' && d.hrvTrend ? `; média de 7 noites ${d.hrvTrend.mean7} (${d.hrvTrend.label})` : ''}`); }
  L.push(`- **Sono:** ${hmx(d.sleep?.night?.hours)} (base ${hmx(d.sleep?.personalNeed)}); dívida 14 dias ${hmx(d.sleep?.debt)}${d.sleep?.regularityScore != null ? `; regularidade ${d.sleep.regularityScore}/100` : ''}`);
  L.push(`- **Carga:** Fitness ${fx(d.load?.fitness)}, Fadiga ${fx(d.load?.fatigue)}, Forma ${sgn(d.load?.formPct)}% (${d.load?.zone?.label ?? '–'}); Strain hoje até agora ${fs21(d.load?.strainDay ?? d.load?.strain ?? 0)} de 21 (carga dos treinos ${Math.round(d.load?.strain ?? 0)}${d.load?.move?.kcal != null ? `, movimento fora de treino ${d.load.move.kcal} kcal` : ''})${d.day?.target ? `; meta do dia Strain ${fs21(d.day.target.targetDay ?? d.day.target.target)} (carga ${Math.round(d.day.target.target)})` : ''}`);
  if (li?.status) L.push(`- **Status de treino:** ${li.status.label} — ${li.status.txt}${li.status.hrv ? ` (HRV 7 noites: ${li.status.hrv})` : ''}`);
  if (st31) L.push(`- **Estresse acumulado 31 dias:** ${st31.label ?? '–'}`);
  for (const a of d.alerts ?? []) L.push(`- **Alerta:** ${a.text}`);
  if (d.feel != null) L.push(`- **Como me sinto hoje:** ${d.feel}/10`);
  // dor (01/12): últimos 7 dias
  {
    const P = (d as any).pain?.recent ?? [];
    const SP: Record<string, string> = { corrida: 'corrida', bike: 'bike', natacao: 'natação', outra: 'outra' };
    if (P.length) {
      const strange = P.filter((x: any) => x.kind === 'estranha');
      L.push(`- **Dor (7 dias):** ${P.map((x: any) => `${x.date.slice(8)}/${x.date.slice(5, 7)} ${x.kind === 'estranha' ? 'estranha' : 'muscular'}${x.sport ? ` (${SP[x.sport]})` : ''}${x.level === 2 ? ', forte' : ', leve'}`).join('; ')}${strange.length ? `. Dor estranha marcada em ${strange.length} ${strange.length === 1 ? 'dia' : 'dias'}${strange.some((x: any) => x.date === today) ? ', inclusive hoje' : ''}.` : ''}`);
    } else L.push('- **Dor (7 dias):** nenhuma marcada.');
  }
  // análises: limiar, depois da bike, durabilidade (01/12)
  try {
    const ra = await runAnalysis(env);
    const thr = ['corrida', 'bike'].map((sp) => ra.thresholds.find((t: any) => t.sport === sp)).filter(Boolean) as any[];
    if (thr.length) L.push(`- **Limiar:** ${thr.map((t) => `${t.sport === 'corrida' ? 'corrida' : 'bike'} FC ${t.lthr}${t.pace ? `, ${Math.floor(t.pace / 60)}:${String(Math.round(t.pace % 60)).padStart(2, '0')}/km` : ''} (teste de ${t.date})`).join('; ')}`);
    const bk = ra.bricks.slice(-3) as any[];
    if (bk.length) L.push(`- **Corrida depois da bike (últimas):** ${bk.map((b) => `${b.date.slice(8)}/${b.date.slice(5, 7)} ${b.cost > 0 ? '+' : ''}${fx(b.cost, 1)}% de eficiência vs descansado`).join('; ')}`);
    const du = ra.durability.slice(-3) as any[];
    if (du.length) L.push(`- **Durabilidade (treinos ≥ 90 min):** ${du.map((v) => `${v.date.slice(8)}/${v.date.slice(5, 7)} ${v.sport} FC ${v.hrA}→${v.hrB}, eficiência ${v.decoup > 0 ? '−' : '+'}${fx(Math.abs(v.decoup), 1)}%`).join('; ')}`);
  } catch { /* sem análises */ }
  const rv = await getSetting<{ last: string }>(env, 'coach_review');
  L.push(`- **Revisão de 3 dias:** ${rv?.last ? `última em ${rv.last}${daysBetween(rv.last, today) >= 3 ? ' — está na hora de revisar' : `; próxima em ${addDays(rv.last, 3)}`}` : 'ainda não feita — está na hora de revisar'}`);
  if (d.experiment) L.push(`- **Experimento em andamento:** ${d.experiment.mode === 'evitar' ? 'evitar' : 'fazer'} "${d.experiment.label}", dia ${d.experiment.day} de ${d.experiment.days} (não mudar a rotina de treino por causa dele)`);
  // nutrição (01/12): saldo dos últimos 7 dias registrados, objetivo e peso
  try {
    const nu = await nutritionPayload(env, today, req);
    const P = nu.plan as any;
    if (P?.paused) L.push(`- **Nutrição:** pausa (day off/férias) até ${P.pause?.until ?? '–'}; sem contagem.`);
    else if (nu.weekAvg != null || nu.weight?.last) L.push(`- **Nutrição:** objetivo ${P?.goal?.mode ?? '–'}${P?.goal?.delta ? ` (${P.goal.delta > 0 ? '+' : ''}${P.goal.delta} kcal/dia)` : ''}; saldo médio dos últimos dias registrados ${nu.weekAvg != null ? `${nu.weekAvg > 0 ? '+' : ''}${nu.weekAvg} kcal/dia` : '–'}${nu.weight?.last ? `; peso ${fx(nu.weight.last.kg, 1)} kg (${nu.weight.last.date})${nu.weight.change4w != null ? `, ${nu.weight.change4w > 0 ? '+' : ''}${fx(nu.weight.change4w, 1)} kg em ~4 semanas` : ''}` : ''}`);
  } catch { /* sem nutrição */ }
  L.push('');
  L.push('## Últimos 14 dias', '');
  L.push('| Dia | Pront. | REC | HRV (base) | FC rep. (base) | Sono | Strain (carga) | Treinos | Sinto | Diário |');
  L.push('|---|---|---|---|---|---|---|---|---|---|');
  for (const x of [...series].reverse()) {
    const q = rdB.get(x.date), m = dmB.get(x.date), a = acts.filter((y) => y.date === x.date);
    const wd = new Date(x.date + 'T12:00:00Z').toLocaleDateString('pt-BR', { weekday: 'short', timeZone: 'UTC' }).replace('.', '');
    L.push(`| ${wd} ${x.date.slice(8)}/${x.date.slice(5, 7)} | ${x.ready ?? '–'} | ${x.rec ?? '–'} | ${fx(q?.v_hrv ?? m?.hrv)} (${fx(q?.b_hrv)}) | ${fx(q?.v_rhr ?? m?.rhr)} (${fx(q?.b_rhr, 1)}) | ${hmx(m?.sleep_h)} | ${x.strainDay || x.strain ? `${fs21(x.strainDay ?? x.strain)} (${Math.round(x.strain)})` : '0'} | ${a.map((y) => `${SPORT_LABEL[y.sport as Sport]} ${Math.round(y.min ?? 0)}′${y.strain != null ? ` Strain ${fs21(y.strain)}` : ''}${y.rpe ? ` RPE ${y.rpe}` : ''}`).join(', ') || '–'} | ${fB.get(x.date)?.value ?? '–'} | ${tags.filter((t) => t.date === x.date).map((t) => lbl.get(t.tag) ?? t.tag).join(', ') || '–'} |`);
  }
  L.push('');
  L.push(`## Semana atual (${wk.monday} a ${wk.sunday})`, '');
  L.push(`Carga ${wk.summary.strain}${wk.summary.plannedStrain != null ? ` de ${wk.summary.plannedStrain} prevista` : ''}; ${fx(wk.summary.doneHours, 1)} h${wk.summary.plannedHours != null ? ` de ${fx(wk.summary.plannedHours, 1)} h` : ''}${wk.summary.dist ? `; intensidade leve ${wk.summary.dist.low}% · média ${wk.summary.dist.mid}% · alta ${wk.summary.dist.high}%` : ''}${wk.plan?.fase ? `. Fase: ${wk.plan.fase}` : ''}`, '');
  const ST: Record<string, string> = { feito: 'feito', parcial: 'parcial', nao_feito: 'não feito', previsto: 'previsto' };
  for (const day of wk.days) {
    const items = [...day.planned.map((p: any) => `${p.titulo || p.label}${p.minutos ? ` ${p.minutos}′` : ''}: ${ST[p.status]}${p.doneStrain != null ? ` (Strain ${fs21(p.doneStrain)}${p.plannedStrain != null ? ` de ${fs21(p.plannedStrain)} previsto` : ''})` : p.plannedStrain != null ? ` (Strain previsto ${fs21(p.plannedStrain)})` : ''}`),
      ...day.executed.filter((e: any) => !e.matched).map((e: any) => `${e.label} ${Math.round(e.min ?? 0)}′ fora do plano (Strain ${fs21(e.strain)})`)];
    if (items.length) L.push(`- ${day.date.slice(8)}/${day.date.slice(5, 7)}: ${items.join('; ')}`);
  }
  // 24/12: como os treinos chegaram ao Intervals/relógio e o que ajustar na escrita do plano
  try {
    const st = icuOn(env) ? await getSetting<IcuState>(env, 'icu_state') : null, ses = st ? await icuSessions(env, req) : [];
    if (st && ses.length) {
      L.push('', '## Treinos no relógio (próximos 7 dias)', '');
      if (st.error) L.push(`- **Erro no último envio:** ${st.error}`);
      L.push(`FC de limiar no Intervals: corrida ${st.lthr?.corrida ?? '–'}, bike ${st.lthr?.bike ?? '–'}.`, '');
      for (const x of ses) { const c = st.check?.[`rec-${x.date}-${x.idx}`], e = convert(x, c?.fb ? {} : st.lthr, !!c?.fb);
        L.push(`- ${x.date.slice(8)}/${x.date.slice(5, 7)} · ${x.titulo ?? x.sport}: ${c?.ok === true ? `conferido${c.fb ? ' (enviado por zonas)' : ''}` : c?.ok === false ? `COM PROBLEMA (${c.bad.slice(0, 3).join('; ')})` : 'enviado, sem conferência'} · ${e.event.description.split('\n').filter(Boolean).join(' | ')}`); }
    }
    const av: string[] = [];
    for (const m of [mondayOf(today), addDays(mondayOf(today), 7)]) { const p = await readPlan(env, req, m); if (p) av.push(...checkPlan(p as Parameters<typeof checkPlan>[0], today, st?.lthr).map((a) => (a.startsWith('"notas"') ? `semana de ${m.slice(8)}/${m.slice(5, 7)}: ${a}` : a))); }
    if (av.length) L.push('', '## Avisos do plano (corrija na próxima vez que publicar)', '', ...av.map((a) => `- ${a}`));
  } catch { /* sem relógio */ }
  // 21/12: academia — o que ele marcou como feito e a carga de cada exercício (14 dias)
  try {
    const { results: gl } = await env.DB.prepare('SELECT date, name, done, kg FROM gym_log WHERE date BETWEEN ?1 AND ?2 AND (done = 1 OR kg IS NOT NULL) ORDER BY date, rowid').bind(addDays(today, -13), today).all<{ date: string; name: string; done: number; kg: number | null }>();
    if (gl.length) {
      L.push('', '## Academia (14 dias, marcado pelo Luca)', '');
      const days = [...new Set(gl.map((r) => r.date))];
      for (const d of days) L.push(`- **${d.slice(8)}/${d.slice(5, 7)}:** ${gl.filter((r) => r.date === d).map((r) => `${r.name}${r.kg != null ? ` ${String(r.kg).replace('.', ',')} kg` : ''}${r.done ? '' : ' (não feito)'}`).join('; ')}.`);
    }
  } catch { /* sem academia */ }

  // 16/12: alimentação para o treinador (ele passa a cuidar da dieta): comido × gasto da Garmin, macros e peso, 14 dias
  try {
    const n0 = addDays(today, -13);
    const [ins, outs, nu] = await Promise.all([
      env.DB.prepare('SELECT date, SUM(kcal) kcal, SUM(p) p, SUM(c) c, SUM(g) g, COUNT(*) n FROM meals WHERE date BETWEEN ?1 AND ?2 GROUP BY date').bind(n0, today).all<{ date: string; kcal: number; p: number | null; c: number | null; g: number | null; n: number }>(),
      env.DB.prepare('SELECT date, kcal_total FROM daily_metrics WHERE date BETWEEN ?1 AND ?2').bind(n0, today).all<{ date: string; kcal_total: number | null }>(),
      nutritionPayload(env, today, req),
    ]);
    const inBy = new Map(ins.results.map((r) => [r.date, r])), outBy = new Map(outs.results.map((r) => [r.date, r.kcal_total]));
    const paused = await pausedDays(env);
    const kg = nu.weight?.last?.kg ?? null;
    const gk = (g: number | null | undefined) => (g == null || !kg ? '–' : (Math.round((g / kg) * 10) / 10).toFixed(1).replace('.', ','));
    const rows: string[] = []; const bals: number[] = [];
    for (let d = n0; d <= today; d = addDays(d, 1)) {
      const i = inBy.get(d), o = outBy.get(d) ?? null, part = d === today;
      if (!i && o == null) continue;
      // hoje o gasto da Garmin ainda está pela metade: mostra o previsto do dia e não calcula saldo
      const bal = i && o != null && !part ? Math.round(i.kcal - o) : null;
      const oTxt = part ? (nu.plan?.projected != null ? `~${Math.round(nu.plan.projected)} previsto` : '–') : o == null ? '–' : String(Math.round(o));
      if (bal != null && !part && !paused(d)) bals.push(bal);
      rows.push(`| ${d.slice(8)}/${d.slice(5, 7)}${part ? ' (até agora)' : ''}${paused(d) ? ' (pausa)' : ''} | ${i ? Math.round(i.kcal) : 'sem registro'} | ${oTxt} | ${bal == null ? '–' : (bal > 0 ? '+' : '') + bal} | ${i?.p == null ? '–' : `${Math.round(i.p)} (${gk(i.p)})`} | ${i?.c == null ? '–' : `${Math.round(i.c)} (${gk(i.c)})`} | ${i?.g == null ? '–' : Math.round(i.g)} |`);
    }
    const eaten = [...inBy.values()].some((r) => r.kcal > 0), burn = [...outBy.entries()].filter(([d, v]) => d < today && v != null).map(([, v]) => v as number);
    if (rows.length && !eaten) L.push('', '## Alimentação (14 dias)', '', `Sem refeição registrada. Gasto médio da Garmin: ${burn.length ? Math.round(burn.reduce((a, b) => a + b, 0) / burn.length) : '–'} kcal por dia.${nu.weight?.last ? ` Peso: ${String(nu.weight.last.kg).replace('.', ',')} kg em ${nu.weight.last.date.slice(8)}/${nu.weight.last.date.slice(5, 7)}.` : ''}`);
    else if (rows.length) {
      const g = nu.plan?.goal, mac = nu.plan?.macros;
      L.push('', '## Alimentação (14 dias)', '');
      L.push('Comido = o que o Luca registra no app (pode faltar refeição em dia sem registro completo). Gasto = total da Garmin (metabolismo basal + ativo, com os treinos). Saldo negativo = déficit. Entre parênteses, g/kg.', '');
      L.push('| Dia | Comido (kcal) | Gasto (kcal) | Saldo | Proteína g | Carbo g | Gordura g |', '|---|---|---|---|---|---|---|', ...rows, '');
      const avg = bals.length >= 3 ? Math.round(bals.reduce((a, b) => a + b, 0) / bals.length) : null;
      L.push(`- **Saldo médio** (dias completos com registro, sem pausa): ${avg == null ? 'poucos dias' : `${avg > 0 ? '+' : ''}${avg} kcal/dia em ${bals.length} dias`}.`);
      if (g) L.push(`- **Meta no app:** ${g.mode === 'deficit' ? 'déficit' : g.mode === 'superavit' ? 'superávit' : 'manter'}${g.delta ? ` (${g.delta > 0 ? '+' : ''}${g.delta} kcal/dia sobre o gasto previsto)` : ''}${nu.plan?.target != null ? `; hoje ${nu.plan.target} kcal` : ''}${mac ? `; macros ${mac.p} g proteína (${mac.pPerKg.toFixed(1).replace('.', ',')} g/kg), ${mac.c ?? '–'} g carbo, ${mac.g} g gordura` : ''}.`);
      if (nu.weight?.last) L.push(`- **Peso:** ${String(nu.weight.last.kg).replace('.', ',')} kg em ${nu.weight.last.date.slice(8)}/${nu.weight.last.date.slice(5, 7)}${nu.weight.change4w != null ? `; ${nu.weight.change4w > 0 ? '+' : ''}${String(nu.weight.change4w).replace('.', ',')} kg em ~4 semanas` : ''}.`);
    }
  } catch { /* sem dados de nutrição */ }

  L.push('', '---', 'Prontidão = REC (55%) + carga de 7 dias × média de 4 semanas (20%) + treino de ontem (10%) + dívida de sono (15%), tudo contra o normal do Luca; fixa desde a manhã. REC = HRV, FC de repouso, sono, respiração e estresse do dia anterior contra as bases. **Escala nova desde 25/12:** só a conversão para 0–100 mudou (sinais, pesos e bases iguais) e o histórico deste relatório já está nela; uma noite normal do Luca dá cerca de 66 (antes 50), 50 de antes = 66, 33 = 52, 20 = 39, 67 = 80. Não compare com números de relatórios de antes de 25/12. Carga = minutos × FC média em escala exponencial, na régua do Relative Effort do Strava (carga 50 ≈ Relative Effort 50); soma por dia e por semana e alimenta Fitness (média de 42 dias) e Fadiga (7 dias). Strain (desde 01/12) = a carga numa escala de 0 a 21, como a do Whoop: 21 × (1 − e^(−carga/64,6)). O Strain do DIA soma o movimento fora de treino (0,025 de carga por kcal ativa) e pesa pelo estado da manhã: × (1 + 0,5 × (50 − Prontidão na escala antiga)/50), entre 0,8 e 1,5; o de cada treino é só o treino. Até 9 leve, 10–13 moderado, 14–17 alto, 18–21 máximo; dia típico de treino ≈ 8, longão de 3 h ≈ 17, 70.3 ≈ 21. Strain não soma; para semana use a carga. No plano, o campo `esforco` continua na escala de carga.');
  return L.join('\n') + '\n';
}
async function ghPut(env: Env, path: string, text: string, msg: string) {
  const repo = env.GITHUB_REPO || 'lucaverdade/REC-app', branch = env.GITHUB_BRANCH || 'main', base = env.GITHUB_API || 'https://api.github.com';
  const h = { authorization: `Bearer ${env.GITHUB_TOKEN}`, accept: 'application/vnd.github+json', 'user-agent': 'rec-app', 'content-type': 'application/json' };
  const cur = await fetch(`${base}/repos/${repo}/contents/${path}?ref=${branch}`, { headers: h });
  const sha = cur.ok ? ((await cur.json()) as { sha?: string }).sha : undefined;
  const bytes = new TextEncoder().encode(text); let bin = ''; for (const b of bytes) bin += String.fromCharCode(b);
  const r = await fetch(`${base}/repos/${repo}/contents/${path}`, { method: 'PUT', headers: h, body: JSON.stringify({ message: msg, content: btoa(bin), branch, ...(sha ? { sha } : {}) }) });
  if (!r.ok) throw new Error(`GitHub ${r.status}`); // sem detalhes: nunca registrar token nem resposta
}
async function ghGet(env: Env, path: string): Promise<string | null> {
  const repo = env.GITHUB_REPO || 'lucaverdade/REC-app', branch = env.GITHUB_BRANCH || 'main', base = env.GITHUB_API || 'https://api.github.com';
  const h = { authorization: `Bearer ${env.GITHUB_TOKEN}`, accept: 'application/vnd.github.raw+json', 'user-agent': 'rec-app' };
  const r = await fetch(`${base}/repos/${repo}/contents/${path}?ref=${branch}`, { headers: h });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`GitHub ${r.status}`);
  return await r.text();
}

// --- mover, trocar e pular treinos do plano (14/12) ---
const STRONG = (x: PlanSession) => !!x.chave || (x.minutos ?? 0) >= 90 || /Z[45]/.test(x.zona ?? '');
async function coachReplies(env: Env, req: Request): Promise<Record<string, { texto: string; data?: string }>> {
  try { const r = await env.ASSETS.fetch(new Request(new URL('/plan/respostas.json', req.url))); if (!r.ok) return {};
    const o = (await r.json()) as Record<string, { texto?: string; data?: string } | string>;
    return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === 'string' ? { texto: v } : { texto: String(v?.texto ?? ''), data: v?.data }]).filter(([, v]) => (v as { texto: string }).texto));
  } catch { return {}; }
}
async function planEdit(env: Env, req: Request, b: { action?: string; date?: string; idx?: number; to?: string; toIdx?: number; reason?: string }) {
  if (!env.GITHUB_TOKEN) return { ok: false, error: 'sem_token' };
  const today = brtToday();
  if (b.action === 'undo') {
    const m = await env.DB.prepare('SELECT id, before, after FROM plan_moves WHERE undone = 0 ORDER BY id DESC LIMIT 1').first<{ id: number; before: string; after: string }>();
    if (!m) return { ok: false, error: 'nada_para_desfazer' };
    const before = JSON.parse(m.before) as Record<string, string>, after = JSON.parse(m.after) as Record<string, string>;
    for (const wk of Object.keys(before)) { const cur = await ghGet(env, `web/plan/${wk}.json`); if (cur !== after[wk]) return { ok: false, error: 'plano_mudou' }; }
    for (const [wk, txt] of Object.entries(before)) { await ghPut(env, `web/plan/${wk}.json`, txt, 'Desfeito no app: volta o plano de antes'); await env.DB.prepare('INSERT OR REPLACE INTO plan_override (week, json, at) VALUES (?1, ?2, ?3)').bind(wk, txt, new Date().toISOString()).run(); }
    await env.DB.prepare('UPDATE plan_moves SET undone = 1 WHERE id = ?1').bind(m.id).run();
    await icuSync(env, req, true).catch(() => null); // 24/12: o relógio também volta
    return { ok: true };
  }
  if (!isDate(b.date ?? null) || typeof b.idx !== 'number') return { ok: false, error: 'pedido_invalido' };
  const from = b.date!, to = isDate(b.to ?? null) ? b.to! : null;
  if (from < today && b.action !== 'unskip') return { ok: false, error: 'dia_passado' };
  if (to && (to < today || daysBetween(today, to) > 21)) return { ok: false, error: 'dia_fora' };
  const weeks = [...new Set([mondayOf(from), ...(to ? [mondayOf(to)] : [])])];
  const before: Record<string, string> = {}, plans: Record<string, Plan> = {};
  for (const wk of weeks) {
    const txt = await ghGet(env, `web/plan/${wk}.json`);
    before[wk] = txt ?? '';
    plans[wk] = txt ? (JSON.parse(txt) as Plan) : { semana: wk, dias: {} };
    plans[wk].dias ??= {};
  }
  const P = (d: string) => plans[mondayOf(d)].dias!;
  const src = P(from)[from] ?? [], ses = src[b.idx];
  if (!ses) return { ok: false, error: 'treino_nao_encontrado' };
  const name = ses.titulo || SPORT_LABEL[normSport(ses.modalidade)] || 'treino';
  const dm = (d: string) => `${['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'][new Date(d + 'T12:00:00Z').getUTCDay()]} ${d.slice(8)}/${d.slice(5, 7)}`;
  let msg = '';
  if (b.action === 'skip' || b.action === 'unskip') {
    if (b.action === 'skip') (ses as { pulado?: boolean }).pulado = true; else delete (ses as { pulado?: boolean }).pulado;
    msg = `${b.action === 'skip' ? 'Pulado' : 'Voltou'} no app: ${name} de ${dm(from)}`;
  } else if (b.action === 'planb') {
    // 24/12: troca a sessão pelo plano B do treinador; a original fica guardada como plano B, para poder voltar
    const pb = ses.planoB; if (!pb?.modalidade) return { ok: false, error: 'sem_plano_b' };
    const { planoB: _x, ...orig } = ses, { se: _s, ...novo } = pb;
    src[b.idx] = { ...novo, planoB: { ...orig, se: 'original' } };
    msg = `Plano B no app: ${name} → ${pb.titulo || SPORT_LABEL[normSport(pb.modalidade)]} em ${dm(from)}`;
  } else if (b.action === 'swap' && to && typeof b.toIdx === 'number') {
    const dst = P(to)[to] ?? [], other = dst[b.toIdx];
    if (!other) return { ok: false, error: 'treino_nao_encontrado' };
    src[b.idx] = other; dst[b.toIdx] = ses; P(to)[to] = dst;
    msg = `Trocado no app: ${name} (${dm(from)}) ↔ ${other.titulo || 'treino'} (${dm(to)})`;
  } else if (to && to !== from) {
    src.splice(b.idx, 1); if (!src.length) delete P(from)[from]; else P(from)[from] = src;
    (P(to)[to] ??= []).push(ses);
    msg = `Treino movido no app: ${name} de ${dm(from)} para ${dm(to)}`;
  } else return { ok: false, error: 'pedido_invalido' };
  const reason = (b.reason ?? '').trim().slice(0, 120);
  if (reason) msg += ` (motivo: ${reason})`;
  const after: Record<string, string> = {};
  for (const wk of weeks) {
    const sorted = Object.fromEntries(Object.entries(plans[wk].dias!).sort(([a], [c]) => (a < c ? -1 : 1)));
    after[wk] = JSON.stringify({ ...plans[wk], dias: sorted }, null, 2) + '\n';
    await ghPut(env, `web/plan/${wk}.json`, after[wk], msg);
    await env.DB.prepare('INSERT OR REPLACE INTO plan_override (week, json, at) VALUES (?1, ?2, ?3)').bind(wk, after[wk], new Date().toISOString()).run();
  }
  await env.DB.prepare('INSERT INTO plan_moves (at, kind, from_date, to_date, title, reason, before, after, undone) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, 0)')
    .bind(new Date().toISOString(), b.action ?? 'move', from, to, name, reason || null, JSON.stringify(before), JSON.stringify(after)).run();
  // aviso de bom senso: dois treinos fortes no mesmo dia ou em dias seguidos (não bloqueia)
  let warn: string | null = null;
  if (to && b.action !== 'skip') {
    const at = (d: string) => (plans[mondayOf(d)]?.dias?.[d] ?? []).filter((x) => !(x as { pulado?: boolean }).pulado);
    const strong = (d: string) => (weeks.includes(mondayOf(d)) ? at(d).filter(STRONG) : []);
    if (strong(to).length >= 2) warn = `${dm(to)} ficou com dois treinos fortes.`;
    else if (strong(to).length && (strong(addDays(to, -1)).length || strong(addDays(to, 1)).length)) warn = `Treino forte em dias seguidos perto de ${dm(to)}.`;
  }
  await icuSync(env, req, true).catch(() => null); // relógio acompanha
  return { ok: true, msg, warn };
}

async function publishCoach(env: Env, req: Request, when: string) {
  if (!env.GITHUB_TOKEN) return { ok: false, error: 'sem_token' };
  const today = brtToday(), md = await coachReport(env, req);
  await ghPut(env, 'relatorio/ultimo.md', md, `relatório REC ${today} (${when})`);
  await ghPut(env, `relatorio/${today}.md`, md, `relatório REC ${today} (${when})`);
  const sent = (await getSetting<Record<string, string>>(env, 'coach_sent')) ?? {};
  await setSetting(env, 'coach_sent', { ...sent, [when]: today, last: new Date().toISOString() });
  return { ok: true };
}
/** Cron: manhã (assim que a noite chega) e 20 h. Cada um uma vez por dia. */
async function coachCron(env: Env) {
  if (!env.GITHUB_TOKEN) return;
  const today = brtToday(), hour = new Date(Date.now() - 3 * 3600e3).getUTCHours();
  const sent = (await getSetting<Record<string, string>>(env, 'coach_sent')) ?? {};
  const req = new Request('https://rec.internal/');
  if (sent.manha !== today && (await hasTonight(env, today))) await publishCoach(env, req, 'manha');
  else if (sent.noite !== today && hour >= 20) await publishCoach(env, req, 'noite');
}

/** Fitness/Fadiga/Forma e Strain de um dia (aba Hoje). */
async function loadOn(env: Env, date: string) { return memo(`lo:${date}`, () => loadOn0(env, date)); }
async function loadOn0(env: Env, date: string) {
  const loads = await dailyLoads(env, addDays(date, -400), date);
  const p = pmc(loads);
  const t = p[p.length - 1];
  const z = formZone(t.formPct);
  return {
    strain: Math.round(t.load), fitness: Math.round(t.fitness), fatigue: Math.round(t.fatigue),
    form: Math.round(t.form), formPct: t.formPct == null ? null : Math.round(t.formPct),
    zone: z && { key: z.key, label: z.label },
    week: p.slice(-7).map((d) => ({ date: d.date, formPct: d.formPct == null ? null : Math.round(d.formPct) })),
    // Fitness/Fadiga: últimas 4 semanas e variação em 7 dias
    trend: p.slice(-28).map((d) => ({ date: d.date, fitness: Math.round(d.fitness * 10) / 10, fatigue: Math.round(d.fatigue * 10) / 10 })),
    delta7: p.length > 7 ? { fitness: Math.round(t.fitness - p[p.length - 8].fitness), fatigue: Math.round(t.fatigue - p[p.length - 8].fatigue) } : null,
    fatigueVsYesterday: p.length > 1 ? Math.round(t.fatigue - p[p.length - 2].fatigue) : null,
    // Fitness como tendência: um ponto por semana (5 semanas) e variação em 4 semanas
    fitnessWeekly: [28, 21, 14, 7, 0].filter((k) => p.length > k).map((k) => Math.round(p[p.length - 1 - k].fitness * 10) / 10),
    fitness4w: p.length > 28 && p[p.length - 29].fitness > 1 ? Math.round(((t.fitness - p[p.length - 29].fitness) / p[p.length - 29].fitness) * 100) : null,
    // entradas da meta de Strain v2 (tudo até ONTEM: o dia de hoje ainda está acontecendo)
    tgt: (() => {
      const y = p[p.length - 2], y3 = p[p.length - 5];
      const mon = mondayOf(date);
      const byDate = new Map(loads.map((x) => [x.date, x.load]));
      const sumRange = (a: string, b: string) => { let s2 = 0; for (let d = a; d <= b; d = addDays(d, 1)) s2 += byDate.get(d) ?? 0; return s2; };
      const prev3 = [1, 2, 3].map((k) => sumRange(addDays(mon, -7 * k), addDays(mon, -7 * k + 6)));
      const avg3 = prev3.reduce((a, b) => a + b, 0) / 3;
      const dow = (new Date(date + 'T00:00:00Z').getUTCDay() + 6) % 7;
      return {
        fitness: y?.fitness ?? null, fatigueNow: y?.fatigue ?? null, fatigue3dAgo: y3?.fatigue ?? null,
        acwr: acwr(loads.slice(0, -1).map((x) => x.load)),
        weekHi: avg3 > 0 ? avg3 * 1.3 : null, weekDoneBefore: dow > 0 ? sumRange(mon, addDays(date, -1)) : 0, daysLeft: 7 - dow,
        yesterdayStrain: y?.load ?? null,
      };
    })(),
  };
}

// --- períodos de calendário: semana (seg–dom), mês, 3 e 6 meses, 1 ano; offset = quantos para trás ---
type Unit = 'semana' | 'mes' | '3m' | '6m' | 'ano';
function periodRange(unit: Unit, offset: number, today: string) {
  if (unit === 'semana') { const s = addDays(mondayOf(today), -7 * offset); return { start: s, end: addDays(s, 6) }; }
  if (unit === 'mes') {
    const t = new Date(today + 'T00:00:00Z');
    const m = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() - offset, 1));
    return { start: m.toISOString().slice(0, 10), end: new Date(Date.UTC(m.getUTCFullYear(), m.getUTCMonth() + 1, 0)).toISOString().slice(0, 10) };
  }
  const weeks = unit === '3m' ? 13 : unit === '6m' ? 26 : 52;
  const end = addDays(mondayOf(today), 6 - 7 * weeks * offset);
  return { start: addDays(end, -(7 * weeks - 1)), end };
}

async function trendsPayload(env: Env, unit: Unit, offset: number) {
  const today = brtToday();
  const { start, end } = periodRange(unit, offset, today);
  const last = end > today ? today : end;
  const loads = await dailyLoads(env, addDays(start, -400), last);
  const p = pmc(loads);
  const byDate = new Map(p.map((d) => [d.date, d]));
  const before = byDate.get(addDays(start, -1));
  const t = byDate.get(last)!;

  const { results: rec } = await env.DB.prepare(
    'SELECT date, rec, v_hrv, b_hrv, v_rhr, b_rhr, v_sleep FROM rec_daily WHERE date BETWEEN ?1 AND ?2',
  ).bind(start, last).all<Record<string, number | null>>();
  const recBy = new Map(rec.map((r) => [r.date as unknown as string, r]));

  const { results: acts } = await env.DB.prepare(
    `SELECT date, sport, COALESCE(min, 0) min, COALESCE(${STRAIN_SQL}, 0) strain FROM activities WHERE date BETWEEN ?1 AND ?2`,
  ).bind(start, last).all<{ date: string; sport: Sport; min: number; strain: number }>();

  // tempo em zonas no período (só atividades com zonas registradas); "abaixo" = tempo abaixo da Z1
  const zq = await env.DB.prepare(`SELECT SUM(COALESCE(z1,0)) z1, SUM(COALESCE(z2,0)) z2, SUM(COALESCE(z3,0)) z3, SUM(COALESCE(z4,0)) z4, SUM(COALESCE(z5,0)) z5,
      SUM(MAX(0, COALESCE(min,0) - COALESCE(z1,0) - COALESCE(z2,0) - COALESCE(z3,0) - COALESCE(z4,0) - COALESCE(z5,0))) z0
    FROM activities WHERE date BETWEEN ?1 AND ?2 AND (z1 IS NOT NULL OR z2 IS NOT NULL OR z3 IS NOT NULL) AND sport <> 'academia'`)
    .bind(start, last).first<Record<string, number | null>>();
  const zoneMin = [0, 1, 2, 3, 4, 5].map((i) => zq?.[`z${i}`] ?? 0);

  // barras: por dia na semana e no mês; por semana (segunda) nos demais
  const daily = unit === 'semana' || unit === 'mes';
  const keys: string[] = [];
  if (daily) for (let d = start; d <= end; d = addDays(d, 1)) keys.push(d);
  else for (let d = mondayOf(start); d <= end; d = addDays(d, 7)) keys.push(d);
  const buckets = new Map(keys.map((k) => [k, { start: k, strain: {} as Record<string, number>, hours: {} as Record<string, number> }]));
  const tot = new Map<Sport, { min: number; strain: number; n: number }>();
  for (const a of acts) {
    const b = buckets.get(daily ? a.date : mondayOf(a.date));
    if (b) { b.strain[a.sport] = (b.strain[a.sport] ?? 0) + a.strain; b.hours[a.sport] = (b.hours[a.sport] ?? 0) + a.min / 60; }
    const x = tot.get(a.sport) ?? { min: 0, strain: 0, n: 0 };
    x.min += a.min; x.strain += a.strain; x.n++;
    tot.set(a.sport, x);
  }
  const weeks = Math.max(1, (daysBetween(start, last) + 1) / 7);
  const totals = SPORTS.filter((s) => tot.has(s)).map((s) => {
    const x = tot.get(s)!;
    return { sport: s, label: SPORT_LABEL[s], hours: r1(x.min / 60), perWeek: r1(x.min / 60 / weeks), strain: Math.round(x.strain), sessions: x.n };
  });
  const round = (o: Record<string, number>, f: (v: number) => number | null) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, f(v)]));
  const z = formZone(t.formPct);

  return {
    unit, offset, start, end, last, daily, weeks: r1(weeks),
    now: {
      fitness: r1(t.fitness), fatigue: r1(t.fatigue), form: r1(t.form), formPct: r1(t.formPct),
      zone: z && { key: z.key, label: z.label },
      delta: before && { fitness: r1(t.fitness - before.fitness), fatigue: r1(t.fatigue - before.fatigue), formPct: t.formPct != null && before.formPct != null ? r1(t.formPct - before.formPct) : null },
      acwr: r1(acwr(loads.map((x) => x.load))),
    },
    series: (() => {
      const out = [];
      for (let d = start; d <= end; d = addDays(d, 1)) {
        const q = d <= last ? byDate.get(d) : undefined, r = recBy.get(d);
        out.push({
          date: d, strain: q ? Math.round(q.load) : null,
          fitness: r1(q?.fitness), fatigue: r1(q?.fatigue), formPct: r1(q?.formPct),
          rec: r?.rec == null ? null : Math.round(r.rec as number),
          hrv: r?.v_hrv ?? null, hrvBase: r1(r?.b_hrv), rhr: r?.v_rhr ?? null, rhrBase: r1(r?.b_rhr), sleep: r1(r?.v_sleep),
        });
      }
      return out;
    })(),
    bars: [...buckets.values()].map((b) => ({ start: b.start, strain: round(b.strain, Math.round), hours: round(b.hours, r1) })),
    totals,
    zones: zoneMin.map((m, i) => ({ zone: i, hours: r1(m / 60) })),
    total: { hours: r1(totals.reduce((a, x) => a + (x.hours ?? 0), 0)), strain: totals.reduce((a, x) => a + x.strain, 0), sessions: totals.reduce((a, x) => a + x.sessions, 0) },
  };
}


// --- aba Treino: semana (seg–dom) planejada × executada ---
interface PlanSession { modalidade: string; titulo?: string; minutos?: number; zona?: string; detalhe?: string; blocos?: string | string[]; nota?: string; planoB?: PlanSession & { se?: string }; se?: string; chave?: boolean; strain?: number; esforco?: number } // esforco = Strain previsto na escala v3 (Relative Effort do Strava)
interface Plan { semana: string; fase?: string; notas?: string; mudancas?: { data?: string; texto?: string }[]; dias?: Record<string, PlanSession[]>; pulados?: Record<string, PlanSession[]> }

// 14/12: treinos movidos/pulados no app. O app edita o arquivo da semana no GitHub; até o Cloudflare publicar
// (~1 min), usa a cópia que acabou de gravar (válida por 15 min). Sessão com "pulado": true sai de dias e vai para pulados.
async function readPlan(env: Env, req: Request, monday: string): Promise<Plan | null> {
  // cópia por requisição: quem altera o resultado (marca _i, separa pulados) recebe um clone
  const p0 = await memo(`plan:${monday}`, () => readPlan0(env, req, monday));
  return p0 ? (structuredClone(p0) as Plan) : null;
}
async function readPlan0(env: Env, req: Request, monday: string): Promise<Plan | null> {
  let p: Plan | null = null;
  try {
    const o = await env.DB.prepare('SELECT json, at FROM plan_override WHERE week = ?1').bind(monday).first<{ json: string; at: string }>().catch(() => null);
    if (o && Date.now() - Date.parse(o.at) < 15 * 60e3) p = JSON.parse(o.json) as Plan;
    else {
      const r = await env.ASSETS.fetch(new Request(new URL(`/plan/${monday}.json`, req.url)));
      if (!r.ok) return null;
      p = (await r.json()) as Plan;
    }
  } catch { return null; }
  if (!p || typeof p !== 'object') return null;
  const pulados: Record<string, PlanSession[]> = {};
  for (const [d, xs] of Object.entries(p.dias ?? {})) {
    const all = (xs ?? []).map((x, i) => ({ ...x, _i: i })); // _i = posição no arquivo (para mover/pular)
    pulados[d] = all.filter((x) => (x as { pulado?: boolean }).pulado);
    if (!pulados[d].length) delete pulados[d];
    p.dias![d] = all.filter((x) => !(x as { pulado?: boolean }).pulado);
  }
  return { ...p, pulados };
}

/**
 * Strain previsto de uma sessão planejada (03/11, v2: pelo histórico).
 * 1) Minutos × seu Strain por minuto típico (mediana) em sessões da mesma modalidade e mesma
 *    zona predominante nos últimos 120 dias (zona predominante: onde ficou mais tempo; abaixo da Z1 conta como Z1).
 *    "Z1–Z2" junta as sessões de Z1 e Z2. Precisa de 3+ sessões parecidas.
 *    O histórico vence o "strain" escrito no plano: em 03/11 o plano previa 60–72 para bike/natação leves
 *    e o feito costuma ficar em 30–40 (medido nas suas sessões).
 * 2) Sem histórico suficiente: o "strain" do plano, se houver.
 * 3) Senão: minutos × Strain/min típico da zona (v3: Z1 0,15 … Z5 1,8; sem zona = Z2).
 */
type Rates = Map<string, RateRow[]>;
async function strainRates(env: Env, today: string): Promise<Rates> { return memo(`sr:${today}`, () => strainRates0(env, today)); }
async function strainRates0(env: Env, today: string): Promise<Rates> {
  const { results } = await env.DB.prepare(
    `SELECT sport, type, min, z1, z2, z3, z4, z5, ${STRAIN_SQL} strain FROM activities
     WHERE date BETWEEN ?1 AND ?2 AND min >= 10 AND (z1 IS NOT NULL OR z2 IS NOT NULL OR z3 IS NOT NULL) ORDER BY date, time`,
  ).bind(addDays(today, -120), addDays(today, -1)).all<{ sport: Sport; type: string; min: number; z1: number | null; z2: number | null; z3: number | null; z4: number | null; z5: number | null; strain: number | null }>();
  const m: Rates = new Map();
  for (const a of results) {
    if (a.strain == null || !a.min) continue;
    const z = [a.z1, a.z2, a.z3, a.z4, a.z5].map((v) => v ?? 0);
    const below = Math.max(0, a.min - z.reduce((x, y) => x + y, 0));
    const cls = [z[0] + below, z[1], z[2], z[3], z[4]];
    const k = cls.indexOf(Math.max(...cls)) + 1;
    const key = `${a.sport}:${k}`;
    if (!m.has(key)) m.set(key, []);
    m.get(key)!.push({ r: a.strain / a.min, min: a.min, type: a.type });
  }
  return m;
}
const median = (v: number[]) => { const s = [...v].sort((a, b) => a - b), n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; };
function plannedStrainEst(p: PlanSession, rates?: Rates): { v: number | null; src: 'plano' | 'historico' | 'zona' | null; n?: number } {
  if (!p.minutos) return typeof p.esforco === 'number' ? { v: Math.round(p.esforco), src: 'plano' } : { v: null, src: null };
  const zs = [...String(p.zona ?? '').matchAll(/[1-5]/g)].map((m) => Number(m[0]));
  const sport = normSport(p.modalidade);
  // caminhada: usa a FC escrita no treino, não a carga por minuto das corridas
  if (/caminhad/i.test(p.titulo ?? '')) return { v: r1(strainHR(p.minutos, hrFromText(JSON.stringify([p.blocos, p.detalhe])) ?? 118)), src: 'zona' };
  if (rates) {
    const ks = zs.length ? [...new Set(zs.length === 2 ? range(zs[0], zs[1]) : zs)] : [2];
    const pool = ks.flatMap((k) => rates.get(`${sport}:${k}`) ?? []);
    // 24/12: boxe planejado se compara com boxe (não com Hyrox), quando já há 3 sessões
    const box = /box/i.test(p.titulo ?? '') ? pool.filter((x) => /box/.test(x.type ?? '')) : [];
    const use = box.length >= 3 ? box : pool;
    if (use.length >= 3) return { v: r1(p.minutos * weightedRate(use, p.minutos)), src: 'historico', n: use.length };
  }
  // "esforco" do plano (escala v3/Strava) vale; o "strain" antigo ficou fora (escala v1, 4–5× maior)
  if (typeof p.esforco === 'number') return { v: Math.round(p.esforco), src: 'plano' };
  // sem histórico daquela zona: Strain/min mediano da modalidade (qualquer zona) × fator da zona (Z2 = 1); sem nada, tabela fixa
  const F = [0.6, 1, 1.6, 2.4, 3.2], fz = zs.length ? zs.reduce((a, b) => a + F[b - 1], 0) / zs.length : 1;
  const all = rates ? [1, 2, 3, 4, 5].flatMap((k) => rates.get(`${sport}:${k}`) ?? []) : [];
  if (all.length >= 5) return { v: Math.round(p.minutos * median(all.map((x) => x.r)) * fz), src: 'zona' };
  const PER = [0.15, 0.3, 0.6, 1.1, 1.8], w = zs.length ? zs.reduce((a, b) => a + PER[b - 1], 0) / zs.length : PER[1];
  return { v: Math.round(p.minutos * w), src: 'zona' };
}
const range = (a: number, b: number) => { const lo = Math.min(a, b), hi = Math.max(a, b); return Array.from({ length: hi - lo + 1 }, (_, i) => lo + i); };

const normSport = (m: string): Sport => {
  const k = (m || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  if (k.startsWith('bike') || k.startsWith('cicl') || k.startsWith('pedal')) return 'bike';
  if (k.startsWith('corr') || k.startsWith('run')) return 'corrida';
  if (k.startsWith('nat') || k.startsWith('swim')) return 'natacao';
  if (k.startsWith('hyrox') || k.startsWith('cardio')) return 'hyrox';
  if (k.startsWith('acad') || k.startsWith('forc') || k.startsWith('gym')) return 'academia';
  return 'outro';
};

async function weekPayload(env: Env, req: Request, offset: number) {
  const fuelUnits = (await getSetting<FuelUnits>(env, 'fuel_units')) ?? FUEL_DEFAULT;
  const today = brtToday();
  const monday = addDays(mondayOf(today), -7 * offset), sunday = addDays(monday, 6);
  const { results: acts } = await env.DB.prepare(
    `SELECT id, date, time, sport, COALESCE(s_name, name) name, s_desc, min, km, avghr, maxhr, rpe, z1, z2, z3, z4, z5, ${STRAIN_SQL} strain
     FROM activities WHERE date BETWEEN ?1 AND ?2 ORDER BY date, time`,
  ).bind(monday, sunday).all<Record<string, any>>();
  const { results: recs } = await env.DB.prepare('SELECT date, rec FROM rec_daily WHERE date BETWEEN ?1 AND ?2')
    .bind(monday, addDays(sunday, 1)).all<{ date: string; rec: number | null }>();
  const recBy = new Map(recs.map((r) => [r.date, r.rec == null ? null : Math.round(r.rec)]));
  const plan = await readPlan(env, req, monday);
  const rates = await strainRates(env, today);
  const icuSt = icuOn(env) ? ((await getSetting<IcuState>(env, 'icu_state')) ?? {}) : null, icuSent = icuSt ? (icuSt.sent ?? {}) : null;

  const ticked = await gymDone(env, monday, sunday);
  let plannedMin = 0, doneMin = 0, strainTot = 0, plannedStrainTot = 0;
  const dist = { low: 0, mid: 0, high: 0 };
  const days = [];
  for (let i = 0; i < 7; i++) {
    const date = addDays(monday, i);
    const ex = acts.filter((a) => a.date === date).map((a) => {
      const z = [a.z1, a.z2, a.z3, a.z4, a.z5].map((v: number | null) => v ?? 0);
      const inZ = z.reduce((x: number, y: number) => x + y, 0);
      const hasZ = [a.z1, a.z2, a.z3, a.z4, a.z5].some((v) => v != null);
      doneMin += a.min ?? 0; strainTot += a.strain ?? 0;
      if (hasZ && a.sport !== 'academia') { dist.low += Math.max(0, (a.min ?? 0) - inZ) + z[0] + z[1]; dist.mid += z[2]; dist.high += z[3] + z[4]; }
      return {
        id: a.id, time: a.time, sport: a.sport as Sport, label: SPORT_LABEL[a.sport as Sport], name: a.name ?? null, desc: a.s_desc || null, min: a.min, km: a.km, avghr: a.avghr, maxhr: a.maxhr,
        rpe: a.rpe, strain: a.strain == null ? null : Math.round(a.strain),
        zones: hasZ ? [Math.max(0, (a.min ?? 0) - inZ), ...z].map((m) => Math.round(m)) : null,
        matched: false,
      };
    });
    const dayPlan = plan?.dias?.[date] ?? [];
    const hits = matchDay(dayPlan.map((p) => ({ sport: normSport(p.modalidade), min: p.minutos ?? null, titulo: p.titulo ?? null, ticks: gymTicks(p, ticked.get(date)).done })), ex);
    const planned = dayPlan.map((p, idx) => {
      const sport = normSport(p.modalidade);
      // relógio (02/12): só bike e corrida de hoje até 7 dias; "enviado" quando o que está no Intervals é igual ao plano atual
      let watch: 'enviado' | 'conferir' | 'pendente' | null = null;
      if (icuSent && (sport === 'bike' || sport === 'corrida') && date >= today && date <= addDays(today, 7)) {
        const e = sessionToIcu({ date, idx, sport, titulo: p.titulo ?? null, minutos: p.minutos ?? null, zona: p.zona ?? null, blocos: (p as any).blocos ?? null, detalhe: p.detalhe ?? null }, icuSt?.lthr);
        watch = icuSent[e.external_id] !== icuSig(e) ? 'pendente' : icuSt?.check?.[e.external_id]?.ok === false ? 'conferir' : 'enviado';
      }
      plannedMin += p.minutos ?? 0;
      const est = plannedStrainEst(p, rates), ps = est.v; plannedStrainTot += ps ?? 0;
      const hit = hits[idx] == null ? undefined : ex[hits[idx] as number], tk = gymTicks(p, ticked.get(date));
      let status: 'feito' | 'parcial' | 'nao_feito' | 'previsto';
      if (hit) { hit.matched = true; status = !p.minutos || (hit.min ?? 0) >= p.minutos * 0.8 || (tk.total && tk.done / tk.total >= 0.6) ? 'feito' : 'parcial'; }
      else if (tk.total && tk.done / tk.total >= 0.6) status = 'feito'; // sem relógio, mas os exercícios foram marcados
      else status = date < today ? 'nao_feito' : 'previsto';
      return { ...p, gym: tk.total ? tk : null, idx: (p as { _i?: number })._i ?? idx, sport, label: SPORT_LABEL[sport], status, activityId: hit?.id ?? null, plannedStrain: ps, plannedStrainSrc: est.src, doneStrain: hit?.strain ?? null, fuel: fuelPlan(p.minutos, p.zona, !!p.chave, fuelUnits), watch };
    });
    const rec = recBy.get(date) ?? null, recNext = recBy.get(addDays(date, 1)) ?? null;
    days.push({ date, isToday: date === today, future: date > today, rec, recNext, planned, executed: ex,
      skipped: (plan?.pulados?.[date] ?? []).map((p) => ({ titulo: p.titulo ?? null, sport: normSport(p.modalidade), label: SPORT_LABEL[normSport(p.modalidade)], minutos: p.minutos ?? null, zona: p.zona ?? null, idx: (p as { _i?: number })._i ?? null })) });
  }
  const r1 = (x: number) => Math.round(x * 10) / 10;
  return {
    monday, sunday, offset,
    plan: plan ? { fase: plan.fase ?? null, ...splitNotes(plan.notas, plan.mudancas) } : null,
    summary: { plannedHours: plan ? r1(plannedMin / 60) : null, doneHours: r1(doneMin / 60), strain: Math.round(strainTot), plannedStrain: plan ? Math.round(plannedStrainTot) : null,
      dist: (() => { const t = dist.low + dist.mid + dist.high; return t ? { low: Math.round((dist.low / t) * 100), mid: Math.round((dist.mid / t) * 100), high: Math.round((dist.high / t) * 100) } : null; })() },
    days,
  };
}


// --- previsões de prova (corrida) ---
async function getSetting<T>(env: Env, key: string): Promise<T | null> {
  const r = await memo(`set:${key}`, () => env.DB.prepare('SELECT value FROM settings WHERE key = ?1').bind(key).first<{ value: string }>());
  try { return r ? (JSON.parse(r.value) as T) : null; } catch { return null; }
}
async function setSetting(env: Env, key: string, value: unknown) {
  RQ?.delete(`set:${key}`);
  await env.DB.prepare(`INSERT INTO settings (key, value) VALUES (?1, ?2) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`)
    .bind(key, JSON.stringify(value)).run();
}

/** Corridas ao ar livre com VO2máx estimado, desde `from`. */
async function runVdots(env: Env, from: string, to: string) {
  const { results: runs } = await env.DB.prepare(
    `SELECT date, km, min, avghr FROM activities
     WHERE type IN ('running', 'track_running', 'trail_running') AND km >= 2 AND avghr IS NOT NULL AND date BETWEEN ?1 AND ?2 ORDER BY date`,
  ).bind(from, to).all<{ date: string; km: number; min: number; avghr: number }>();
  // FC máxima de corrida: segunda maior dos últimos 12 meses (evita pico isolado do sensor)
  const { results: mx } = await env.DB.prepare(
    `SELECT maxhr FROM activities WHERE sport = 'corrida' AND maxhr IS NOT NULL AND date BETWEEN ?1 AND ?2 ORDER BY maxhr DESC LIMIT 2`,
  ).bind(addDays(to, -365), to).all<{ maxhr: number }>();
  const maxHr = mx.length ? mx[mx.length - 1].maxhr : 190;
  // FC de repouso: mediana de 30 dias até a data da corrida
  const { results: rh } = await env.DB.prepare('SELECT date, rhr FROM daily_metrics WHERE rhr IS NOT NULL AND date BETWEEN ?1 AND ?2 ORDER BY date')
    .bind(addDays(from, -30), to).all<{ date: string; rhr: number }>();
  const restOn = (d: string) => {
    const xs = rh.filter((r) => r.date <= d && daysBetween(r.date, d) < 30).map((r) => r.rhr).sort((a, b) => a - b);
    return xs.length ? xs[Math.floor(xs.length / 2)] : 45;
  };
  const out: { date: string; vdot: number }[] = [];
  for (const r of runs) { const v = vdotFromRun(r, restOn(r.date), maxHr); if (v != null) out.push({ date: r.date, vdot: v }); }
  return { runs: out, maxHr };
}

async function predictionsPayload(env: Env, months: number) {
  const today = brtToday();
  const start = addDays(today, -Math.round(months * 30.4));
  const { runs, maxHr } = await runVdots(env, addDays(start, -170), today);
  const factors = (await getSetting<Partial<Record<DistKey, number>>>(env, 'pred_factors')) ?? {};
  const daily: { date: string; times: Record<DistKey, number> | null }[] = [];
  for (let d = start; d <= today; d = addDays(d, 1)) {
    const v = vdotOn(d, runs);
    daily.push({ date: d, times: v ? predictAll(v.vdot, factors) : null });
  }
  // 1 mês: diário; 3 e 6 meses: mediana semanal (como o Strava)
  let series = daily;
  if (months > 1) {
    const weeks = new Map<string, typeof daily>();
    for (const x of daily) { const k = mondayOf(x.date); weeks.set(k, [...(weeks.get(k) ?? []), x]); }
    series = [...weeks.entries()].map(([k, xs]) => {
      const ok = xs.filter((x) => x.times);
      if (!ok.length) return { date: k, times: null };
      const med = (key: DistKey) => { const v = ok.map((x) => x.times![key]).sort((a, b) => a - b); return v[Math.floor(v.length / 2)]; };
      return { date: k, times: Object.fromEntries(DISTANCES.map((dd) => [dd.key, med(dd.key)])) as Record<DistKey, number> };
    });
  }
  const now = vdotOn(today, runs);
  const ago = vdotOn(addDays(today, -28), runs);
  const lastRun = runs.length ? runs[runs.length - 1].date : null;
  return {
    months, today, maxHr, lastRun,
    runsInWindow: now?.n ?? runs.filter((r) => daysBetween(r.date, today) < 168).length,
    calibrated: Object.keys(factors).length > 0,
    current: now ? predictAll(now.vdot, factors) : null,
    fourWeeksAgo: ago ? predictAll(ago.vdot, factors) : null,
    vo2: now ? { now: Math.round(now.vdot * 10) / 10, ago: ago ? Math.round(ago.vdot * 10) / 10 : null } : null, // 30/11: o VO2máx estimado que gera as previsões
    series,
  };
}


// --- Forma projetada até a prova ---
// Fitness/Fadiga continuam pelo modelo de Banister usando o Strain previsto do plano publicado
// (sessões ainda não feitas de hoje + dias seguintes). Só projeta até onde há plano publicado.
async function formProjection(env: Env, req: Request, today: string) {
  const loads = await dailyLoads(env, addDays(today, -400), today);
  const rates = await strainRates(env, today);
  const plans = new Map<string, Plan | null>();
  const planFor = async (d: string) => { const m = mondayOf(d); if (!plans.has(m)) plans.set(m, await readPlan(env, req, m)); return plans.get(m); };
  // hoje: feito + sessões planejadas de modalidades que ainda não apareceram
  const { results: doneToday } = await env.DB.prepare('SELECT sport FROM activities WHERE date = ?1').bind(today).all<{ sport: Sport }>();
  const left = [...doneToday.map((a) => a.sport)];
  let planUntil: string | null = null;
  const t0 = await planFor(today);
  if (t0) planUntil = addDays(mondayOf(today), 6);
  for (const p of t0?.dias?.[today] ?? []) {
    const sp = normSport(p.modalidade), i = left.indexOf(sp);
    if (i >= 0) { left.splice(i, 1); continue; }
    loads[loads.length - 1].load += plannedStrainEst(p, rates).v ?? 0;
  }
  // dias seguintes até a véspera da prova
  for (let d = addDays(today, 1); d <= RACE.date; d = addDays(d, 1)) {
    const pl = await planFor(d);
    if (!pl) break;
    planUntil = addDays(mondayOf(d), 6);
    loads.push({ date: d, load: d === RACE.date ? 0 : (pl.dias?.[d] ?? []).reduce((a, p) => a + (plannedStrainEst(p, rates).v ?? 0), 0) });
  }
  // a manhã seguinte ao último dia projetado também tem Forma definida
  const lastLoad = loads[loads.length - 1].date;
  if (lastLoad < RACE.date) loads.push({ date: addDays(lastLoad, 1), load: 0 });
  const p = pmc(loads);
  const series = p.filter((x) => x.date >= addDays(today, -14)).map((x) => ({
    date: x.date, formPct: x.formPct == null ? null : Math.round(x.formPct), projected: x.date > today,
    fitness: Math.round(x.fitness), fatigue: Math.round(x.fatigue),
  }));
  const last = series[series.length - 1];
  const race = series.find((x) => x.date === RACE.date) ?? null;
  return {
    planUntil, series,
    end: last && { date: last.date, formPct: last.formPct, zone: formZone(last.formPct) && { key: formZone(last.formPct)!.key, label: formZone(last.formPct)!.label } },
    raceDay: race && { formPct: race.formPct, zone: formZone(race.formPct) && { key: formZone(race.formPct)!.key, label: formZone(race.formPct)!.label } },
  };
}

// --- modo prova ---
interface RaceItem { id: string; texto: string; done: boolean }
const slug = (t: string) => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

async function racePayload(env: Env, req: Request) {
  const today = brtToday();
  let plan: any = null;
  try { const r = await env.ASSETS.fetch(new Request(new URL('/plan/prova.json', req.url))); if (r.ok) plan = await r.json(); } catch {}
  // checklist escrito pelo Luca no app (sem itens padrão)
  const items = (await getSetting<RaceItem[]>(env, 'race_items')) ?? [];
  const ln = await loadOn(env, today);
  const rec = await env.DB.prepare('SELECT rec FROM rec_daily WHERE date = ?1').bind(today).first<{ rec: number | null }>();
  const pred = await (async () => {
    const { runs } = await runVdots(env, addDays(today, -170), today);
    const v = vdotOn(today, runs);
    if (!v) return null;
    const f = (await getSetting<Partial<Record<DistKey, number>>>(env, 'pred_factors')) ?? {};
    return predictAll(v.vdot, f).d21;
  })();
  const projection = await formProjection(env, req, today);
  const heat = await heatPayload(env, req);
  return {
    projection, heat,
    final: await finalStretch(env, today, projection as any),
    taper: Array.isArray(plan?.taper) ? plan.taper : null,
    race: { ...RACE, days: daysBetween(today, RACE.date), raceWeek: daysBetween(today, RACE.date) <= 6 && daysBetween(today, RACE.date) >= -1 },
    today: { rec: rec?.rec == null ? null : Math.round(rec.rec), ready: rec?.rec == null ? null : Math.round((await readyOn(env, today, rec.rec)).score ?? 0) || null, formPct: ln.formPct, zone: ln.zone },
    halfPrediction: pred,
    items,
    carbo: Array.isArray(plan?.carbo) ? plan.carbo : null,
    pace: plan?.pace ?? null,
    notas: plan?.notas ?? null,
  };
}


// --- Strain semanal com faixa (estilo Relative Effort do Strava) ---
// Faixa da semana = média das 3 semanas anteriores × 0,8 a 1,3 (razão aguda/crônica; "sweet spot" de Gabbett).
async function strainWeeksPayload(env: Env, weeks: number) {
  const today = brtToday();
  const thisMon = mondayOf(today);
  const first = addDays(thisMon, -7 * (weeks + 3 - 1));
  const loads = await dailyLoads(env, first, addDays(thisMon, 6) > today ? today : addDays(thisMon, 6));
  const byDate = new Map(loads.map((x) => [x.date, x.load]));
  const all: { start: string; days: (number | null)[]; total: number }[] = [];
  for (let i = 0; i < weeks + 3; i++) {
    const start = addDays(first, 7 * i);
    const days = [0, 1, 2, 3, 4, 5, 6].map((k) => { const d = addDays(start, k); return d > today ? null : Math.round(byDate.get(d) ?? 0); });
    all.push({ start, days, total: days.reduce<number>((a, v) => a + (v ?? 0), 0) });
  }
  const { results: acts } = await env.DB.prepare(
    `SELECT date, time, sport, min, km, ${STRAIN_SQL} strain FROM activities WHERE date BETWEEN ?1 AND ?2 ORDER BY date, time`,
  ).bind(all[3].start, today).all<{ date: string; time: string; sport: Sport; min: number; km: number; strain: number | null }>();
  const out = all.slice(3).map((w, i) => {
    const prev = all.slice(i, i + 3);
    const avg = prev.reduce((a, x) => a + x.total, 0) / 3;
    const lo = Math.round(avg * 0.8), hi = Math.round(avg * 1.3);
    const ratio = avg > 0 ? w.total / avg : null;
    const status = !avg ? null : w.total < lo ? 'abaixo' : w.total <= hi ? 'dentro' : ratio! <= 1.5 ? 'acima' : 'bem_acima';
    const end = addDays(w.start, 6);
    const activities = acts.filter((a) => a.date >= w.start && a.date <= end)
      .map((a) => ({ date: a.date, time: a.time, sport: a.sport, label: SPORT_LABEL[a.sport], min: a.min, km: a.km, strain: a.strain == null ? null : Math.round(a.strain) }));
    return { ...w, avg3: Math.round(avg), lo, hi, ratio: ratio == null ? null : Math.round(ratio * 100) / 100, status, current: w.start === thisMon, activities };
  });
  return { today, weeks: out };
}

// --- avisos de carga (fato, sem conselho) ---
async function loadAlerts(env: Env, date: string) {
  const out: { kind: string; text: string }[] = [];
  const loads = await dailyLoads(env, addDays(date, -60), addDays(date, -1)); // até ontem: o dia de hoje ainda está acontecendo
  const r = acwr(loads.map((x) => x.load));
  if (r != null && r > 1.4) out.push({ kind: 'carga', text: `Carga dos últimos 7 dias ${Math.round((r - 1) * 100)}% acima da sua média semanal de 4 semanas (razão ${r.toFixed(2).replace('.', ',')}; faixa usual 0,8–1,4).` });
  if (r != null && r < 0.8 && loads.slice(-28).some((x) => x.load > 0)) out.push({ kind: 'carga', text: `Carga dos últimos 7 dias ${Math.round((1 - r) * 100)}% abaixo da sua média semanal de 4 semanas (razão ${r.toFixed(2).replace('.', ',')}).` });

  // corrida: semana atual (seg até hoje) contra a média das 4 semanas completas anteriores
  const mon = mondayOf(date);
  const run = await env.DB.prepare(`SELECT
      SUM(CASE WHEN date >= ?1 THEN COALESCE(km,0) ELSE 0 END) now,
      SUM(CASE WHEN date < ?1 THEN COALESCE(km,0) ELSE 0 END) / 4.0 avg4
    FROM activities WHERE sport = 'corrida' AND date BETWEEN ?2 AND ?3`).bind(mon, addDays(mon, -28), date).first<{ now: number | null; avg4: number | null }>();
  if (run?.avg4 && run.now && run.now > run.avg4 * 1.15)
    out.push({ kind: 'corrida', text: 'Volume de corrida da semana acima do normal.' });
  return out;
}

// --- leitura ---
type RecDb = Record<string, number | string | null>;
const toRow = (d: RecDb): RecRow => ({
  date: d.date as string,
  rec: d.rec as number | null,
  z: Object.fromEntries(K.map((k) => [k, d['z_' + k]])) as RecRow['z'],
  value: Object.fromEntries(K.map((k) => [k, d['v_' + k]])) as RecRow['value'],
  base: Object.fromEntries(K.map((k) => [k, d['b_' + k]])) as RecRow['base'],
});

// Doença (08/12): episódio com início e fim. Enquanto aberto, cada dia ganha a marcação "Doente" (vale para leitura do corpo, experimentos, relatório e histórico).
async function illSync(env: Env, today = brtToday()) {
  const open = await env.DB.prepare('SELECT id, start FROM illness WHERE end IS NULL ORDER BY start DESC LIMIT 1').first<{ id: number; start: string }>();
  if (!open) return null;
  const from = open.start < addDays(today, -60) ? addDays(today, -60) : open.start, st = [];
  for (let d = from; d <= today; d = addDays(d, 1)) st.push(env.DB.prepare("INSERT OR IGNORE INTO habit_tags (date, tag) VALUES (?1, 'doente')").bind(d));
  if (st.length) await env.DB.batch(st);
  return open;
}
async function illList(env: Env, from: string) {
  const { results } = await env.DB.prepare('SELECT start, end, note FROM illness WHERE COALESCE(end, ?2) >= ?1 ORDER BY start DESC').bind(from, brtToday()).all<{ start: string; end: string | null; note: string | null }>();
  return results.map((r) => ({ ...r, days: daysBetween(r.start, r.end ?? brtToday()) + 1 }));
}

async function todayPayload(env: Env, date: string, req?: Request) {
  await ensureSchema(env);
  const ill = date === brtToday() ? await illSync(env, date) : null;
  const { results } = await env.DB.prepare('SELECT * FROM rec_daily WHERE date BETWEEN ?1 AND ?2 ORDER BY date')
    .bind(addDays(date, -7), date).all<RecDb>();
  const rows = results.map(toRow);
  const today = rows.find((r) => r.date === date) ?? null;
  const hist = rows.filter((r) => r.date < date);
  const yesterday = hist.find((r) => r.date === addDays(date, -1));

  // 18/12: leituras independentes saem juntas (antes, uma depois da outra)
  const [acts, feel, { results: tagAll }, lastSync, ln, phase, exRow] = await Promise.all([
    env.DB.prepare(`SELECT id, time, type, sport, COALESCE(s_name, name) name, s_desc, min, km, avghr, maxhr, rpe, z1, z2, z3, z4, z5, ${STRAIN_SQL} strain FROM activities WHERE date = ?1 ORDER BY time`)
    .bind(date).all<{ id: string; time: string; type: string; sport: Sport; min: number; km: number; avghr: number; maxhr: number | null; rpe: number | null; strain: number | null; z1: number | null; z2: number | null; z3: number | null; z4: number | null; z5: number | null }>(),
    env.DB.prepare('SELECT value FROM feel_notes WHERE date = ?1').bind(date).first<{ value: number }>(),
    env.DB.prepare('SELECT date, tag FROM habit_tags WHERE date IN (?1, ?2)').bind(date, addDays(date, -1)).all<{ date: string; tag: string }>(),
    env.DB.prepare('SELECT at, status, detail FROM sync_log ORDER BY id DESC LIMIT 1').first(),
    loadOn(env, date),
    req ? readPlan(env, req, mondayOf(date)).then((p) => p?.fase ?? null) : Promise.resolve(null),
    env.DB.prepare("SELECT habit, mode, start, days FROM experiments WHERE stopped IS NULL AND start <= ?1 AND date(start, '+' || (days - 1) || ' days') >= ?1 ORDER BY id DESC LIMIT 1").bind(date).first<{ habit: string; mode: string; start: string; days: number }>().catch(() => null),
  ]);
  // tags do dia (gravadas hoje) + tags da noite passada (gravadas ontem)
  const tagRows = tagAll.filter((t) => (NIGHT_KEYS.has(t.tag) ? t.date === addDays(date, -1) : t.date === date));
  const experiment = exRow ? { habit: exRow.habit, mode: exRow.mode, label: HABITS.find((h) => h.key === exRow.habit)?.label ?? exRow.habit, day: daysBetween(exRow.start, date) + 1, days: exRow.days } : null;
  // fase da temporada para a frase do dia (30/11)
  let seasonNow: { tipo: string; name: string; weekStrain: number | null; band: [number, number] | null } | null = null;
  if (req) {
    try {
      const sp = (await seasonPayload(env, req)).season;
      const ph = sp?.phases.find((p) => date >= p.inicio && date <= p.fim);
      if (ph) {
        const wk = sp!.weeks.find((w) => w.monday === mondayOf(date));
        seasonNow = { tipo: ph.tipo, name: PHASE_NAME[ph.tipo] ?? ph.tipo, weekStrain: wk?.strain ?? null, band: ph.band };
      }
    } catch { /* sem temporada */ }
  }
  const tomorrow = req ? await (async () => {
    const t = addDays(date, 1), pl = await readPlan(env, req, mondayOf(t));
    if (!pl) return null;
    const rates = await strainRates(env, date);
    const fu = (await getSetting<FuelUnits>(env, 'fuel_units')) ?? FUEL_DEFAULT;
    return { date: t, sessions: (pl.dias?.[t] ?? []).map((p) => { const sp = normSport(p.modalidade); return { label: SPORT_LABEL[sp], sport: sp, titulo: p.titulo ?? null, minutos: p.minutos ?? null, zona: p.zona ?? null, chave: !!p.chave, strain: plannedStrainEst(p, rates).v }; }) };
  })() : null;
  let hasWeekPlan = false;
  const planned = await (async () => {
    if (!req) return [] as { activityId?: string | null; fuel?: ReturnType<typeof fuelPlan>; label: string; sport: Sport; titulo: string | null; minutos: number | null; zona: string | null; chave: boolean; strain: number | null; strainSrc: string | null; gym?: string | null }[];
    const plan = await readPlan(env, req, mondayOf(date));
    hasWeekPlan = !!plan?.dias;
    const rates = await strainRates(env, date);
    const fu = (await getSetting<FuelUnits>(env, 'fuel_units')) ?? FUEL_DEFAULT;
    const dayPlan = plan?.dias?.[date] ?? [], on = (await gymDone(env, date, date)).get(date);
    // 24/12: o servidor diz qual atividade é de qual treino (a tela só casava pela modalidade)
    const hits = matchDay(dayPlan.map((p) => ({ sport: normSport(p.modalidade), min: p.minutos ?? null, titulo: p.titulo ?? null, ticks: gymTicks(p, on).done })), acts.results);
    return dayPlan.map((p, i) => { const sp = normSport(p.modalidade); const e = plannedStrainEst(p, rates); return { activityId: hits[i] == null ? null : acts.results[hits[i] as number].id, gym: sp === 'academia' && Array.isArray(p.blocos) && p.blocos.length ? date : null, label: SPORT_LABEL[sp], sport: sp, titulo: p.titulo ?? null, minutos: p.minutos ?? null, zona: p.zona ?? null, chave: !!p.chave, strain: e.v, strainSrc: e.src }; });
  })();
  const verdict7 = await (async () => {
    const { results: zr } = await env.DB.prepare('SELECT date, z_hrv, z_rhr, z_sleep, z_resp, z_stress FROM rec_daily WHERE date BETWEEN ?1 AND ?2 ORDER BY date')
      .bind(addDays(date, -6), date).all<Record<string, number | null>>();
    return recoveryVerdict(zr.map((r) => ({ date: r.date as unknown as string, z: { hrv: r.z_hrv, rhr: r.z_rhr, sleep: r.z_sleep, resp: r.z_resp, stress: r.z_stress }, raw: {} })),
      { zoneKey: ln.zone?.key ?? null, fatigueAboveDays: 0, hrvBase: null, rhrBase: null, sleepNeed: 7.5 });
  })();
  const { results: nights } = await env.DB.prepare('SELECT date, sleep_h, nap_h, sleep_start, sleep_end FROM daily_metrics WHERE date BETWEEN ?1 AND ?2 ORDER BY date')
    .bind(addDays(date, -140), date).all<SleepNight>();
  const sb = await sleepBase(env, date);
  const need = sb.hours;
  const heavy = ln.zone?.key === 'produtivo' || ln.zone?.key === 'risco';
  const debt = sleepDebt(nights, need, date);
  const lastNight = nights.find((n) => n.date === date) ?? null;
  const yesterdayNap = nights.find((n) => n.date === addDays(date, -1))?.nap_h ?? null;

  const empty: RecRow = { date, rec: null, z: {} as RecRow['z'], value: {} as RecRow['value'], base: {} as RecRow['base'] };
  for (const k of K) { empty.z[k] = null; empty.value[k] = null; empty.base[k] = null; }
  const t = today ?? empty;
  // 17/12 (Luca): cochilo do dia soma ao sono no teto da Prontidão (o REC da manhã não muda)
  const napToday = lastNight?.nap_h ?? null;
  const sickToday = !!(await readyFlags(env, date, date)).get(date)?.sick;
  const recNapRaw = t.rec != null ? recWithNap(t, napToday, sickToday) : null, recNap = recNapRaw == null ? null : toShow(recNapRaw);
  const ready0 = await readyOn(env, date, recNap != null && recNap > (t.rec as number) ? recNap : t.rec);
  const ready = recNap != null && recNap > (t.rec as number) ? { ...ready0, nap: { min: Math.round((napToday as number) * 60), credit: Math.round(Math.min(napToday as number, 1.5) * 60), recNap: Math.round(recNap), rec: Math.round(t.rec as number) } } : ready0;
  // Strain do dia (01/12): treinos + movimento fora deles, pesado pela Prontidão da manhã (sem ela, a de ontem)
  const mv = await moveKcalBy(env, addDays(date, -14), date);
  const moveToday = mv.get(date) ?? null;
  const moveTyp = (() => { const v = [...mv.entries()].filter(([d]) => d < date).map(([, k]) => k).sort((a, b) => a - b); return v.length >= 3 ? v[Math.floor(v.length / 2)] : null; })();
  const readyForF = ready.score ?? (await readyOn(env, addDays(date, -1))).score ?? null;
  const fF = fatigueF(readyForF);
  const dayExtra = { strainDay: Math.round(dayLoad(ln.strain ?? 0, moveToday, readyForF) * 10) / 10,
    move: { kcal: moveToday == null ? null : Math.round(moveToday), load: moveToday == null ? null : Math.round(MOVE_K * moveToday * 10) / 10, typical: moveTyp == null ? null : Math.round(moveTyp) },
    fatigueF: Math.round(fF * 100) / 100 };
  const illA = await (async () => {
    const sick = (await env.DB.prepare("SELECT 1 x FROM habit_tags WHERE tag = 'doente' AND date BETWEEN ?1 AND ?2").bind(addDays(date, -1), date).first()) != null;
    const zz = (r: RecRow | undefined | null) => (r ? { resp: r.z.resp, rhr: r.z.rhr, hrv: r.z.hrv, stress: r.z.stress } : null);
    return illnessAlert(today ? zz(t) : null, zz(yesterday), sick);
  })();
  const illnessNow = illA != null;
  // 09/12: aviso cedo (2 de 3 sinais bem fora numa noite) e HRV alto demais com cansaço
  const extraA = await (async () => {
    if (!today || illA) return [] as { kind: string; text: string }[];
    const zz = { resp: t.z.resp, rhr: t.z.rhr, hrv: t.z.hrv, stress: t.z.stress };
    const lds = await dailyLoads(env, addDays(date, -120), addDays(date, -1));
    const tr = lds.map((x) => x.load).filter((v) => v > 5).sort((a, b) => a - b), typ = tr.length >= 10 ? tr[Math.floor(tr.length / 2)] : null;
    const yL = lds[lds.length - 1]?.load ?? 0;
    const alc = (await env.DB.prepare("SELECT 1 x FROM habit_tags WHERE date = ?1 AND tag IN ('alcool','saida')").bind(addDays(date, -1)).first()) != null;
    const sl = lastNight?.sleep_h ?? null;
    const ea = earlyAlert(zz, { hardYesterday: typ != null && yL >= 2 * typ, alcohol: alc, sleepLonger: sl != null ? sl - sb.hours : null });
    const fl = await env.DB.prepare('SELECT MIN(value) v FROM feel_notes WHERE date BETWEEN ?1 AND ?2').bind(addDays(date, -1), date).first<{ v: number | null }>();
    const vt = vagalTrap(zz, fl?.v != null && fl.v <= 4);
    return [ea, vt].filter(Boolean) as { kind: string; text: string }[];
  })();
  // leitura do corpo v2 (01/12): estado + porquê (causas pontuadas com os dados) + o que esperar
  const read = await (async () => {
    if (!today || t.rec == null) return null;
    const all = await dailyLoads(env, addDays(date, -365), addDays(date, -1));
    const last7 = all.slice(-7), older = all.slice(0, -7);
    const train = all.slice(-120).map((x) => x.load).filter((v) => v > 5).sort((a, b) => a - b);
    const typical = train.length >= 10 ? train[Math.floor(train.length / 2)] : null;
    const maxYear = older.length ? Math.max(...older.map((x) => x.load)) : null, max90 = older.length ? Math.max(...older.slice(-83).map((x) => x.load)) : null;
    const w7 = last7.reduce((a, x) => a + x.load, 0), w28 = all.slice(-28).reduce((a, x) => a + x.load, 0);
    const acwr = w28 > 0 ? w7 / (w28 / 4) : null;
    const rows = [...hist, t];
    let off = 0; for (let k = rows.length - 1; k >= 0; k--) { const z = rows[k].z; if ((z.hrv ?? 0) <= -1 || (z.rhr ?? 0) <= -1) off++; else break; }
    const { results: ty } = await env.DB.prepare("SELECT tag FROM habit_tags WHERE date = ?1 OR (date = ?2 AND tag = 'doente')").bind(addDays(date, -1), date).all<{ tag: string }>();
    const ht = await hrvTrendOn(env, date);
    const v = t.value, b = t.base;
    // 17/12: horário de deitar e acordar desta noite × a mediana de 30 noites (minutos depois das 18 h, para passar da meia-noite)
    const { results: hrs } = await env.DB.prepare('SELECT date, sleep_start s, sleep_end e FROM daily_metrics WHERE date BETWEEN ?1 AND ?2 AND sleep_start IS NOT NULL').bind(addDays(date, -30), date).all<{ date: string; s: string | null; e: string | null }>();
    const mm = (x: string | null, from: number) => { if (!x || x.length < 16) return null; const m = Number(x.slice(11, 13)) * 60 + Number(x.slice(14, 16)); return (m - from + 1440) % 1440; };
    const md = (xs: (number | null)[]) => { const a = xs.filter((x): x is number => x != null).sort((p, q) => p - q); return a.length >= 7 ? a[Math.floor(a.length / 2)] : null; };
    const tn = hrs.find((r) => r.date === date), past = hrs.filter((r) => r.date !== date);
    const bedM = md(past.map((r) => mm(r.s, 18 * 60))), wakeM = md(past.map((r) => mm(r.e, 0)));
    const bedLateMin = tn && bedM != null && mm(tn.s, 18 * 60) != null ? (mm(tn.s, 18 * 60) as number) - bedM : null;
    const wakeEarlyMin = tn && wakeM != null && mm(tn.e, 0) != null ? wakeM - (mm(tn.e, 0) as number) : null;
    return bodyRead({ date, z: { hrv: t.z.hrv, rhr: t.z.rhr, resp: t.z.resp, sleep: t.z.sleep, stress: t.z.stress },
      hrvPct: v.hrv != null && b.hrv ? (v.hrv / b.hrv - 1) * 100 : null, rhrDiff: v.rhr != null && b.rhr != null ? v.rhr - b.rhr : null,
      hrv7: (ht?.cls as any) ?? null, hrv7Days: ht?.days ?? 0, offStreak: off, illness: illnessNow,
      loads: last7, typical, maxYear, max90, acwr, sleepH: lastNight?.sleep_h ?? null, sleepBase: sb.hours, debtH: debt ?? null, tagsYesterday: ty.map((x) => x.tag), bedLateMin, wakeEarlyMin, bedAt: tn?.s ? tn.s.slice(11, 16) : null,
      // 11/12: os 2 dias anteriores, para dizer se está melhorando ou se teve recaída
      prev: rows.slice(-3, -1).map((r) => ({ date: r.date, hrvPct: r.value.hrv != null && r.base.hrv ? (r.value.hrv / r.base.hrv - 1) * 100 : null, rhrDiff: r.value.rhr != null && r.base.rhr != null ? r.value.rhr - r.base.rhr : null, sleepH: r.value.sleep })) });
  })();

  const minsSinceSync = lastSync?.at ? Math.round((Date.now() - Date.parse(String(lastSync.at).replace(' ', 'T') + 'Z')) / 60000) : null;
  const syncIssue = await syncIssueOf(env, date, lastSync, minsSinceSync);

  return {
    date,
    rec: t.rec === null ? null : Math.round(t.rec),
    contributors: contributors(t),
    comment: comment(t, hist),
    alerts: [
      ...(illA && !read ? [illA] : []), ...extraA,
      ...alerts(t, yesterday), ...(await loadAlerts(env, date)),
    ],
    hrvTrend: await (async () => { const h = await hrvTrendOn(env, date); return h && { cls: h.cls, label: h.label, days: h.days, mean7: h.mean7, lo: h.lo, hi: h.hi }; })(),
    week: [...hist, t].slice(-7).map((r) => ({ date: r.date, rec: r.rec === null ? null : Math.round(r.rec) })),
    activities: acts.results.map((a) => {
      const z = [a.z1, a.z2, a.z3, a.z4, a.z5];
      const has = z.some((v) => v != null), inZ = z.reduce<number>((x, v) => x + (v ?? 0), 0);
      return {
        id: a.id, time: a.time, type: a.type, sport: a.sport, label: SPORT_LABEL[a.sport], name: (a as any).name ?? null, desc: (a as any).s_desc || null, min: a.min, km: a.km, avghr: a.avghr, maxhr: a.maxhr, rpe: a.rpe,
        strain: a.strain == null ? null : Math.round(a.strain),
        zones: has ? [Math.max(0, (a.min ?? 0) - inZ), ...z.map((v) => v ?? 0)].map((m) => Math.round(m)) : null,
      };
    }),
    feel: feel?.value ?? null,
    pain: await (async () => {
      const { results } = await env.DB.prepare('SELECT date, kind, sport, level FROM pains WHERE date BETWEEN ?1 AND ?2 ORDER BY date').bind(addDays(date, -6), date).all<{ date: string; kind: string; sport: string | null; level: number }>();
      return { today: results.find((r) => r.date === date) ?? null, recent: results };
    })(),
    habits: { defs: HABITS, on: tagRows.map((t) => t.tag) },
    illness: ill ? { start: ill.start, days: daysBetween(ill.start, date) + 1 } : null,
    load: { ...ln, ...dayExtra },
    ready,
    // manhã sem a noite: Prontidão de ontem, apagada na tela
    readyPrev: ready.score == null && date === brtToday() ? (await readyOn(env, addDays(date, -1))).score : null,
    day: (() => {
      const recR = t.rec == null ? null : Math.round(t.rec);
      const trend = recTrend([...hist, t].slice(-7).map((r) => ({ date: r.date, rec: r.rec == null ? null : Math.round(r.rec) })));
      const target = strainTargetV2({
        ...ln.tgt, recToday: ready.score == null ? recR : Math.round(ready.score), verdictLevel: verdict7?.level ?? null, zoneKey: ln.zone?.key ?? null,
        plannedToday: planned.length ? planned.reduce((a, x) => a + (x.strain ?? 0), 0) : null,
      });
      const hl = dayHeadline({
        date, ready: ready.score, rec: recR, parts: ready.parts, trend, planned, target: target ? dayLoad(target.target, moveTyp ?? 0, readyForF) : null,
        sleepH: lastNight?.sleep_h ?? null, sleepBase: sb.hours, debtH: debt, raceDays: daysBetween(date, RACE.date),
        illness: illnessNow, hasWeekPlan, phase: seasonNow,
      });
      // meta na mesma régua do Strain do dia: + movimento típico, × o mesmo fator da Prontidão
      const targetOut = target ? { ...target, targetDay: Math.round(dayLoad(target.target, moveTyp ?? 0, readyForF) * 10) / 10 } : target;
      // a leitura do corpo manda na frase quando explica um dia fora do normal (prova, doença, motivo no registro)
      // 11/12: doente (marcado ou pelos dados) não mostra meta de Strain
      const sickNow = read?.state === 'doenca' || illnessNow || !!ill;
      const metaW = sickNow ? [] : (hl?.why ?? []).filter((w) => /^Meta/.test(w));
      if (read && read.tone !== 'ok' && !(i_raceDay(date))) return { summary: read.title, why: [read.lines[0], ...metaW], trend, target: targetOut, tone: read.tone };
      return { summary: hl?.title ?? dailySummary(recR, ln.zone?.key ?? null), why: [...(hl?.why ?? []).filter((w) => !/^Meta/.test(w)), ...(read?.lines.length ? [read.lines[0]] : []), ...metaW], trend, target: targetOut };
    })(),
    planned,
    phase, tomorrow, experiment, read,
    coachReview: await (async () => { const r = await getSetting<{ last: string }>(env, 'coach_review'); return { last: r?.last ?? null, due: !r?.last || daysBetween(r.last, date) >= 3 }; })(),
    sleep: {
      night: lastNight && { hours: lastNight.sleep_h, start: lastNight.sleep_start?.slice(11) ?? null, end: lastNight.sleep_end?.slice(11) ?? null },
      napYesterday: yesterdayNap,
      debt: debt == null ? null : Math.round(debt * 100) / 100,
      level: debtLevel(debt),
      personalNeed: Math.round(need * 100) / 100,
      base: { hours: sb.hours, month: sb.month, n: sb.n, fallback: sb.fallback, below7: sb.below7, above7: sb.above7 },
      need: sleepNeedTonight(need, debt, ln.strain, lastNight?.nap_h ?? null, heavy),
      regularity: regularity(nights),
      regularityScore: regularityScore(nights),
      bedtime: bedtimeTarget(nights, sleepNeedTonight(need, debt, ln.strain, lastNight?.nap_h ?? null, heavy).total, addDays(date, 1)),
    },
    isToday: date === brtToday(),
    race: { ...RACE, days: daysBetween(date, RACE.date), raceWeek: daysBetween(date, RACE.date) <= 6 && daysBetween(date, RACE.date) >= -1 },
    // app busca sozinho ao abrir quando a noite de hoje ainda não está no banco
    needsSync: date === brtToday() && !(await hasTonight(env, date)),
    // menos de 30 noites com HRV: o REC ainda não tem base; o app aponta para "Puxar histórico"
    needsHistory: ((await env.DB.prepare('SELECT COUNT(*) n FROM daily_metrics WHERE hrv IS NOT NULL').first<{ n: number }>())?.n ?? 0) < 30,
    shadowMode: true, // primeiras 6–8 semanas: REC não decide treino
    lastSync,
    minsSinceSync,
    syncIssue,
  };
}

// --- clima de Aracaju no dia da prova (F4) ---
async function weatherPayload(env: Env) {
  const today = brtToday();
  const days = daysBetween(today, RACE.date);
  const mode = days <= 15 ? 'previsao' : 'historico';
  type Cache = { at: number; mode: string; rows: HourRow[]; years?: number };
  const c = await getSetting<Cache>(env, 'weather');
  const ttl = mode === 'previsao' ? 3 * 3600e3 : 30 * 86400e3;
  if (c && c.mode === mode && Date.now() - c.at < ttl && c.rows.length) return { mode, days, rows: c.rows, years: c.years ?? null, cached: true, availableFrom: addDays(RACE.date, -15) };
  const q = `latitude=${ARACAJU.lat}&longitude=${ARACAJU.lon}&timezone=${encodeURIComponent(ARACAJU.tz)}`;
  let rows: HourRow[] = [], years: number | undefined;
  try {
    if (mode === 'previsao') {
      const r = await fetch(`https://api.open-meteo.com/v1/forecast?${q}&hourly=temperature_2m,apparent_temperature,relative_humidity_2m,precipitation_probability,wind_speed_10m,uv_index&start_date=${RACE.date}&end_date=${RACE.date}`);
      if (r.ok) rows = parseForecast(await r.json(), RACE.date);
    } else {
      const y0 = Number(today.slice(0, 4)) - 1, md = RACE.date.slice(5);
      const yrs = Array.from({ length: 10 }, (_, i) => y0 - i);
      const res = await Promise.all(yrs.map(async (y) => {
        const mid = `${y}-${md}`;
        const r = await fetch(`https://archive-api.open-meteo.com/v1/archive?${q}&hourly=temperature_2m,relative_humidity_2m,wind_speed_10m,precipitation&start_date=${addDays(mid, -7)}&end_date=${addDays(mid, 7)}`);
        return r.ok ? r.json() : null;
      }));
      const ok = res.filter(Boolean);
      rows = climatology(ok); years = ok.length;
    }
  } catch { /* sem rede: devolve o cache antigo, se houver */ }
  if (!rows.length) return c ? { mode: c.mode, days, rows: c.rows, years: c.years ?? null, cached: true, stale: true, availableFrom: addDays(RACE.date, -15) } : { mode, days, rows: [], error: 'sem_resposta', availableFrom: addDays(RACE.date, -15) };
  await setSetting(env, 'weather', { at: Date.now(), mode, rows, years });
  return { mode, days, rows, years: years ?? null, cached: false, availableFrom: addDays(RACE.date, -15) };
}

// --- base de sono pela resposta do HRV (refeita uma vez por mês, guardada em settings) ---
type SleepBase = { month: string; hours: number; n: number; fallback: boolean; below7: number | null; above7: number | null };
async function sleepBase(env: Env, date: string): Promise<SleepBase> { return memo(`sb:${date}`, () => sleepBase0(env, date)); }
async function sleepBase0(env: Env, date: string): Promise<SleepBase> {
  const month = date.slice(0, 7);
  const c = await getSetting<SleepBase>(env, 'sleep_base');
  if (c && c.month === month) return c;
  const to = `${month}-01`, from = addDays(to, -260);
  const { results } = await env.DB.prepare('SELECT date, hrv, sleep_h FROM daily_metrics WHERE date >= ?1 AND date < ?2').bind(from, to).all<{ date: string; hrv: number | null; sleep_h: number | null }>();
  const m = new Map(results.map((r) => [r.date, r]));
  const rows = [];
  for (let d = from; d < to; d = addDays(d, 1)) rows.push(m.get(d) ?? { date: d, hrv: null, sleep_h: null });
  const r = responseNeed(rows);
  const out = { month, ...r };
  await setSetting(env, 'sleep_base', out);
  return out;
}

// --- um treino, para o cartão de compartilhar ---
async function activityPayload(env: Env, id: string, req?: Request) {
  await ensureSchema(env);
  const a = await env.DB.prepare(`SELECT *, ${STRAIN_SQL} strain FROM activities WHERE id = ?1`).bind(id).first<Record<string, any>>();
  if (!a) return null;
  const rec = await env.DB.prepare('SELECT rec FROM rec_daily WHERE date = ?1').bind(a.date).first<{ rec: number | null }>();
  const recNext = await env.DB.prepare('SELECT rec FROM rec_daily WHERE date = ?1').bind(addDays(a.date, 1)).first<{ rec: number | null }>();
  const ln = await loadOn(env, a.date);
  // sessão do plano daquele dia, mesma modalidade
  const plan = req ? await (async () => {
    const pl = await readPlan(env, req, mondayOf(a.date));
    const p = (pl?.dias?.[a.date] ?? []).find((x) => normSport(x.modalidade) === a.sport);
    if (!p) return null;
    const rates = await strainRates(env, a.date);
    const idx = (pl?.dias?.[a.date] ?? []).indexOf(p);
    const fu = (await getSetting<FuelUnits>(env, 'fuel_units')) ?? FUEL_DEFAULT;
    return { titulo: p.titulo ?? null, minutos: p.minutos ?? null, zona: p.zona ?? null, detalhe: p.detalhe ?? null, blocos: p.blocos ?? null, nota: p.nota ?? null, strain: plannedStrainEst(p, rates).v, idx, fuel: fuelPlan(p.minutos, p.zona, !!p.chave, fu) };
  })() : null;
  // análises de 01/12: clima (corrida na rua), métricas do arquivo, corrida depois da bike, candidato a teste de limiar
  if (a.sport === 'corrida' && !INDOOR.test(a.type ?? '')) await heatFill(env, a.date, a.date).catch(() => 0);
  const met = await env.DB.prepare('SELECT * FROM act_metrics WHERE id = ?1').bind(id).first<Record<string, any>>();
  const brick = a.sport === 'corrida' ? await (async () => {
    const [{ results: bk }, { results: fr }, { results: hm }] = await Promise.all([
      env.DB.prepare("SELECT date, time, min FROM activities WHERE sport = 'bike' AND date = ?1").bind(a.date).all<{ date: string; time: string | null; min: number }>(),
      env.DB.prepare("SELECT id, date, time, type, min, km, avghr FROM activities WHERE sport = 'corrida' AND date BETWEEN ?1 AND ?2 AND min >= 10 AND km > 0").bind(addDays(a.date, -120), addDays(a.date, -1)).all<RunRow>(),
      env.DB.prepare("SELECT m.id, m.heat_pct FROM act_metrics m JOIN activities x ON x.id = m.id WHERE x.sport = 'corrida' AND x.date BETWEEN ?1 AND ?2 AND m.heat_pct IS NOT NULL").bind(addDays(a.date, -120), a.date).all<{ id: string; heat_pct: number }>(),
    ]);
    if (!bk.length) return null;
    const { results: bkAll } = await env.DB.prepare("SELECT date, time, min FROM activities WHERE sport = 'bike' AND date BETWEEN ?1 AND ?2").bind(addDays(a.date, -120), a.date).all<{ date: string; time: string | null; min: number }>();
    const isB = (r: RunRow) => bkAll.some((b) => b.date === r.date && b.time && r.time && Math.abs(toSec(r.time)! - (toSec(b.time)! + b.min * 60)) <= 20 * 60);
    const heat = new Map(hm.map((h) => [h.id, h.heat_pct]));
    return brickOf(a as RunRow, bk, fr.filter((r) => !isB(r) && !INDOOR.test(r.type ?? '')).map((r) => ({ ...r, pct: heat.get(r.id) ?? null })), heat);
  })() : null;
  const txt = `${plan?.titulo ?? ''} ${plan?.detalhe ?? ''} ${JSON.stringify(plan?.blocos ?? '')} ${a.s_name ?? a.name ?? ''}`;
  const testCandidate = (a.sport === 'corrida' || a.sport === 'bike') && (a.min ?? 0) >= 30 && (a.min ?? 0) <= 90 && /teste|limiar|threshold|\btest\b|\btt\b/i.test(txt);
  const thr = await env.DB.prepare('SELECT * FROM thresholds WHERE sport = ?1 ORDER BY date DESC LIMIT 1').bind(a.sport).first<Record<string, any>>();
  const fuelDone = plan?.fuel ? await env.DB.prepare('SELECT done FROM fuel_log WHERE date = ?1 AND idx = ?2').bind(a.date, plan.idx).first<{ done: string }>() : null;
  const z = [a.z1, a.z2, a.z3, a.z4, a.z5];
  const has = z.some((v) => v != null), inZ = z.reduce((x: number, v: number | null) => x + (v ?? 0), 0);
  const active = a.kcal != null ? (a.kcal_bmr != null ? a.kcal - a.kcal_bmr : a.kcal) : null;
  const { results: past } = await env.DB.prepare(`SELECT id, date, type, min, km, avghr, ${STRAIN_SQL} strain FROM activities WHERE sport = ?1 AND date BETWEEN ?2 AND ?3 AND min >= 10`)
    .bind(a.sport, addDays(a.date, -365), a.date).all<{ id: string; date: string; type: string | null; min: number; km: number | null; avghr: number | null; strain: number | null }>();
  const insights = workoutInsights({ id: a.id, date: a.date, type: a.type, min: a.min ?? 0, km: a.km, avghr: a.avghr, strain: a.strain, sport: a.sport, label: SPORT_LABEL[a.sport as Sport] }, past);
  return {
    insights,
    id: a.id, date: a.date, time: a.time, type: a.type, sport: a.sport as Sport, label: SPORT_LABEL[a.sport as Sport], name: a.s_name ?? a.name ?? null, desc: a.s_desc || null, stravaId: a.s_id ?? null, relEffort: a.s_re ?? null,
    indoor: /indoor|virtual|treadmill|trainer|pool/i.test(a.type ?? ''),
    min: a.min, km: a.km, avghr: a.avghr, maxhr: a.maxhr, rpe: a.rpe,
    kcal: active == null ? null : Math.round(active), kcalActive: a.kcal_bmr != null,
    elev: a.elev == null ? null : Math.round(a.elev), speed: a.speed, maxspeed: a.maxspeed, power: a.power == null ? null : Math.round(a.power),
    cadence: a.cadence == null ? null : Math.round(a.cadence), teAer: a.te_aer, teAna: a.te_ana,
    strain: a.strain == null ? null : Math.round(a.strain),
    strainVsDay: ln.fitness ? Math.round((a.strain ?? 0) / ln.fitness * 100) / 100 : null,
    zones: has ? [Math.max(0, (a.min ?? 0) - inZ), ...z.map((v) => v ?? 0)].map((m) => Math.round(m)) : null,
    rec: rec?.rec == null ? null : Math.round(rec.rec),
    ready: rec?.rec == null ? null : (await readyOn(env, a.date, rec.rec)).score,
    recNext: recNext?.rec == null ? null : Math.round(recNext.rec),
    form: ln.formPct, formZone: ln.zone && { key: ln.zone.key, label: ln.zone.label },
    garminLoad: a.load == null ? null : Math.round(a.load), teLabel: a.te_label ?? null,
    fitness: ln.fitness, plan,
    metrics: met ? { hrr60: met.hrr60, hrrN: met.hrr_n, decoup: met.decoup, hrA: met.dur_hra, hrB: met.dur_hrb, temp: met.temp, dew: met.dew, heatPct: met.heat_pct, analyzed: !!met.fit_at } : null,
    brick, testCandidate, threshold: thr ?? null, fuelDone: fuelDone?.done ?? null,
  };
}

// --- aclimatação ao calor (F3) ---
// Sessão no calor = treino feito que (a) o plano marcou como calor ("calor": true, título "Calor …" ou "cobre o calor"),
// ou (b) foi na rua com temperatura média ≥ 28 °C em Brasília durante o treino (Open-Meteo, cache de 6 h).
const BSB = { lat: -15.79, lon: -47.88 };
async function bsbTemps(env: Env): Promise<Record<string, number> | null> {
  type C = { at: number; t: Record<string, number> };
  const c = await getSetting<C>(env, 'bsb_temp');
  if (c && Date.now() - c.at < 6 * 3600e3) return c.t;
  try {
    const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${BSB.lat}&longitude=${BSB.lon}&hourly=temperature_2m&past_days=31&forecast_days=1&timezone=America%2FSao_Paulo`);
    if (!r.ok) return c?.t ?? null;
    const j = await r.json<any>();
    const t: Record<string, number> = {};
    (j?.hourly?.time ?? []).forEach((k: string, i: number) => { const v = j.hourly.temperature_2m?.[i]; if (typeof v === 'number') t[k.slice(0, 13)] = v; });
    await setSetting(env, 'bsb_temp', { at: Date.now(), t });
    return t;
  } catch { return c?.t ?? null; }
}
async function heatPayload(env: Env, req: Request) {
  const today = brtToday(), from = addDays(today, -20);
  const { results: acts } = await env.DB.prepare(`SELECT id, date, time, type, sport, min FROM activities WHERE date BETWEEN ?1 AND ?2 AND min >= 20 ORDER BY date, time`)
    .bind(from, today).all<{ id: string; date: string; time: string | null; type: string; sport: Sport; min: number }>();
  const plans = new Map<string, Plan | null>();
  const planFor = async (d: string) => { const m = mondayOf(d); if (!plans.has(m)) plans.set(m, await readPlan(env, req, m)); return plans.get(m); };
  const temps = await bsbTemps(env);
  const out: { date: string; sport: Sport; label: string; min: number; why: string; temp: number | null }[] = [];
  for (const a of acts) {
    const pl = (await planFor(a.date))?.dias?.[a.date] ?? [];
    const heatPlan = pl.find((p) => normSport(p.modalidade) === a.sport && ((p as any).calor === true || /^calor\b/i.test(p.titulo ?? '') || /cobre o calor/i.test(p.detalhe ?? '')));
    let temp: number | null = null;
    if (temps && a.time && !/indoor|virtual|treadmill|trainer|pool|lap_swim/i.test(a.type)) {
      const h0 = Number(a.time.slice(0, 2)), h1 = Math.min(23, Math.floor(h0 + (Number(a.time.slice(3, 5)) + a.min) / 60));
      const vs: number[] = []; for (let h = h0; h <= h1; h++) { const v = temps[`${a.date}T${String(h).padStart(2, '0')}`]; if (v != null) vs.push(v); }
      if (vs.length) temp = Math.round((vs.reduce((x, y) => x + y, 0) / vs.length) * 10) / 10;
    }
    const hot = temp != null && temp >= 28;
    if (heatPlan || hot) out.push({ date: a.date, sport: a.sport, label: SPORT_LABEL[a.sport], min: Math.round(a.min), why: heatPlan ? (heatPlan.titulo ?? 'sessão de calor do plano') : `rua a ${String(temp).replace('.', ',')} °C`, temp });
  }
  const last14 = out.filter((x) => x.date >= addDays(today, -13));
  const last = out[out.length - 1];
  return {
    sessions: last14.reverse(), count14: last14.length, minutes14: last14.reduce((a, x) => a + x.min, 0),
    daysSince: last ? daysBetween(last.date, today) : null, weather: !!temps,
  };
}

async function verdictOn(env: Env, date: string, zoneKey: string | null) {
  const { results: zr } = await env.DB.prepare('SELECT date, z_hrv, z_rhr, z_sleep, z_resp, z_stress FROM rec_daily WHERE date BETWEEN ?1 AND ?2 ORDER BY date')
    .bind(addDays(date, -6), date).all<Record<string, number | null>>();
  return recoveryVerdict(zr.map((r) => ({ date: r.date as unknown as string, z: { hrv: r.z_hrv, rhr: r.z_rhr, sleep: r.z_sleep, resp: r.z_resp, stress: r.z_stress }, raw: {} })),
    { zoneKey, fatigueAboveDays: 0, hrvBase: null, rhrBase: null, sleepNeed: 7.5 });
}

// --- I1 + I2: foco da carga e status de treino ---
async function loadInsightsPayload(env: Env) {
  const today = brtToday();
  const ln = await loadOn(env, today);
  const h = await hrvTrendOn(env, today);
  const v7 = await verdictOn(env, today, ln.zone?.key ?? null);
  const status = trainingStatus({ fitness4w: ln.fitness4w, acwr: ln.tgt.acwr, formPct: ln.formPct, hrvCls: h?.cls ?? null, recovery: v7?.level ?? null });
  const { results } = await env.DB.prepare(`SELECT min, z1, z2, z3, z4, z5 FROM activities WHERE date BETWEEN ?1 AND ?2 AND sport <> 'academia'`)
    .bind(addDays(today, -27), today).all<{ min: number | null; z1: number | null; z2: number | null; z3: number | null; z4: number | null; z5: number | null }>();
  const focus = loadFocus(results.map((r) => ({ min: r.min, z: [r.z1, r.z2, r.z3, r.z4, r.z5] })));
  return { status: { ...status, hrv: h ? h.label : null }, focus };
}

// --- I5: estresse acumulado em 31 dias ---
async function stress31Payload(env: Env) {
  const today = brtToday(), from = addDays(today, -30);
  const { results: z } = await env.DB.prepare('SELECT z_hrv, z_rhr, z_sleep, z_stress FROM rec_daily WHERE date BETWEEN ?1 AND ?2').bind(from, today)
    .all<{ z_hrv: number | null; z_rhr: number | null; z_sleep: number | null; z_stress: number | null }>();
  const { results: nights } = await env.DB.prepare('SELECT date, sleep_h, sleep_start, sleep_end FROM daily_metrics WHERE date BETWEEN ?1 AND ?2 ORDER BY date')
    .bind(addDays(today, -140), today).all<SleepNight>();
  const irr = irregularNights(nights);
  const pct = (xs: { irregular: boolean }[]) => (xs.length >= 10 ? Math.round((xs.filter((x) => x.irregular).length / xs.length) * 100) : null);
  const loads = await dailyLoads(env, addDays(today, -400), today);
  const p = pmc(loads).filter((d) => d.date >= from);
  const r = cumulativeStress({
    z: { hrv: z.map((x) => x.z_hrv), rhr: z.map((x) => x.z_rhr), sleep: z.map((x) => x.z_sleep), stress: z.map((x) => x.z_stress) },
    irregularPct: pct(irr.filter((x) => x.date >= from)), irregularPctBefore: pct(irr.filter((x) => x.date < from && x.date >= addDays(from, -90))),
    fatigueAboveDays: p.filter((d) => d.fatigue > d.fitness).length,
  });
  return r;
}

// --- diagnóstico da tela Garmin (04/11): o que tem, o que falta e a ordem para completar ---
// "fetched" guarda os intervalos já pedidos à API: um dia sem dado que a Garmin não tem não vira pendência eterna.
const HISTORY_FROM = '2025-05-01';
type Ranges = [string, string][];
async function markFetched(env: Env, kind: 'days' | 'acts', from: string, to: string) {
  const f = (await getSetting<{ days?: Ranges; acts?: Ranges }>(env, 'fetched')) ?? {};
  const all = [...(f[kind] ?? []), [from, to] as [string, string]].sort((a, b) => a[0].localeCompare(b[0]));
  const out: Ranges = [];
  for (const r of all) {
    const last = out[out.length - 1];
    if (last && r[0] <= addDays(last[1], 1)) { if (r[1] > last[1]) last[1] = r[1]; } else out.push([r[0], r[1]]);
  }
  f[kind] = out; await setSetting(env, 'fetched', f);
}
const inRanges = (d: string, rs: Ranges) => rs.some(([a, b]) => d >= a && d <= b);
function windows(dates: string[], len: number, today: string): Ranges {
  const out: Ranges = [];
  for (const d of [...dates].sort()) {
    if (out.length && d <= out[out.length - 1][1]) continue;
    const end = addDays(d, len - 1);
    out.push([d, end > today ? today : end]);
  }
  return out;
}
async function diagPayload(env: Env) {
  await ensureSchema(env);
  const today = brtToday(), yest = addDays(today, -1);
  const fetched = (await getSetting<{ days?: Ranges; acts?: Ranges }>(env, 'fetched')) ?? {};
  const fd = fetched.days ?? [], fa = fetched.acts ?? [];
  const last = await env.DB.prepare('SELECT at, status, detail FROM sync_log ORDER BY id DESC LIMIT 1').first<{ at: string; status: string; detail: string }>();
  const okSync = await env.DB.prepare("SELECT at FROM sync_log WHERE status != 'erro' ORDER BY id DESC LIMIT 1").first<{ at: string }>();
  const mins = (at?: string) => (at ? Math.round((Date.now() - Date.parse(at.replace(' ', 'T') + 'Z')) / 60000) : null);

  const t = await env.DB.prepare('SELECT hrv, rhr, sleep_h, resp FROM daily_metrics WHERE date = ?1').bind(today).first<Record<string, number | null>>();
  const y = await env.DB.prepare('SELECT stress FROM daily_metrics WHERE date = ?1').bind(yest).first<{ stress: number | null }>();
  const noite = { hrv: t?.hrv != null, rhr: t?.rhr != null, sleep: t?.sleep_h != null, resp: t?.resp != null, stress: y?.stress != null };

  // dias: sem linha nenhuma e ainda não pedidos à API (até ontem)
  const { results: dr } = await env.DB.prepare('SELECT date, sleep_h, sleep_start FROM daily_metrics WHERE date >= ?1').bind(HISTORY_FROM).all<{ date: string; sleep_h: number | null; sleep_start: string | null }>();
  const have = new Set(dr.map((r) => r.date));
  const missDays: string[] = [];
  for (let d = HISTORY_FROM; d <= yest; d = addDays(d, 1)) if (!have.has(d) && !inRanges(d, fd)) missDays.push(d);
  const lastHole: string[] = []; // dias sem dado mesmo depois de pedir (relógio fora do pulso etc.), últimos 120
  for (let d = addDays(today, -120); d <= yest; d = addDays(d, 1)) if (!have.has(d) && inRanges(d, fd)) lastHole.push(d);
  // horários de sono (só vêm pela API): últimos 90 dias com sono e sem horário, ainda não pedidos
  const from90 = addDays(today, -89);
  const missTimes = dr.filter((r) => r.date >= from90 && r.date <= yest && r.sleep_h != null && !r.sleep_start && !inRanges(r.date, fd)).map((r) => r.date);

  // treinos: linhas do arquivo inicial (sem id da Garmin) no último ano, ainda não pedidas
  const from365 = addDays(today, -365);
  const { results: ar } = await env.DB.prepare("SELECT date FROM activities WHERE date >= ?1 AND id GLOB '*[^0-9]*'").bind(from365).all<{ date: string }>();
  const missActs = ar.map((r) => r.date).filter((d) => !inRanges(d, fa));
  const actsTotal = await env.DB.prepare('SELECT COUNT(*) n FROM activities WHERE date >= ?1').bind(from365).first<{ n: number }>();

  // zonas
  const { results: zs } = await env.DB.prepare(`SELECT CASE WHEN id GLOB '*[^0-9]*' THEN 'sem_id' ELSE COALESCE(z_src, 'pendente') END s, COUNT(*) n FROM activities WHERE sport IN ('bike','corrida','natacao','hyrox') AND date >= ?1 AND date < '2026-11-03' GROUP BY 1`).bind(from365).all<{ s: string; n: number }>();
  const { results: ze } = await env.DB.prepare("SELECT z_err e, COUNT(*) n FROM activities WHERE z_src = 'erro' GROUP BY 1 ORDER BY 2 DESC LIMIT 3").all<{ e: string; n: number }>();

  // REC: dias com HRV e sono que nunca passaram pelo cálculo
  const { results: rr } = await env.DB.prepare(`SELECT d.date FROM daily_metrics d LEFT JOIN rec_daily r ON r.date = d.date
    WHERE d.date >= '2025-09-15' AND d.date <= ?1 AND d.hrv IS NOT NULL AND d.sleep_h IS NOT NULL AND r.date IS NULL ORDER BY d.date`).bind(today).all<{ date: string }>();
  const recTo = windows(rr.map((r) => r.date), 60, today).map((w) => w[1]);

  const intr = await env.DB.prepare('SELECT MAX(date) d FROM intraday').first<{ d: string | null }>();
  const fage = await getSetting<{ fitnessAge: number | null; error?: string; month: string }>(env, 'fitness_age');
  const sb = await getSetting<{ month: string; hours: number; fallback: boolean }>(env, 'sleep_base');
  const counts = await env.DB.prepare(`SELECT COUNT(*) n, MIN(date) first, SUM(hrv IS NOT NULL) hrv FROM daily_metrics`).first<{ n: number; first: string; hrv: number }>();
  const recs = await env.DB.prepare('SELECT COUNT(*) n FROM rec_daily WHERE rec IS NOT NULL').first<{ n: number }>();

  return {
    hoje: today, hasKey: hasKey(env),
    sync: { at: last?.at ?? null, status: last?.status ?? null, detail: last?.detail ?? null, mins: mins(last?.at), okMins: mins(okSync?.at) },
    noite,
    dias: { n: counts?.n ?? 0, first: counts?.first ?? null, hrv: counts?.hrv ?? 0, falta: missDays.length, janelas: windows(missDays, 14, yest), buracos: lastHole.length },
    horarios: { falta: missTimes.length, janelas: windows(missTimes, 14, yest) },
    treinos: { total: actsTotal?.n ?? 0, falta: missActs.length, janelas: windows(missActs, 31, today) },
    zonas: { states: Object.fromEntries(zs.map((x) => [x.s, x.n])), erros: ze },
    rec: { n: recs?.n ?? 0, falta: rr.length, ate: recTo },
    extras: { linhaDoTempo: intr?.d ?? null, idadeFitness: fage ?? null, baseSono: sb ?? null },
  };
}

// --- I6: idade fitness (Garmin, cache mensal) e VO2máx das atividades ---
async function fitnessAgePayload(env: Env) {
  const today = brtToday();
  type FA = { month: string; fitnessAge: number | null; chronologicalAge: number | null; achievable: number | null; previous?: number | null; vo2?: number | null; error?: string; at?: number };
  let fa = await getSetting<FA>(env, 'fitness_age');
  // erro: tenta de novo depois de 1 h; sem erro: atualiza uma vez por dia (o VO2máx dos componentes muda com os treinos)
  if (!fa || fa.month !== today.slice(0, 7) || (fa.error && Date.now() - (fa.at ?? 0) > 3600e3) || (!fa.error && Date.now() - (fa.at ?? 0) > 864e5)) {
    try { fa = { month: today.slice(0, 7), ...(await fetchFitnessAge(env, today)), at: Date.now() }; }
    catch (e) { fa = { month: today.slice(0, 7), fitnessAge: null, chronologicalAge: null, achievable: null, error: garminMsg(e), at: Date.now() }; }
    await setSetting(env, 'fitness_age', fa);
  }
  const { results } = await env.DB.prepare(`SELECT date, sport, vo2 FROM activities WHERE vo2 IS NOT NULL AND date >= ?1 ORDER BY date`).bind(addDays(today, -365)).all<{ date: string; sport: Sport; vo2: number }>();
  // reserva (05/11): a lista de atividades da chave pessoal pode não trazer VO2máx; o perfil traz o valor atual.
  // Guarda um ponto por dia (vo2_hist) para a série crescer com o tempo.
  type VH = Record<string, { run: number | null; bike: number | null }>;
  const hist = (await getSetting<VH>(env, 'vo2_hist')) ?? {};
  if (!hist[today] && hasKey(env)) {
    let v: { run: number | null; bike: number | null } = { run: null, bike: null };
    try { v = await fetchProfileVo2(env); } catch { /* sem perfil */ }
    if (v.run == null && fa?.vo2 != null) v.run = fa.vo2; // VO2máx da idade fitness (o mesmo da corrida no Garmin Connect)
    if (v.run != null || v.bike != null) { hist[today] = v; await setSetting(env, 'vo2_hist', hist); }
  }
  const fromHist = (k: 'run' | 'bike') => Object.entries(hist).filter(([, v]) => v[k] != null).sort(([a], [b]) => a.localeCompare(b)).map(([date, v]) => ({ date, vo2: v[k] as number }));
  const series = (sp: Sport, k: 'run' | 'bike') => { const a = results.filter((r) => r.sport === sp).map((r) => ({ date: r.date, vo2: r.vo2 })); return a.length ? a : fromHist(k); };
  // estimativa própria (05/11): VO2máx de corrida pelo pace e FC das corridas (Daniels + Swain, o mesmo das previsões), um ponto por semana
  // todo o histórico de corridas: começa na primeira semana com 3+ corridas na janela
  const firstRun = (await env.DB.prepare("SELECT MIN(date) d FROM activities WHERE sport = 'corrida'").first<{ d: string | null }>())?.d ?? addDays(today, -364);
  const { runs } = await runVdots(env, addDays(firstRun, -1), today);
  const est: { date: string; vo2: number | null }[] = [];
  const back = Math.ceil(daysBetween(firstRun, today) / 7) * 7;
  for (let d = addDays(today, -back); d <= today; d = addDays(d, 7)) { const v = vdotOn(d, runs); if (v && v.n >= 3) est.push({ date: d, vo2: Math.round(v.vdot * 10) / 10 }); else if (est.length) est.push({ date: d, vo2: null }); /* semana sem corridas suficientes: buraco na linha */ }
  const lastEst = vdotOn(today, runs);
  if (lastEst && est.at(-1)?.date !== today) est.push({ date: today, vo2: Math.round(lastEst.vdot * 10) / 10 });
  return { fitnessAge: fa, vo2: { corrida: series('corrida', 'run'), bike: series('bike', 'bike') }, est };
}

// --- linha do tempo do dia: sono, treinos e curvas de FC/estresse (Garmin, guardadas por dia) ---
async function timelinePayload(env: Env, date: string) {
  const today = brtToday();
  type C = { at: number; hr: [number, number][]; stress: [number, number][] | null };
  const row = await env.DB.prepare('SELECT at, body FROM intraday WHERE date = ?1').bind(date).first<{ at: number; body: string }>();
  let c: C | null = row ? { at: row.at, ...JSON.parse(row.body) } : null;
  const stale = !c || (date >= addDays(today, -1) && Date.now() - c.at > 30 * 60e3);
  let error: string | null = null;
  if (stale && hasKey(env)) {
    try {
      const f = await fetchIntraday(env, date);
      // reduz para médias de 5 min, em minutos do dia (horário de Brasília)
      const bin = (v: [number, number][]) => {
        const m = new Map<number, number[]>();
        for (const [ts, val] of v) { const min = Math.floor((ts / 60000 - 180) - Date.parse(date + 'T00:00:00Z') / 60000); if (min < 0 || min >= 1440) continue; const k = Math.floor(min / 5) * 5; (m.get(k) ?? m.set(k, []).get(k)!).push(val); }
        return [...m].sort((a, b) => a[0] - b[0]).map(([k, xs]) => [k, Math.round(xs.reduce((a, b) => a + b, 0) / xs.length)] as [number, number]);
      };
      c = { at: Date.now(), hr: bin(f.hr), stress: f.stress ? bin(f.stress) : null };
      if (c.hr.length || c.stress) await env.DB.prepare('INSERT OR REPLACE INTO intraday (date, at, body) VALUES (?1, ?2, ?3)').bind(date, c.at, JSON.stringify({ hr: c.hr, stress: c.stress })).run();
    } catch (e) { error = garminMsg(e); }
  }
  const mins = (stamp: string | null | undefined, day: string) => { if (!stamp) return null; const t = Date.parse(stamp.replace(' ', 'T') + 'Z'), d0 = Date.parse(day + 'T00:00:00Z'); return Math.round((t - d0) / 60000); };
  const { results: nights } = await env.DB.prepare('SELECT date, sleep_start, sleep_end FROM daily_metrics WHERE date IN (?1, ?2)').bind(date, addDays(date, 1)).all<{ date: string; sleep_start: string | null; sleep_end: string | null }>();
  const sleep = nights.map((n) => ({ start: Math.max(0, mins(n.sleep_start, date) ?? -1), end: Math.min(1440, mins(n.sleep_end, date) ?? -1) })).filter((b) => b.end > 0 && b.start < 1440 && b.end > b.start);
  const { results: acts } = await env.DB.prepare('SELECT id, time, sport, min FROM activities WHERE date = ?1 ORDER BY time').bind(date).all<{ id: string; time: string | null; sport: Sport; min: number | null }>();
  const workouts = acts.filter((a) => a.time).map((a) => ({ id: a.id, start: Number(a.time!.slice(0, 2)) * 60 + Number(a.time!.slice(3, 5)), dur: Math.round(a.min ?? 0), sport: a.sport, label: SPORT_LABEL[a.sport] }));
  return { date, hr: c?.hr ?? [], stress: c?.stress ?? null, sleep, workouts, error, isToday: date === today };
}

// --- tendência do HRV (A2) ---
async function hrvTrendOn(env: Env, date: string) { return memo(`ht:${date}`, () => hrvTrendOn0(env, date)); }
async function hrvTrendOn0(env: Env, date: string) {
  const from = addDays(date, -140);
  const { results } = await env.DB.prepare('SELECT date, hrv FROM daily_metrics WHERE date BETWEEN ?1 AND ?2').bind(from, date).all<{ date: string; hrv: number | null }>();
  const m = new Map(results.map((r) => [r.date, r.hrv]));
  const days = [];
  for (let d = from; d <= date; d = addDays(d, 1)) days.push({ date: d, hrv: m.get(d) ?? null });
  return hrvTrendNow(days);
}

// --- resumo da semana (G1) ---
async function reviewPayload(env: Env, req: Request, monday: string) {
  const sunday = addDays(monday, 6), today = brtToday();
  const end = sunday > today ? today : sunday;
  const { results: acts } = await env.DB.prepare(
    `SELECT sport, min, z1, z2, z3, z4, z5, ${STRAIN_SQL} strain FROM activities WHERE date BETWEEN ?1 AND ?2`,
  ).bind(monday, end).all<{ sport: Sport; min: number | null; z1: number | null; z2: number | null; z3: number | null; z4: number | null; z5: number | null; strain: number | null }>();
  const bySport = new Map<Sport, { hours: number; n: number }>();
  let strain = 0, hours = 0; const dist = { low: 0, mid: 0, high: 0 };
  for (const a of acts) {
    hours += (a.min ?? 0) / 60; strain += a.strain ?? 0;
    const b = bySport.get(a.sport) ?? { hours: 0, n: 0 }; b.hours += (a.min ?? 0) / 60; b.n++; bySport.set(a.sport, b);
    if (a.sport !== 'academia' && [a.z1, a.z2, a.z3, a.z4, a.z5].some((v) => v != null)) {
      const z = [a.z1, a.z2, a.z3, a.z4, a.z5].map((v) => v ?? 0), inZ = z.reduce((x, y) => x + y, 0);
      dist.low += Math.max(0, (a.min ?? 0) - inZ) + z[0] + z[1]; dist.mid += z[2]; dist.high += z[3] + z[4];
    }
  }
  const prev = await Promise.all([1, 2, 3].map(async (k) => (await dailyLoads(env, addDays(monday, -7 * k), addDays(monday, -7 * k + 6))).reduce((a, x) => a + x.load, 0)));
  const avg3 = prev.reduce((a, b) => a + b, 0) / 3;
  const { results: rd } = await env.DB.prepare('SELECT rec, v_hrv, b_hrv, v_rhr, b_rhr FROM rec_daily WHERE date BETWEEN ?1 AND ?2').bind(monday, end)
    .all<{ rec: number | null; v_hrv: number | null; b_hrv: number | null; v_rhr: number | null; b_rhr: number | null }>();
  const mean = (v: (number | null)[]) => { const x = v.filter((y): y is number => y != null); return x.length ? x.reduce((a, b) => a + b, 0) / x.length : null; };
  const { results: nights } = await env.DB.prepare('SELECT date, sleep_h, nap_h FROM daily_metrics WHERE date BETWEEN ?1 AND ?2 ORDER BY date').bind(addDays(monday, -95), end).all<SleepNight>();
  const need = (await sleepBase(env, end)).hours;
  const wk = nights.filter((n) => n.date >= monday);
  const dt = dist.low + dist.mid + dist.high;
  let text: string | null = null;
  try { const r = await env.ASSETS.fetch(new Request(new URL(`/plan/resumo-${monday}.md`, req.url))); if (r.ok) { const t = (await r.text()).trim(); if (t && !t.startsWith('<')) text = t.slice(0, 4000); } } catch {}
  const r1 = (x: number | null) => (x == null ? null : Math.round(x * 10) / 10);
  return {
    monday, sunday, complete: sunday < today || (sunday === today),
    hours: r1(hours), sessions: acts.length, strain: Math.round(strain),
    band: avg3 > 0 ? { lo: Math.round(avg3 * 0.8), hi: Math.round(avg3 * 1.3), status: strain < avg3 * 0.8 ? 'abaixo' : strain <= avg3 * 1.3 ? 'dentro' : 'acima' } : null,
    sports: [...bySport.entries()].map(([k, v]) => ({ sport: k, label: SPORT_LABEL[k], hours: r1(v.hours), n: v.n })).sort((a, b) => (b.hours ?? 0) - (a.hours ?? 0)),
    dist: dt ? { low: Math.round((dist.low / dt) * 100), mid: Math.round((dist.mid / dt) * 100), high: Math.round((dist.high / dt) * 100) } : null,
    rec: r1(mean(rd.map((x) => x.rec))),
    hrv: r1(mean(rd.map((x) => x.v_hrv))), hrvBase: r1(mean(rd.map((x) => x.b_hrv))),
    rhr: r1(mean(rd.map((x) => x.v_rhr))), rhrBase: r1(mean(rd.map((x) => x.b_rhr))),
    sleep: r1(mean(wk.map((n) => n.sleep_h))), sleepNeed: r1(need),
    text,
    highlights: await (async () => {
      // destaques da semana (04/11): melhor dia, pior noite, treino mais pesado, Prontidão × semana anterior
      const ser = await readinessSeries(env, addDays(monday, -7), end);
      const cur = ser.filter((x) => x.date >= monday && x.ready != null), prv = ser.filter((x) => x.date < monday && x.ready != null);
      const best = cur.length ? cur.reduce((a, b) => ((b.ready as number) > (a.ready as number) ? b : a)) : null;
      const nn = wk.filter((n) => n.sleep_h != null);
      const worst = nn.length ? nn.reduce((a, b) => ((b.sleep_h as number) < (a.sleep_h as number) ? b : a)) : null;
      const top = await env.DB.prepare(`SELECT id, date, sport, COALESCE(s_name, name) name, min, ${STRAIN_SQL} strain FROM activities WHERE date BETWEEN ?1 AND ?2 ORDER BY strain DESC LIMIT 1`).bind(monday, end).first<{ id: string; date: string; sport: Sport; name: string | null; min: number; strain: number | null }>();
      return {
        best: best && { date: best.date, ready: best.ready },
        worstNight: worst && { date: worst.date, h: r1(worst.sleep_h) },
        heaviest: top && top.strain != null ? { id: top.id, date: top.date, sport: top.sport, label: top.name || SPORT_LABEL[top.sport], min: Math.round(top.min ?? 0), strain: Math.round(top.strain) } : null,
        ready: cur.length ? Math.round(mean(cur.map((x) => x.ready))!) : null, readyPrev: prv.length ? Math.round(mean(prv.map((x) => x.ready))!) : null,
        days: ser.filter((x) => x.date >= monday).map((x) => ({ date: x.date, ready: x.ready, strain: x.strain })),
      };
    })(),
  };
}

// --- O que mexe no meu REC (E2 + C2) ---
async function habitsPayload(env: Env) {
  await ensureSchema(env);
  const today = brtToday();
  const from = addDays(today, -180);
  const { results: recs } = await env.DB.prepare('SELECT date, rec FROM rec_daily WHERE date BETWEEN ?1 AND ?2').bind(from, today).all<{ date: string; rec: number | null }>();
  const recBy = new Map(recs.map((r) => [r.date, r.rec]));
  const { results: tags } = await env.DB.prepare('SELECT date, tag FROM habit_tags WHERE date >= ?1').bind(from).all<{ date: string; tag: string }>();
  const first = tags.reduce<string | null>((a, t) => (a == null || t.date < a ? t.date : a), null);
  const rows = [];
  if (first) {
    // dias desde o primeiro uso do diário até ontem; o REC lido é o da manhã seguinte
    const days: string[] = [];
    for (let d = first; d < today; d = addDays(d, 1)) days.push(d);
    const has = new Set(tags.map((t) => `${t.date}|${t.tag}`));
    for (const h of HABITS) rows.push(impact(h.key, h.label, days.map((d) => ({ flag: has.has(`${d}|${h.key}`), rec: recBy.get(addDays(d, 1)) ?? null }))));
  }
  // horário de sono irregular (automático, sem marcar): a noite que termina no dia D afeta o REC de D
  const { results: nights } = await env.DB.prepare('SELECT date, sleep_h, sleep_start, sleep_end FROM daily_metrics WHERE date BETWEEN ?1 AND ?2 ORDER BY date')
    .bind(addDays(from, -20), today).all<SleepNight>();
  const irr = irregularNights(nights).filter((x) => x.date >= from);
  const auto = impact('irregular', 'Horário de sono irregular (± 1 h do seu normal)', irr.map((x) => ({ flag: x.irregular, rec: recBy.get(x.date) ?? null })), true);
  const marked = rows.filter((r) => r.with.n > 0);
  return {
    illness: await illList(env, addDays(today, -730)),
    since: first, minDays: 5,
    rows: [...marked.sort((a, b) => (b.ready ? 1 : 0) - (a.ready ? 1 : 0) || Math.abs(b.diff ?? 0) - Math.abs(a.diff ?? 0)), auto],
    unmarked: rows.filter((r) => r.with.n === 0).map((r) => r.label),
  };
}

// --- roteamento ---
function authorized(req: Request, env: Env) {
  // tolera espaço ou quebra de linha colados junto com o código no painel
  const expected = (env.APP_TOKEN ?? '').trim();
  if (!expected) return true; // sem APP_TOKEN cadastrado: app aberto (decisão do Luca, 03/11)
  const got = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '').trim();
  return got === expected;
}
const isDate = (s: string | null): s is string => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s);

async function syncIssueOf(env: Env, date: string, lastSync: Record<string, unknown> | null, minsSinceSync: number | null) {
    if (date !== brtToday()) return null;
    const hhmm = (at: unknown) => { const d = new Date(Date.parse(String(at).replace(' ', 'T') + 'Z') - 3 * 3600e3); return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`; };
    const hour = new Date(Date.now() - 3 * 3600e3).getUTCHours();
    if (!lastSync) return { kind: 'nunca', text: 'O servidor ainda não buscou dados na Garmin.' };
    const when = hhmm(lastSync.at);
    if (lastSync.status === 'erro') return { kind: 'erro', text: `A última busca na Garmin falhou (${when}): ${String(lastSync.detail ?? '').slice(0, 160)}` };
    if (String(lastSync.detail ?? '').includes('sem_chave')) return { kind: 'erro', text: 'A chave da Garmin não está cadastrada no servidor.' };
    if (!(await hasTonight(env, date)) && hour >= 11) return { kind: 'noite', text: `A noite de hoje ainda não veio da Garmin (última busca às ${when}). O relógio precisa sincronizar com o Garmin Connect.` };
    if (minsSinceSync != null && minsSinceSync > 90 && hour >= 5) return { kind: 'parado', text: `Última busca na Garmin há ${minsSinceSync >= 120 ? Math.floor(minsSinceSync / 60) + ' h' : minsSinceSync + ' min'} (às ${when}). A busca automática pode ter parado.` };
    return null;
  }

// --- cálculos prontos (03/11 → 04/11): respostas GET guardadas no D1 por "versão dos dados" ---
// Qualquer escrita (sincronização com dado novo, nota, diário, recálculo…) sobe a versão e invalida tudo.
// Campos que dependem do relógio (última busca, aviso de sincronização) são refeitos a cada abertura.
const CACHEABLE = new Set(['/api/nutrition', '/api/bb-rec', '/api/season', '/api/vol-weeks', '/api/today', '/api/longtrend', '/api/strain-weeks', '/api/week', '/api/trends', '/api/load-insights', '/api/stress31',
  '/api/habits', '/api/year', '/api/predictions', '/api/race', '/api/review', '/api/activity', '/api/hrvtrend', '/api/calibration', '/api/day', '/api/widget', '/api/race-report', '/api/zones-dist', '/api/ready-series', '/api/month', '/api/sleep']);
const CODE_VER = '2026-12-28a'; // muda a cada deploy que altera respostas: o cache antigo deixa de valer
const CACHE_TTL = 30 * 60e3; // também expira em 30 min (plano novo publicado, virada de hora)
async function dataVer(env: Env) {
  const r = await env.DB.prepare("SELECT value FROM settings WHERE key = 'data_ver'").first<{ value: string }>();
  return Number(r?.value ?? 0);
}
async function bumpData(env: Env) {
  await env.DB.prepare(`INSERT INTO settings (key, value) VALUES ('data_ver', '1')
    ON CONFLICT(key) DO UPDATE SET value = CAST(CAST(value AS INTEGER) + 1 AS TEXT), updated_at = datetime('now')`).run();
}
async function liveToday(env: Env, date: string) {
  const lastSync = await env.DB.prepare('SELECT at, status, detail FROM sync_log ORDER BY id DESC LIMIT 1').first();
  const minsSinceSync = lastSync?.at ? Math.round((Date.now() - Date.parse(String(lastSync.at).replace(' ', 'T') + 'Z')) / 60000) : null;
  return { lastSync, minsSinceSync, syncIssue: await syncIssueOf(env, date, lastSync, minsSinceSync) };
}
async function cachedGet(env: Env, url: URL, compute: () => Promise<Response>): Promise<Response> {
  const key = `${url.pathname}?${url.searchParams.toString()}|${brtToday()}|${CODE_VER}`;
  const ver = await dataVer(env);
  const hit = await env.DB.prepare('SELECT body, ver, at FROM api_cache WHERE key = ?1').bind(key).first<{ body: string; ver: number; at: number }>();
  let body: string | null = hit && hit.ver === ver && Date.now() - hit.at < CACHE_TTL ? hit.body : null;
  const fromCache = !!body;
  if (!body) {
    const res = await compute();
    if (res.status !== 200) return res;
    body = await res.text();
    await env.DB.prepare('INSERT OR REPLACE INTO api_cache (key, ver, at, body) VALUES (?1, ?2, ?3, ?4)').bind(key, ver, Date.now(), body).run();
  }
  if (url.pathname === '/api/today') {
    const d = JSON.parse(body);
    if (d.isToday) Object.assign(d, await liveToday(env, d.date));
    body = JSON.stringify(d);
  }
  return new Response(body, { headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-rec-cache': fromCache ? 'hit' : 'miss' } });
}
/** Depois da rotina: deixa a aba Hoje e as Tendências principais calculadas. */
async function warm(env: Env) {
  const base = 'https://rec.internal';
  for (const path of ['/api/today', '/api/load-insights', '/api/longtrend?days=56', '/api/strain-weeks?weeks=16', '/api/race']) {
    const u = new URL(base + path);
    try { await cachedGet(env, u, () => handle(new Request(u), env)); } catch { /* aquecimento é opcional */ }
  }
}

async function route(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(req.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(req);
    // volta do Strava (30/11): o navegador chega aqui sem o código do app; vale o "state" de uso único criado em /api/strava/start
    if (url.pathname === '/api/strava/callback' && req.method === 'GET') { await ensureSchema(env); return stravaCallback(env, url); }
    if (!authorized(req, env)) return json({ error: 'nao_autorizado' }, 401);
    await ensureSchema(env);
    // lote (17/11): várias leituras numa ida só; o app junta as chamadas GET que saem juntas
    if (req.method === 'GET' && url.pathname === '/api/batch') {
      const paths = url.searchParams.getAll('p').filter((p) => p.startsWith('/api/') && !p.startsWith('/api/batch')).slice(0, 16);
      const out = await Promise.all(paths.map(async (p) => {
        const u = new URL(p, url.origin), r = new Request(u, { headers: req.headers });
        try {
          const res = CACHEABLE.has(u.pathname) ? await cachedGet(env, u, () => handle(r, env)) : await handle(r, env);
          return [p, { status: res.status, body: await res.text() }] as const;
        } catch (e) { return [p, { status: 500, body: JSON.stringify({ error: String(e).slice(0, 120) }) }] as const; }
      }));
      return json(Object.fromEntries(out));
    }
    if (req.method === 'GET' && CACHEABLE.has(url.pathname)) return cachedGet(env, url, () => handle(req, env));
    const res = await handle(req, env);
    if (req.method === 'POST' && res.status < 400 && url.pathname !== '/api/act-metrics') { await bumpData(env); if (url.pathname === '/api/refresh') await warm(env); }
    return res;
}

let ctxRef: ExecutionContext | null = null; // 14/12: para publicar o relatório em segundo plano

export default {
  async fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    ctxRef = ctx;
    RQ = req.method === 'GET' ? new Map() : null;
    const w = req.method !== 'GET' && req.method !== 'HEAD';
    if (w) WRITES++;
    // 18/12: erro inesperado vira JSON com mensagem (antes: página HTML "Internal server error" e o app só mostrava "HTTP 500")
    try { return await route(req, env, ctx); }
    catch (e) { console.error('erro', new URL(req.url).pathname, e); return json({ error: `erro no servidor (${String((e as Error)?.message ?? e).slice(0, 120)})` }, 500); }
    finally { if (w) { WRITES--; RQ = null; } }
  },
  async scheduled(_c: ScheduledController, env: Env, ctx: ExecutionContext) {
    RQ = null; // memória por requisição não vale na rotina
    ctx.waitUntil((async () => { await ensureSchema(env); await illSync(env).catch(() => {}); const r = await morningRoutine(env, 'cron'); if (r.changed) { await bumpData(env); await warm(env); } await monthlyCalib(env).catch(() => {}); await coachCron(env).catch(() => {}); await icuSync(env, new Request('https://rec.internal/')).catch(() => {}); })());
  },
} satisfies ExportedHandler<Env>;

async function handle(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);

    if (url.pathname === '/api/today' && req.method === 'GET') {
      const d = url.searchParams.get('date');
      return json(await todayPayload(env, isDate(d) ? d : brtToday(), req));
    }
    if (url.pathname === '/api/icu' && req.method === 'GET') {
      const st = await getSetting<IcuState>(env, 'icu_state');
      const ss = await icuSessions(env, req);
      return json({ on: icuOn(env), state: st, sessions: ss.map((x) => ({ ...x, icu: sessionToIcu(x, st?.lthr), avisos: convert(x, st?.lthr).avisos, check: st?.check?.[`rec-${x.date}-${x.idx}`] ?? null })) });
    }
    if (url.pathname === '/api/icu/sync' && req.method === 'POST') return json(await icuSync(env, req, true));
    if (url.pathname === '/api/icu/test' && req.method === 'POST') {
      if (!icuOn(env)) return json({ error: 'sem_chave' }, 400);
      const b = await req.json<{ clear?: boolean }>().catch(() => ({} as { clear?: boolean }));
      try {
        if (b.clear) {
          const t = brtToday(), cur = ((await icuFetch(env, `/events?oldest=${addDays(t, -3)}&newest=${addDays(t, 14)}&category=WORKOUT`)) ?? []) as { id: number; external_id?: string }[];
          for (const e of cur) if (e.external_id?.startsWith('rec-test-')) await icuFetch(env, `/events/${e.id}`, { method: 'DELETE' });
          return json({ ok: true });
        }
        // 24/12: lê a FC de limiar na hora. Antes usava a do último envio e, sem envio, o teste saía por zonas (148 no lugar de 145)
        const st = await getSetting<IcuState>(env, 'icu_state'), L = await icuLthr(env, st);
        await icuFetch(env, '/events/bulk?upsert=true', { method: 'POST', body: JSON.stringify(ICU_TESTS(addDays(brtToday(), 1), L.lthr)) });
        await setSetting(env, 'icu_state', { ...(st ?? {}), lthr: L.lthr, lthrAt: L.at });
        return json({ ok: true, lthr: L.lthr });
      } catch (e) { return json({ error: String((e as Error).message) }, 502); }
    }
    if (url.pathname === '/api/run-analysis' && req.method === 'GET') return json(await runAnalysis(env));
    if (url.pathname === '/api/act-metrics/pending' && req.method === 'GET') {
      const lim = Math.max(1, Math.min(400, Number(url.searchParams.get('limit')) || 5));
      const { results } = await env.DB.prepare(`SELECT a.id, a.sport, a.min FROM activities a LEFT JOIN act_metrics m ON m.id = a.id WHERE a.sport IN ('corrida','bike') AND a.date >= ?1 AND a.min >= 20 AND (m.fit_at IS NULL) AND a.id GLOB '[0-9]*' ORDER BY a.date DESC, a.time DESC LIMIT ?2`).bind(addDays(brtToday(), -365), lim).all<{ id: string; sport: string; min: number }>();
      return json({ items: results });
    }
    if (url.pathname === '/api/act-metrics' && req.method === 'POST') {
      const b = await req.json<Record<string, any>>().catch(() => ({} as Record<string, any>));
      if (!b.id) return json({ error: 'sem_id' }, 400);
      const n = (v: unknown) => (typeof v === 'number' && isFinite(v) ? v : null);
      const prev = await env.DB.prepare('SELECT lat, lon FROM act_metrics WHERE id = ?1').bind(String(b.id)).first<{ lat: number | null; lon: number | null }>();
      const moved = n(b.lat) != null && (prev?.lat == null || Math.abs((prev.lat ?? 0) - b.lat) > 0.3 || Math.abs((prev.lon ?? 0) - b.lon) > 0.3);
      await env.DB.prepare(`INSERT INTO act_metrics (id, hrr60, hrr_n, decoup, dur_hra, dur_hrb, dur_min, lat, lon, fit_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, datetime('now'))
        ON CONFLICT(id) DO UPDATE SET hrr60 = excluded.hrr60, hrr_n = excluded.hrr_n, decoup = excluded.decoup, dur_hra = excluded.dur_hra, dur_hrb = excluded.dur_hrb, dur_min = excluded.dur_min,
        lat = COALESCE(excluded.lat, act_metrics.lat), lon = COALESCE(excluded.lon, act_metrics.lon), fit_at = excluded.fit_at${moved ? ', heat_at = NULL' : ''}`)
        .bind(String(b.id), n(b.hrr60), n(b.hrr_n) ?? 0, n(b.decoup), n(b.hrA), n(b.hrB), n(b.min), n(b.lat), n(b.lon)).run();
      // 02/12: só a tela desse treino muda; não invalida o cache do app inteiro (deixava a Nutrição e o Hoje lentos)
      await env.DB.prepare("DELETE FROM api_cache WHERE key LIKE ?1").bind(`/api/activity?%id=${encodeURIComponent(String(b.id))}%`).run();
      return json({ ok: true });
    }
    if (url.pathname === '/api/threshold' && req.method === 'POST') {
      const b = await req.json<Record<string, any>>().catch(() => ({} as Record<string, any>));
      if (!isDate(b.date ?? null) || !['corrida', 'bike'].includes(b.sport) || !(b.lthr > 100 && b.lthr < 220)) return json({ error: 'dados_invalidos' }, 400);
      if (b.remove) await env.DB.prepare('DELETE FROM thresholds WHERE date = ?1 AND sport = ?2').bind(b.date, b.sport).run();
      else await env.DB.prepare('INSERT OR REPLACE INTO thresholds (date, sport, lthr, pace, kmh, act_id) VALUES (?1, ?2, ?3, ?4, ?5, ?6)').bind(b.date, b.sport, Math.round(b.lthr), b.pace ?? null, b.kmh ?? null, b.id ?? null).run();
      return json({ ok: true });
    }
    if (url.pathname === '/api/fuel' && req.method === 'POST') {
      const b = await req.json<{ date?: string; idx?: number; done?: string | null; planned?: number }>().catch(() => ({} as any));
      if (!isDate(b.date ?? null)) return json({ error: 'data' }, 400);
      if (!b.done) await env.DB.prepare('DELETE FROM fuel_log WHERE date = ?1 AND idx = ?2').bind(b.date, Number(b.idx) || 0).run();
      else if (['sim', 'menos', 'nao'].includes(b.done)) await env.DB.prepare('INSERT OR REPLACE INTO fuel_log (date, idx, planned_g, done) VALUES (?1, ?2, ?3, ?4)').bind(b.date, Number(b.idx) || 0, Number(b.planned) || null, b.done).run();
      return json({ ok: true });
    }
    if (url.pathname === '/api/fuel-units' && req.method === 'POST') {
      const b = await req.json<{ gel?: number; garrafa?: number }>().catch(() => ({} as any));
      const g = Math.max(0, Math.min(100, Math.round(Number(b.gel) || 0))), gr = Math.max(0, Math.min(150, Math.round(Number(b.garrafa) || 0)));
      await setSetting(env, 'fuel_units', { gel: g, garrafa: gr });
      return json({ ok: true });
    }
    if (url.pathname === '/api/coach-review' && req.method === 'POST') { await setSetting(env, 'coach_review', { last: brtToday() }); return json({ ok: true }); }
    if (url.pathname === '/api/pain' && req.method === 'POST') {
      // dor (01/12): kind null apaga; muscular = dor normal de treino; estranha = dor que não parece de treino (articulação, tendão, pontada)
      const b = await req.json<{ date?: string; kind?: string | null; sport?: string | null; level?: number }>().catch(() => ({} as any));
      const date = isDate(b.date ?? null) ? (b.date as string) : brtToday();
      if (!b.kind) await env.DB.prepare('DELETE FROM pains WHERE date = ?1').bind(date).run();
      else {
        if (!['muscular', 'estranha'].includes(b.kind)) return json({ error: 'tipo_invalido' }, 400);
        const sport = ['corrida', 'bike', 'natacao', 'outra'].includes(String(b.sport)) ? b.sport : null, level = b.level === 2 ? 2 : 1;
        await env.DB.prepare("INSERT INTO pains (date, kind, sport, level, updated_at) VALUES (?1, ?2, ?3, ?4, datetime('now')) ON CONFLICT(date) DO UPDATE SET kind = excluded.kind, sport = excluded.sport, level = excluded.level, updated_at = excluded.updated_at").bind(date, b.kind, sport, level).run();
      }
      return json({ ok: true });
    }
    if (url.pathname === '/api/feel' && req.method === 'POST') {
      const body = await req.json<{ date?: string; value?: number }>().catch(() => ({}) as { date?: string; value?: number });
      const date = isDate(body.date ?? null) ? body.date! : brtToday();
      const v = Number(body.value);
      if (!Number.isInteger(v) || v < 1 || v > 10) return json({ error: 'valor_invalido' }, 400);
      await env.DB.prepare(`INSERT INTO feel_notes (date, value) VALUES (?1, ?2)
        ON CONFLICT(date) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`).bind(date, v).run();
      return json({ ok: true });
    }
    if (url.pathname === '/api/gym' && req.method === 'GET') {
      const date = url.searchParams.get('date');
      if (!isDate(date)) return json({ error: 'data_invalida' }, 400);
      return json(await gymPayload(env, req, date as string));
    }
    if (url.pathname === '/api/gym' && req.method === 'POST') {
      const b = await req.json<{ date?: string; key?: string; name?: string; done?: boolean; kg?: number | null }>().catch(() => ({}) as { date?: string; key?: string; name?: string; done?: boolean; kg?: number | null });
      if (!isDate(b.date ?? null) || !b.key || b.key.length > 60) return json({ error: 'invalido' }, 400);
      const kg = b.kg == null || !Number.isFinite(Number(b.kg)) ? null : Math.max(0, Math.min(500, Math.round(Number(b.kg) * 10) / 10));
      await env.DB.prepare(`INSERT INTO gym_log (date, key, name, done, kg, at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)
        ON CONFLICT(date, key) DO UPDATE SET name = excluded.name, done = excluded.done, kg = excluded.kg, at = excluded.at`)
        .bind(b.date, b.key, String(b.name ?? '').slice(0, 120), b.done ? 1 : 0, kg, new Date().toISOString()).run();
      return json({ ok: true });
    }
    if (url.pathname === '/api/coach-notes' && req.method === 'GET') {
      const from = url.searchParams.get('from'), to = url.searchParams.get('to'), key = url.searchParams.get('key');
      if (!key && (!isDate(from) || !isDate(to))) return json({ error: 'data_invalida' }, 400);
      const { results } = key ? await env.DB.prepare('SELECT key, date, title, text FROM coach_notes WHERE key = ?1').bind(key).all<Record<string, any>>()
        : await env.DB.prepare('SELECT key, date, title, text FROM coach_notes WHERE date BETWEEN ?1 AND ?2').bind(from, to).all<Record<string, any>>();
      // 24/12: resposta do treinador (web/plan/respostas.json), pela chave do comentário
      const R = await coachReplies(env, req), out = results.map((n) => ({ ...n, reply: R[n.key]?.texto ?? null }));
      for (const [k, r] of Object.entries(R)) { const d = /^(?:day|week):(\d{4}-\d\d-\d\d)$/.exec(k)?.[1]; if (!out.some((n: any) => n.key === k) && (key ? k === key : d && d >= from! && d <= to!)) out.push({ key: k, date: d ?? '', title: null, text: '', reply: r.texto } as any); }
      return json({ notes: out });
    }
    if (url.pathname === '/api/coach-notes' && req.method === 'POST') {
      const b = await req.json<{ key?: string; date?: string; title?: string; text?: string }>().catch(() => ({}) as { key?: string; date?: string; title?: string; text?: string });
      if (!b.key || !/^(act:[\w.:-]{1,80}|day:\d{4}-\d{2}-\d{2}|week:\d{4}-\d{2}-\d{2})$/.test(b.key) || !isDate(b.date ?? null)) return json({ error: 'invalido' }, 400);
      const text = String(b.text ?? '').trim().slice(0, 800);
      if (!text) await env.DB.prepare('DELETE FROM coach_notes WHERE key = ?1').bind(b.key).run();
      else await env.DB.prepare(`INSERT INTO coach_notes (key, date, title, text, at) VALUES (?1, ?2, ?3, ?4, ?5)
        ON CONFLICT(key) DO UPDATE SET date = excluded.date, title = excluded.title, text = excluded.text, at = excluded.at`).bind(b.key, b.date, String(b.title ?? '').slice(0, 80) || null, text, brtToday()).run();
      // relatório sai na hora, para o treinador já ler
      if (env.GITHUB_TOKEN) ctxRef?.waitUntil(publishCoach(env, req, 'comentario').catch(() => null));
      return json({ ok: true });
    }
    if (url.pathname === '/api/plan/move' && req.method === 'POST') {
      const b = await req.json<{ action?: string; date?: string; idx?: number; to?: string; toIdx?: number; reason?: string }>().catch(() => ({}));
      try { const r = await planEdit(env, req, b); return json(r, r.ok ? 200 : 400); } catch (e) { return json({ ok: false, error: String((e as Error).message).slice(0, 60) }, 502); }
    }
    if (url.pathname === '/api/illness' && req.method === 'POST') {
      const b = await req.json<{ action?: string; note?: string; start?: string }>().catch(() => ({}) as { action?: string; note?: string; start?: string });
      const today = brtToday();
      const open = await env.DB.prepare('SELECT id, start FROM illness WHERE end IS NULL').first<{ id: number; start: string }>();
      if (b.action === 'start') {
        if (!open) await env.DB.prepare('INSERT INTO illness (start, note) VALUES (?1, ?2)').bind(today, (b.note ?? '').slice(0, 120) || null).run();
        await illSync(env, today);
      } else if (b.action === 'end' && open) {
        // "Melhorei" hoje: o último dia doente foi ontem (ou hoje, se começou hoje)
        const end = open.start < today ? addDays(today, -1) : today;
        await env.DB.prepare('UPDATE illness SET end = ?1 WHERE id = ?2').bind(end, open.id).run();
        if (end < today) await env.DB.prepare("DELETE FROM habit_tags WHERE date = ?1 AND tag = 'doente'").bind(today).run();
      } else if (b.action === 'since' && open && isDate(b.start ?? null) && b.start! <= today && b.start! >= addDays(today, -30)) {
        // mudar o início (08/12): tira "Doente" dos dias antes do novo início e marca do novo início em diante
        if (b.start! > open.start) await env.DB.prepare("DELETE FROM habit_tags WHERE tag = 'doente' AND date >= ?1 AND date < ?2").bind(open.start, b.start).run();
        await env.DB.prepare('UPDATE illness SET start = ?1 WHERE id = ?2').bind(b.start, open.id).run();
        await illSync(env, today);
      } else if (b.action === 'note' && open) {
        await env.DB.prepare('UPDATE illness SET note = ?1 WHERE id = ?2').bind((b.note ?? '').slice(0, 120) || null, open.id).run();
      }
      await recompute(env, today, 35).catch(() => 0); // 11/12: REC dos dias doentes sem crédito de sono longo
      return json({ ok: true, list: await illList(env, addDays(today, -365)) });
    }
    // 21/12: várias marcações de uma vez (o app junta e salva no botão Salvar)
    if (url.pathname === '/api/tags/batch' && req.method === 'POST') {
      const b = await req.json<{ items?: { date?: string; tag?: string; on?: boolean }[] }>().catch(() => ({}) as { items?: { date?: string; tag?: string; on?: boolean }[] });
      const items = (b.items ?? []).filter((x) => x.tag && HABIT_KEYS.has(x.tag) && isDate(x.date ?? null)).slice(0, 60);
      if (!items.length) return json({ error: 'nada_para_salvar' }, 400);
      await env.DB.batch(items.map((x) => x.on
        ? env.DB.prepare('INSERT OR IGNORE INTO habit_tags (date, tag) VALUES (?1, ?2)').bind(x.date, x.tag)
        : env.DB.prepare('DELETE FROM habit_tags WHERE date = ?1 AND tag = ?2').bind(x.date, x.tag)));
      const sick = items.find((x) => x.tag === 'doente');
      if (sick) await recompute(env, brtToday(), Math.max(10, daysBetween(sick.date as string, brtToday()) + 2)).catch(() => 0);
      return json({ ok: true, n: items.length });
    }
    if (url.pathname === '/api/tags' && req.method === 'POST') {
      const body = await req.json<{ date?: string; tag?: string; on?: boolean }>().catch(() => ({}) as { date?: string; tag?: string; on?: boolean });
      const date = isDate(body.date ?? null) ? body.date! : brtToday();
      if (!body.tag || !HABIT_KEYS.has(body.tag)) return json({ error: 'tag_invalida' }, 400);
      if (body.on) await env.DB.prepare('INSERT OR IGNORE INTO habit_tags (date, tag) VALUES (?1, ?2)').bind(date, body.tag).run();
      else await env.DB.prepare('DELETE FROM habit_tags WHERE date = ?1 AND tag = ?2').bind(date, body.tag).run();
      if (body.tag === 'doente') await recompute(env, brtToday(), Math.max(10, daysBetween(date, brtToday()) + 2)).catch(() => 0);
      const { results } = await env.DB.prepare('SELECT tag FROM habit_tags WHERE date = ?1').bind(date).all<{ tag: string }>();
      return json({ ok: true, on: results.map((r) => r.tag) });
    }
    if (url.pathname === '/api/habits' && req.method === 'GET') return json(await habitsPayload(env));
    if (url.pathname === '/api/weather' && req.method === 'GET') return json(await weatherPayload(env));
    if (url.pathname === '/api/activity' && req.method === 'GET') {
      const a = await activityPayload(env, url.searchParams.get('id') ?? '', req);
      return a ? json(a) : json({ error: 'nao_encontrado' }, 404);
    }
    if (url.pathname === '/api/timeline' && req.method === 'GET') {
      const d = url.searchParams.get('date');
      return json(await timelinePayload(env, isDate(d) ? d : brtToday()));
    }
    // o ano em quadradinhos: 53 semanas (segunda a domingo), um valor por dia
    if (url.pathname === '/api/year' && req.method === 'GET') {
      const today = brtToday(), from = addDays(mondayOf(today), -52 * 7);
      const loads = await dailyLoads(env, from, today);
      const { results: rd } = await env.DB.prepare('SELECT date, rec FROM rec_daily WHERE date BETWEEN ?1 AND ?2').bind(from, today).all<{ date: string; rec: number | null }>();
      const { results: dm } = await env.DB.prepare('SELECT date, sleep_h FROM daily_metrics WHERE date BETWEEN ?1 AND ?2').bind(from, today).all<{ date: string; sleep_h: number | null }>();
      const rec = new Map(rd.map((r) => [r.date, r.rec])), sl = new Map(dm.map((r) => [r.date, r.sleep_h]));
      const need = (await sleepBase(env, today)).hours;
      return json({ from, today, sleepNeed: need, days: loads.map((l) => ({ d: l.date, rec: rec.get(l.date) == null ? null : Math.round(rec.get(l.date) as number), strain: Math.round(l.load), sleep: sl.get(l.date) == null ? null : Math.round((sl.get(l.date) as number) * 10) / 10 })) });
    }
    if (url.pathname === '/api/day' && req.method === 'GET') {
      // um dia qualquer (ano em quadradinhos): as 3 métricas, os treinos e o que pode explicar o REC
      const date = url.searchParams.get('date');
      if (!isDate(date)) return json({ error: 'data_invalida' }, 400);
      const prev = addDays(date, -1);
      const r = await env.DB.prepare('SELECT * FROM rec_daily WHERE date = ?1').bind(date).first<Record<string, number | null>>();
      const m = await env.DB.prepare('SELECT sleep_h, sleep_start, sleep_end, nap_h FROM daily_metrics WHERE date = ?1').bind(date).first<{ sleep_h: number | null; sleep_start: string | null; sleep_end: string | null; nap_h: number | null }>();
      const { results: acts } = await env.DB.prepare(`SELECT id, sport, type, COALESCE(s_name, name) name, min, km, ${STRAIN_SQL} strain FROM activities WHERE date = ?1 ORDER BY time`).bind(date).all<{ id: string; sport: Sport; type: string; name: string | null; min: number; km: number | null; strain: number | null }>();
      const py = await env.DB.prepare(`SELECT SUM(COALESCE(${STRAIN_SQL}, 0)) s FROM activities WHERE date = ?1`).bind(prev).first<{ s: number | null }>();
      const { results: tags } = await env.DB.prepare('SELECT date, tag FROM habit_tags WHERE date IN (?1, ?2)').bind(date, prev).all<{ date: string; tag: string }>();
      const feel = await env.DB.prepare('SELECT value FROM feel_notes WHERE date = ?1').bind(date).first<{ value: number }>();
      const sb = await sleepBase(env, brtToday()); // base do mês atual (o cache guarda um mês só)
      const lbl = new Map<string, string>(HABITS.map((h) => [h.key, h.label]));
      const SIG: [string, string][] = [['hrv', 'HRV'], ['rhr', 'FC de repouso'], ['sleep', 'Sono'], ['resp', 'Respiração'], ['stress', 'Estresse do dia anterior']];
      const signals = r ? SIG.map(([k, l]) => ({ k, label: l, z: r[`z_${k}`] == null ? null : Math.round((r[`z_${k}`] as number) * 100) / 100, v: r[`v_${k}`], b: r[`b_${k}`] })) : [];
      return json({
        date, rec: r?.rec == null ? null : Math.round(r.rec), signals,
        strain: Math.round(acts.reduce((a, x) => a + (x.strain ?? 0), 0)), strainPrev: Math.round(py?.s ?? 0),
        sleep: m ? { h: m.sleep_h, start: m.sleep_start?.slice(11) ?? null, end: m.sleep_end?.slice(11) ?? null, nap: m.nap_h } : null, sleepBase: sb.hours,
        acts: acts.map((a) => ({ id: a.id, sport: a.sport, label: a.name || SPORT_LABEL[a.sport], min: Math.round(a.min ?? 0), km: a.km, strain: a.strain == null ? null : Math.round(a.strain) })),
        tags: tags.filter((t) => t.date === date).map((t) => lbl.get(t.tag) ?? t.tag),
        tagsPrev: tags.filter((t) => t.date === prev).map((t) => lbl.get(t.tag) ?? t.tag),
        feel: feel?.value ?? null,
      });
    }
    if (url.pathname === '/api/widget' && req.method === 'GET') {
      // widget do iPhone (Scriptable): só o essencial do Hoje
      const d = await todayPayload(env, brtToday(), req);
      const r = d.ready?.score == null ? null : Math.round(d.ready.score);
      // 08/12: + sinais contra a base, sono, frase do dia, treino de amanhã e o de hoje marcado como feito
      const C = Object.fromEntries((d.contributors ?? []).map((c) => [c.key, c]));
      const sig = (k: string) => (C[k] ? { v: C[k].value, base: C[k].base, z: C[k].z == null ? null : Math.round(C[k].z * 10) / 10 } : null);
      const acts = d.activities ?? [];
      const done = (sp: string) => acts.some((a: { sport?: string }) => a.sport === sp);
      const ses = (p: { sport: string; titulo?: string | null; label?: string; minutos?: number | null; zona?: string | null }) => ({ sport: p.sport, label: p.titulo || p.label, min: p.minutos ?? null, zona: p.zona ?? null });
      return json({
        date: d.date, ready: r, readyPrev: d.readyPrev == null ? null : Math.round(d.readyPrev), rec: d.rec,
        title: d.read?.tone && d.read.tone !== 'ok' ? d.read.title ?? null : null,
        hrv: sig('hrv'), rhr: sig('rhr'), sleep: d.sleep?.night?.hours == null ? null : Math.round(d.sleep.night.hours * 60),
        form: d.load?.formPct ?? null, formLabel: d.load?.zone?.label ?? null,
        strain: fs21(d.load?.strainDay ?? d.load?.strain ?? 0), target: d.day?.target?.target != null ? fs21(d.day.target.targetDay ?? d.day.target.target) : null, // 0–21 (01/12)
        planned: (d.planned ?? []).map((p) => ({ ...ses(p), done: done(p.sport) })),
        tomorrow: (d.tomorrow?.sessions ?? []).map(ses),
        sick: !!d.illness, bedtime: d.sleep?.bedtime?.bedtime ?? null, race: d.race?.days ?? null,
      });
    }
    if (url.pathname === '/api/backtest') {
      // GET: histórico mensal; POST: refaz o mês agora
      const log = await monthlyCalib(env, req.method === 'POST');
      return json({ log });
    }
    if (url.pathname === '/api/race-report' && req.method === 'GET') {
      const date = url.searchParams.get('date') ?? RACE.date;
      if (!isDate(date)) return json({ error: 'data_invalida' }, 400);
      return json(await raceReport(env, req, date));
    }
    if (url.pathname === '/api/zones-dist' && req.method === 'GET') {
      const days = [7, 30, 90, 180, 365].includes(Number(url.searchParams.get('days'))) ? Number(url.searchParams.get('days')) : 30;
      return json(await zonesDist(env, url.searchParams.get('sport') ?? 'todas', days));
    }
    if (url.pathname === '/api/ready-series' && req.method === 'GET') {
      const days = Math.min(400, Math.max(7, Number(url.searchParams.get('days')) || 30)), to = brtToday();
      return json({ days: await readinessSeries(env, addDays(to, -(days - 1)), to) });
    }
    if (url.pathname === '/api/month' && req.method === 'GET') {
      const ym = url.searchParams.get('ym') ?? brtToday().slice(0, 7);
      if (!/^\d{4}-\d{2}$/.test(ym)) return json({ error: 'mes_invalido' }, 400);
      return json(await monthPayload(env, ym));
    }
    if (url.pathname === '/api/sleep' && req.method === 'GET') {
      const date = url.searchParams.get('date') ?? brtToday();
      if (!isDate(date)) return json({ error: 'data_invalida' }, 400);
      return json(await sleepPayload(env, date));
    }
    if (url.pathname === '/api/coach-report' && req.method === 'GET') {
      const sent = (await getSetting<Record<string, string>>(env, 'coach_sent')) ?? {};
      return json({ md: await coachReport(env, req), hasToken: !!env.GITHUB_TOKEN, sent });
    }
    if (url.pathname === '/api/coach-report' && req.method === 'POST') {
      try { return json(await publishCoach(env, req, 'manual')); } catch (e) { return json({ ok: false, error: e instanceof Error ? e.message : 'erro' }, 502); }
    }
    if (url.pathname === '/api/deficit-rec' && req.method === 'GET') return json(await deficitRec(env));
    if (url.pathname === '/api/experiments' && req.method === 'GET') return json(await experimentsPayload(env));
    if (url.pathname === '/api/experiments' && req.method === 'POST') {
      const b = await req.json<{ habit?: string; mode?: string; start?: string; days?: number }>().catch(() => ({} as any));
      if (!b.habit || !HABIT_KEYS.has(b.habit) || (b.mode !== 'evitar' && b.mode !== 'fazer')) return json({ error: 'dados_invalidos' }, 400);
      const start = isDate(b.start ?? null) ? (b.start as string) : brtToday(), days = Math.max(7, Math.min(42, Math.round(Number(b.days) || 14)));
      const busy = await env.DB.prepare('SELECT COUNT(*) n FROM experiments WHERE stopped IS NULL AND date(start, \'+\' || (days - 1) || \' days\') >= ?1').bind(brtToday()).first<{ n: number }>();
      if ((busy?.n ?? 0) > 0) return json({ error: 'ja_existe' }, 409);
      await env.DB.prepare("INSERT INTO experiments (habit, mode, start, days, created_at) VALUES (?1, ?2, ?3, ?4, datetime('now'))").bind(b.habit, b.mode, start, days).run();
      return json({ ok: true });
    }
    if (url.pathname === '/api/experiments/stop' && req.method === 'POST') {
      const b = await req.json<{ id?: number; remove?: boolean }>().catch(() => ({} as any));
      if (b.remove) await env.DB.prepare('DELETE FROM experiments WHERE id = ?1').bind(Number(b.id)).run();
      else await env.DB.prepare('UPDATE experiments SET stopped = ?2 WHERE id = ?1 AND stopped IS NULL').bind(Number(b.id), addDays(brtToday(), -1)).run();
      return json({ ok: true });
    }
    if (url.pathname === '/api/recalib' && req.method === 'GET') return json(await recalibReady(env));
    if (url.pathname === '/api/recalib' && req.method === 'POST') {
      // corpo: { w: {corpo, carga, ontem, sono} } aplica; { w: null } volta ao padrão
      const body = await req.json<{ w: ReadyWeights | null }>().catch(() => ({ w: null }));
      const w = body.w;
      if (w) {
        const ks = ['corpo', 'carga', 'ontem', 'sono'] as const, sum = ks.reduce((a, k) => a + Number(w[k] ?? NaN), 0);
        if (ks.some((k) => !(Number(w[k]) >= 0)) || Math.abs(sum - 1) > 0.01 || w.corpo < 0.4) return json({ error: 'pesos_invalidos' }, 400);
        await setSetting(env, 'ready_weights', Object.fromEntries(ks.map((k) => [k, Number(w[k])])));
      } else await env.DB.prepare("DELETE FROM settings WHERE key = 'ready_weights'").run();
      wAt = 0; setReadyWeights(w ?? null);
      return json({ ok: true });
    }
    if (url.pathname === '/api/calibration' && req.method === 'GET') {
      const { results } = await env.DB.prepare(`SELECT f.date, f.value feel, r.rec, r.z_hrv, r.z_sleep, r.z_rhr, r.z_resp, r.z_stress
        FROM feel_notes f LEFT JOIN rec_daily r ON r.date = f.date ORDER BY f.date`).all<Record<string, any>>();
      const cal = calibration(results.map((r) => ({ date: r.date, feel: r.feel, rec: r.rec, z: { hrv: r.z_hrv, sleep: r.z_sleep, rhr: r.z_rhr, resp: r.z_resp, stress: r.z_stress } })));
      // Prontidão × "como me sinto" (calibração contínua, 04/11): refaz a Prontidão de cada dia com nota
      const withRec = results.filter((r) => r.rec != null);
      let readyRho: number | null = null, readyN = 0;
      if (withRec.length) {
        const first = withRec[0].date as string, last = withRec[withRec.length - 1].date as string;
        const loads = await dailyLoads(env, addDays(first, -400), last);
        const idx = new Map(loads.map((x, i) => [x.date, i]));
        const { results: nights } = await env.DB.prepare('SELECT date, sleep_h, nap_h, sleep_start, sleep_end FROM daily_metrics WHERE date BETWEEN ?1 AND ?2 ORDER BY date').bind(addDays(first, -140), last).all<SleepNight>();
        const need = (await sleepBase(env, brtToday())).hours;
        const pairs: [number, number][] = [];
        for (const r of withRec) {
          const i = idx.get(r.date as string); if (i == null) continue;
          const dh: number[] = []; for (let x = addDays(r.date, -120); x < r.date; x = addDays(x, 1)) { const v = sleepDebt(nights, need, x); if (v != null) dh.push(v); }
          const rd = readiness(r.rec, loads.slice(0, i).map((x) => x.load), sleepDebt(nights, need, r.date), dh);
          if (rd.score != null) pairs.push([rd.score, r.feel]);
        }
        readyN = pairs.length; readyRho = spearman(pairs.map((p) => p[0]), pairs.map((p) => p[1]));
      }
      return json({ ...cal, ready: { n: readyN, rho: readyRho == null ? null : Math.round(readyRho * 100) / 100 }, enough: cal.ready });
    }
    if (url.pathname === '/api/load-insights' && req.method === 'GET') return json(await loadInsightsPayload(env));
    if (url.pathname === '/api/stress31' && req.method === 'GET') return json(await stress31Payload(env));
    if (url.pathname === '/api/fitness-age' && req.method === 'GET') return json(await fitnessAgePayload(env));
    if (url.pathname === '/api/hrvtrend' && req.method === 'GET') return json(await hrvTrendOn(env, brtToday()));
    if (url.pathname === '/api/review' && req.method === 'GET') {
      const m = url.searchParams.get('monday');
      return json(await reviewPayload(env, req, isDate(m) ? mondayOf(m) : mondayOf(brtToday())));
    }
    if (url.pathname === '/api/refresh' && req.method === 'POST') {
      const auto = url.searchParams.get('auto') === '1';
      return json(await morningRoutine(env, auto ? 'open' : 'manual'));
    }

    if (url.pathname === '/api/predictions' && req.method === 'GET') {
      const m = Number(url.searchParams.get('months'));
      return json(await predictionsPayload(env, [1, 3, 6].includes(m) ? m : 3));
    }
    if (url.pathname === '/api/predictions/calibrate' && req.method === 'POST') {
      // corpo: { d5, d10, d21, d42 } em minutos (o que o Strava mostra hoje); {} apaga a calibração
      const body = await req.json<Partial<Record<DistKey, number>>>().catch(() => ({}) as Partial<Record<DistKey, number>>);
      const today = brtToday();
      const { runs } = await runVdots(env, addDays(today, -170), today);
      const v = vdotOn(today, runs);
      if (!v) return json({ error: 'poucas_corridas' }, 400);
      const raw = predictAll(v.vdot);
      const factors: Partial<Record<DistKey, number>> = {};
      for (const d of DISTANCES) {
        const t = Number(body[d.key]);
        if (Number.isFinite(t) && t > 0) factors[d.key] = Math.round((t / raw[d.key]) * 10000) / 10000;
      }
      await setSetting(env, 'pred_factors', factors);
      return json({ ok: true, factors });
    }
    if (url.pathname === '/api/race' && req.method === 'GET') return json(await racePayload(env, req));
    if (url.pathname === '/api/race/items' && req.method === 'POST') {
      // { action: 'add', texto } | { action: 'toggle', id, done } | { action: 'remove', id }
      const b = await req.json<{ action?: string; id?: string; texto?: string; done?: boolean }>().catch(() => ({}) as Record<string, never>);
      const items = (await getSetting<RaceItem[]>(env, 'race_items')) ?? [];
      if (b.action === 'add') {
        const texto = String(b.texto ?? '').trim().slice(0, 200);
        if (!texto) return json({ error: 'texto_vazio' }, 400);
        items.push({ id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, texto, done: false });
      } else if (b.action === 'toggle') {
        const it = items.find((x) => x.id === b.id); if (it) it.done = !!b.done;
      } else if (b.action === 'remove') {
        const i = items.findIndex((x) => x.id === b.id); if (i >= 0) items.splice(i, 1);
      } else return json({ error: 'acao_invalida' }, 400);
      await setSetting(env, 'race_items', items);
      return json({ items });
    }
    if (url.pathname === '/api/longtrend' && req.method === 'GET') {
      const end = url.searchParams.get('end');
      const days = Math.min(Math.max(Number(url.searchParams.get('days')) || 56, 28), 400);
      const e = isDate(end) && end <= brtToday() ? end : brtToday();
      const from = addDays(e, -(days - 1));
      const loads = await dailyLoads(env, addDays(from, -400), e);
      const { results: dm } = await env.DB.prepare('SELECT date, hrv, rhr, sleep_h, nap_h, resp, stress FROM daily_metrics WHERE date BETWEEN ?1 AND ?2 ORDER BY date')
        .bind(addDays(from, -130), e).all<{ date: string; hrv: number | null; rhr: number | null; sleep_h: number | null; nap_h: number | null; resp: number | null; stress: number | null }>();
      const { results: rc } = await env.DB.prepare('SELECT date, rec, z_hrv, z_rhr, z_sleep, z_resp, z_stress FROM rec_daily WHERE date BETWEEN ?1 AND ?2')
        .bind(addDays(from, -14), e).all<{ date: string; rec: number | null; z_hrv: number | null; z_rhr: number | null; z_sleep: number | null; z_resp: number | null; z_stress: number | null }>();
      const { results: sk } = await env.DB.prepare("SELECT date FROM habit_tags WHERE tag = 'doente' AND date BETWEEN ?1 AND ?2").bind(from, e).all<{ date: string }>();
      return json({ ...longTrend({ from, to: e, loads, metrics: dm, recs: rc, sleepNeed: (await sleepBase(env, e)).hours }), sick: sk.map((x) => x.date), illness: await illList(env, from) });
    }
    if (url.pathname === '/api/strava' && req.method === 'GET') return json(await stravaStatus(env));
    if (url.pathname === '/api/strava/start' && req.method === 'POST') {
      if (!env.STRAVA_CLIENT_ID || !env.STRAVA_CLIENT_SECRET) return json({ error: 'sem_app_strava' }, 400);
      const nonce = crypto.randomUUID();
      await setSetting(env, 'strava_state', { nonce, at: Date.now() });
      const back = `${url.origin}/api/strava/callback`;
      return json({ url: `${env.STRAVA_API ?? 'https://www.strava.com'}/oauth/authorize?client_id=${encodeURIComponent(env.STRAVA_CLIENT_ID)}&response_type=code&redirect_uri=${encodeURIComponent(back)}&approval_prompt=auto&scope=activity:read_all&state=${nonce}` });
    }
    if (url.pathname === '/api/strava/sync' && req.method === 'POST') return json(await stravaSync(env, { force: true, days: Number(url.searchParams.get('days')) || 30 }));
    if (url.pathname === '/api/strava/disconnect' && req.method === 'POST') { await env.DB.prepare("DELETE FROM settings WHERE key IN ('strava_auth', 'strava_last')").run(); return json({ ok: true }); }
    if (url.pathname === '/api/nutrition' && req.method === 'GET') { const d = url.searchParams.get('date'); return json(await nutritionPayload(env, isDate(d) ? d : brtToday(), req)); }
    if (url.pathname === '/api/nutrition/pause' && req.method === 'POST') {
      // pausa (30/11): day off ou férias — os dias não contam déficit nem superávit
      const b = (await req.json().catch(() => ({}))) as { until?: string | null; off?: boolean };
      const t = brtToday(), cur = await getSetting<{ since: string; until: string }>(env, 'nu_pause');
      // histórico de pausas (01/12): dias pausados continuam fora das contas (ex.: déficit × REC) depois que a pausa acaba
      const log = (await getSetting<{ since: string; until: string }[]>(env, 'nu_pause_log')) ?? [];
      const keep = (p: { since: string; until: string } | null, end: string) => { if (p && p.since <= end) log.push({ since: p.since, until: end < p.until ? end : p.until }); };
      if (b.off) { keep(cur, addDays(t, -1)); await setSetting(env, 'nu_pause_log', log.slice(-50)); await env.DB.prepare("DELETE FROM settings WHERE key = 'nu_pause'").run(); return json({ ok: true }); }
      const until = isDate(b.until ?? null) && (b.until as string) >= t ? (b.until as string) : t;
      keep(cur, addDays(t, -1)); await setSetting(env, 'nu_pause_log', log.slice(-50));
      await setSetting(env, 'nu_pause', { since: t, until });
      return json({ ok: true });
    }
    if (url.pathname === '/api/nutrition/goal' && req.method === 'POST') {
      const b = (await req.json().catch(() => ({}))) as { mode?: string; delta?: number };
      const mode = ['deficit', 'manter', 'superavit'].includes(String(b.mode)) ? String(b.mode) : 'manter';
      const def = { deficit: -400, manter: 0, superavit: 300 }[mode as 'deficit'];
      const delta = Number.isFinite(Number(b.delta)) ? Math.max(-1000, Math.min(1000, Math.round(Number(b.delta) / 50) * 50)) : def;
      await setSetting(env, 'nu_goal', { mode, delta: mode === 'manter' ? 0 : mode === 'deficit' ? -Math.abs(delta) : Math.abs(delta) });
      return json({ ok: true });
    }
    if (url.pathname === '/api/meal' && req.method === 'POST') {
      const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
      const num = (v: unknown) => { if (v == null || String(v).trim() === '') return null; const n = Number(String(v).replace(',', '.')); return Number.isFinite(n) && n >= 0 && n < 20000 ? Math.round(n * 10) / 10 : null; };
      const date = isDate(String(b.date ?? '')) ? String(b.date) : brtToday();
      const time = /^\d{2}:\d{2}$/.test(String(b.time ?? '')) ? String(b.time) : null;
      const kcal = num(b.kcal), p = num(b.p), c = num(b.c), g = num(b.g);
      if (kcal == null && p == null && c == null && g == null) return json({ error: 'sem números' }, 400);
      const kc = kcal ?? Math.round((p ?? 0) * 4 + (c ?? 0) * 4 + (g ?? 0) * 9);
      if (b.id) await env.DB.prepare('UPDATE meals SET date=?2, time=?3, name=?4, kcal=?5, p=?6, c=?7, g=?8 WHERE id=?1').bind(Number(b.id), date, time, String(b.name ?? '').slice(0, 80) || null, kc, p, c, g).run();
      else await env.DB.prepare("INSERT INTO meals (date, time, name, kcal, p, c, g, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, datetime('now'))").bind(date, time, String(b.name ?? '').slice(0, 80) || null, kc, p, c, g).run();
      return json({ ok: true });
    }
    if (url.pathname === '/api/meal' && req.method === 'DELETE') { await env.DB.prepare('DELETE FROM meals WHERE id = ?1').bind(Number(url.searchParams.get('id'))).run(); return json({ ok: true }); }
    if (url.pathname === '/api/weight' && req.method === 'POST') {
      const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
      const date = isDate(String(b.date ?? '')) ? String(b.date) : brtToday();
      const kg = Number(String(b.kg ?? '').replace(',', '.')), feel = ['secando', 'estavel', 'engordando'].includes(String(b.feel)) ? String(b.feel) : null;
      if (b.delete) { await env.DB.prepare('DELETE FROM weights WHERE date = ?1').bind(date).run(); return json({ ok: true }); }
      if (!(kg > 30 && kg < 250) && !feel) return json({ error: 'peso inválido' }, 400);
      await env.DB.prepare("INSERT INTO weights (date, kg, feel, updated_at) VALUES (?1, ?2, ?3, datetime('now')) ON CONFLICT(date) DO UPDATE SET kg = COALESCE(excluded.kg, kg), feel = COALESCE(excluded.feel, feel), updated_at = excluded.updated_at")
        .bind(date, kg > 30 && kg < 250 ? Math.round(kg * 10) / 10 : null, feel).run();
      return json({ ok: true });
    }
    if (url.pathname === '/api/bb-rec' && req.method === 'GET') return json(await bbRecPayload(env));
    if (url.pathname === '/api/season' && req.method === 'GET') return json(await seasonPayload(env, req));
    if (url.pathname === '/api/vol-weeks' && req.method === 'GET') {
      // horas por semana (seg–dom) e por modalidade, das últimas n semanas (inclui a atual)
      const n = Math.min(Math.max(Number(url.searchParams.get('n')) || 26, 4), 210);
      const today = brtToday(), mon0 = addDays(mondayOf(today), -7 * (n - 1));
      const { results } = await env.DB.prepare(
        `SELECT date(date, '-' || ((CAST(strftime('%w', date) AS INTEGER) + 6) % 7) || ' days') wk, sport, SUM(min) / 60.0 h, COUNT(*) n,
                SUM(COALESCE(km, 0)) km, SUM(COALESCE(${STRAIN_SQL}, 0)) st
         FROM activities WHERE date BETWEEN ?1 AND ?2 GROUP BY wk, sport`,
      ).bind(mon0, today).all<{ wk: string; sport: Sport; h: number; n: number; km: number; st: number }>();
      const weeks = Array.from({ length: n }, (_, i) => { const wk = addDays(mon0, 7 * i);
        const rows = results.filter((r) => r.wk === wk);
        return { monday: wk, hours: Math.round(rows.reduce((a, r) => a + r.h, 0) * 1e4) / 1e4, sessions: rows.reduce((a, r) => a + r.n, 0),
          sports: Object.fromEntries(rows.map((r) => [r.sport, Math.round(r.h * 1e4) / 1e4])),
          by: Object.fromEntries(rows.map((r) => [r.sport, { h: Math.round(r.h * 1e4) / 1e4, km: Math.round(r.km * 10) / 10, st: Math.round(r.st), n: r.n }])) }; });
      return json({ today, weeks, labels: SPORT_LABEL });
    }
    if (url.pathname === '/api/strain-weeks' && req.method === 'GET') {
      const n = Math.min(Math.max(Number(url.searchParams.get('weeks')) || 16, 4), 52);
      return json(await strainWeeksPayload(env, n));
    }
    if (url.pathname === '/api/week' && req.method === 'GET') {
      const offset = Math.min(Math.max(Number(url.searchParams.get('offset')) || 0, -1), 156); // -1: próxima semana
      return json(await weekPayload(env, req, offset));
    }
    if (url.pathname === '/api/trends' && req.method === 'GET') {
      const u = url.searchParams.get('unit');
      const unit = (['semana', 'mes', '3m', '6m', 'ano'] as const).find((x) => x === u) ?? 'semana';
      const offset = Math.min(Math.max(Number(url.searchParams.get('offset')) || 0, 0), 156);
      return json(await trendsPayload(env, unit, offset));
    }

    // --- Garmin: estado, diagnóstico e histórico ---
    if (url.pathname === '/api/garmin/status' && req.method === 'GET') {
      const agg = await env.DB.prepare(`SELECT COUNT(*) n, MIN(date) first, MAX(date) last,
          SUM(source = 'garmin_api') api, SUM(hrv IS NOT NULL) hrv FROM daily_metrics`).first();
      const recs = await env.DB.prepare('SELECT COUNT(*) n FROM rec_daily WHERE rec IS NOT NULL').first<{ n: number }>();
      const acts = await env.DB.prepare('SELECT COUNT(*) n, MIN(date) first, SUM(z1 IS NOT NULL OR z2 IS NOT NULL OR z3 IS NOT NULL) zonas FROM activities').first();
      const log = await env.DB.prepare('SELECT at, trigger, status, detail FROM sync_log ORDER BY id DESC LIMIT 5').all();
      return json({ hasKey: hasKey(env), dias: agg, recs: recs?.n ?? 0, atividades: acts, log: log.results, hoje: brtToday() });
    }
    if (url.pathname === '/api/diag' && req.method === 'GET') return json(await diagPayload(env));
    if (url.pathname === '/api/garmin/probe' && req.method === 'GET') {
      if (!hasKey(env)) return json({ error: 'sem_chave' }, 400);
      const d = url.searchParams.get('date'), day = isDate(d) ? d : brtToday();
      return json(await probeGarmin(env, day, addDays(day, -14)));
    }
    if (url.pathname === '/api/zones/retry' && req.method === 'POST') {
      await env.DB.prepare("UPDATE activities SET z_src = NULL, z_err = NULL WHERE z_src = 'erro'").run();
      return json({ ok: true });
    }
    if (url.pathname === '/api/garmin/check' && req.method === 'GET') {
      if (!hasKey(env)) return json({ error: 'sem_chave' }, 400);
      const days = Math.min(Math.max(Number(url.searchParams.get('days')) || 14, 3), 28);
      try { return json(await garminCheck(env, days)); } catch (e) { return json({ error: garminMsg(e) }, 502); }
    }
    // --- recalcular zonas do histórico com as zonas atuais (FC segundo a segundo do arquivo FIT, lido no navegador) ---
    if (url.pathname === '/api/zones/current' && req.method === 'GET') {
      if (!hasKey(env)) return json({ error: 'sem_chave' }, 400);
      try {
        const raw = await fetchHrZones(env);
        const z = parseHrZones(raw);
        if (!Object.keys(z).length) return json({ error: 'formato_desconhecido', keys: Array.isArray(raw) ? Object.keys(raw[0] ?? {}) : Object.keys(raw ?? {}) }, 422);
        return json({ zones: z });
      } catch (e) { return json({ error: garminMsg(e) }, 502); }
    }
    if (url.pathname === '/api/zones/pending' && req.method === 'GET') {
      await ensureSchema(env);
      const n = Math.min(20, Number(url.searchParams.get('n')) || 5);
      const where = `sport IN ('bike','corrida','natacao','hyrox') AND date >= ?1 AND date < '2026-11-03' AND id NOT GLOB '*[^0-9]*' AND z_src IS NULL`;
      const from = addDays(brtToday(), -365);
      const { results } = await env.DB.prepare(`SELECT id, date, type, sport, min FROM activities WHERE ${where} ORDER BY date DESC LIMIT ?2`).bind(from, n).all();
      const left = await env.DB.prepare(`SELECT COUNT(*) n FROM activities WHERE ${where}`).bind(from).first<{ n: number }>();
      const done = await env.DB.prepare(`SELECT COUNT(*) n FROM activities WHERE z_src = 'fit'`).first<{ n: number }>();
      const { results: st } = await env.DB.prepare(`SELECT CASE WHEN id GLOB '*[^0-9]*' THEN 'sem_id' ELSE COALESCE(z_src, 'pendente') END s, COUNT(*) n FROM activities WHERE sport IN ('bike','corrida','natacao','hyrox') AND date >= ?1 AND date < '2026-11-03' GROUP BY 1`).bind(from).all<{ s: string; n: number }>();
      return json({ pending: results, left: left?.n ?? 0, done: done?.n ?? 0, states: Object.fromEntries(st.map((x) => [x.s, x.n])) });
    }
    if (url.pathname === '/api/fit/file' && req.method === 'GET') {
      const id = url.searchParams.get('id') ?? '';
      try {
        const bytes = await fetchActivityFile(env, id);
        return new Response(bytes, { headers: { 'content-type': 'application/octet-stream', 'cache-control': 'no-store' } });
      } catch (e) {
        const st = e instanceof GarminError ? e.status : 500;
        if (st === 404) await env.DB.prepare("UPDATE activities SET z_src = 'sem_arquivo' WHERE id = ?1").bind(id).run();
        return json({ error: garminMsg(e), status: st }, st === 429 ? 429 : 502);
      }
    }
    if (url.pathname === '/api/zones/result' && req.method === 'POST') {
      const b = await req.json<any>().catch(() => ({}));
      const id = String(b.id ?? '');
      if (!/^\d+$/.test(id)) return json({ error: 'id_invalido' }, 400);
      const z = Array.isArray(b.z) && b.z.length === 5 && b.z.every((v: unknown) => typeof v === 'number' && v >= 0 && v < 2000) ? b.z as number[] : null;
      if (!z) {
        const err = typeof b.error === 'string' ? b.error.slice(0, 200) : null;
        await env.DB.prepare('UPDATE activities SET z_src = ?2, z_err = ?3 WHERE id = ?1').bind(id, err ? 'erro' : 'sem_fc', err).run();
        return json({ ok: true, skipped: true });
      }
      // guarda as zonas originais da Garmin (para desfazer) e grava as recalculadas
      await env.DB.prepare(`UPDATE activities SET z_orig = COALESCE(z_orig, json_array(z1, z2, z3, z4, z5)), z1 = ?2, z2 = ?3, z3 = ?4, z4 = ?5, z5 = ?6, z_src = 'fit' WHERE id = ?1`)
        .bind(id, ...z.map((v) => Math.round(v * 100) / 100)).run();
      return json({ ok: true });
    }
    if (url.pathname === '/api/zones/undo' && req.method === 'POST') {
      await env.DB.prepare(`UPDATE activities SET z1 = json_extract(z_orig, '$[0]'), z2 = json_extract(z_orig, '$[1]'), z3 = json_extract(z_orig, '$[2]'), z4 = json_extract(z_orig, '$[3]'), z5 = json_extract(z_orig, '$[4]'), z_src = NULL, z_orig = NULL WHERE z_orig IS NOT NULL`).run();
      await env.DB.prepare(`UPDATE activities SET z_src = NULL, z_err = NULL WHERE z_src IN ('sem_arquivo', 'sem_fc', 'erro')`).run();
      return json({ ok: true });
    }
    if (url.pathname === '/api/garmin/zones' && req.method === 'GET') {
      if (!hasKey(env)) return json({ error: 'sem_chave' }, 400);
      try { return json(await fetchHrZones(env)); } catch (e) { return json({ error: garminMsg(e) }, 502); }
    }
    if (url.pathname === '/api/garmin/backfill' && req.method === 'POST') {
      if (!hasKey(env)) return json({ error: 'sem_chave' }, 400);
      const from = url.searchParams.get('from'), to = url.searchParams.get('to');
      if (!isDate(from) || !isDate(to) || to < from || daysBetween(from, to) > 13) return json({ error: 'intervalo_invalido (máx. 14 dias)' }, 400);
      try {
        const { days } = await fetchDays(env, from, to);
        const nd = await writeDays(env, days);
        const na = await writeActivities(env, await fetchActivities(env, from, to));
        await markFetched(env, 'days', from, to); await markFetched(env, 'acts', from, to);
        return json({ from, to, dias: nd, atividades: na });
      } catch (e) { return json({ error: garminMsg(e) }, 502); }
    }
    // só atividades (sem métricas diárias): completa o histórico de treinos pela API, até 62 dias por chamada
    if (url.pathname === '/api/garmin/activities' && req.method === 'POST') {
      if (!hasKey(env)) return json({ error: 'sem_chave' }, 400);
      const from = url.searchParams.get('from'), to = url.searchParams.get('to');
      if (!isDate(from) || !isDate(to) || to < from || daysBetween(from, to) > 61) return json({ error: 'intervalo_invalido (máx. 62 dias)' }, 400);
      try {
        const na = await writeActivities(env, await fetchActivities(env, from, to));
        await markFetched(env, 'acts', from, to);
        const left = await env.DB.prepare("SELECT COUNT(*) n FROM activities WHERE date BETWEEN ?1 AND ?2 AND id GLOB '*[^0-9]*'").bind(from, to).first<{ n: number }>();
        return json({ from, to, atividades: na, semId: left?.n ?? 0 });
      } catch (e) { return json({ error: garminMsg(e) }, e instanceof GarminError && e.status === 429 ? 429 : 502); }
    }
    if (url.pathname === '/api/recompute' && req.method === 'POST') {
      const to = url.searchParams.get('to');
      const keep = Math.min(Math.max(Number(url.searchParams.get('keep')) || 10, 1), 60);
      return json({ dias: await recompute(env, isDate(to) ? to : brtToday(), keep) });
    }
    return json({ error: 'nao_encontrado' }, 404);
}

// ---------- Temporada (30/11): fases até a prova-alvo, publicadas pelo chat de treino em plan/temporada.json ----------
const SEASON_TYPES = new Set(['base', 'forca', 'construcao', 'especifico', 'polimento', 'prova', 'recuperacao', 'transicao']);
interface SeasonFile { prova?: { nome?: string; data?: string }; provas?: { nome?: string; data?: string; prioridade?: string }[]; fases?: { tipo?: string; nome?: string; inicio?: string; semanas?: number; objetivo?: string; strain?: number[]; fitness?: number }[]; atualizado?: string }
// Strain semanal esperado por tipo de fase (30/11), como fração da SUA semana normal (mediana das 26 semanas antes da
// temporada). O chat de treino pode fixar a faixa da fase com "strain": [mín, máx].
const PHASE_LOAD: Record<string, [number, number]> = {
  recuperacao: [0.25, 0.55], transicao: [0.3, 0.7], base: [0.7, 1.0], forca: [0.6, 0.9],
  construcao: [0.9, 1.2], especifico: [0.9, 1.15], polimento: [0.5, 0.75], prova: [0.4, 0.7],
};
const PHASE_NAME: Record<string, string> = { base: 'base', forca: 'força', construcao: 'construção', especifico: 'específico', polimento: 'polimento', prova: 'prova', recuperacao: 'recuperação', transicao: 'transição' };
async function seasonPayload(env: Env, req: Request) {
  let f: SeasonFile | null = null;
  try { const r = await env.ASSETS.fetch(new Request(new URL('/plan/temporada.json', req.url))); if (r.ok) f = await r.json(); } catch { /* sem arquivo */ }
  const today = brtToday();
  if (!f || !Array.isArray(f.fases) || !f.fases.length) return { today, season: null };
  // fases em ordem; início = segunda informada ou logo depois da fase anterior
  const phases: { tipo: string; nome: string; inicio: string; semanas: number; fim: string; objetivo: string | null; fix: [number, number] | null; band: [number, number] | null; fitTarget: number | null }[] = [];
  let cursor: string | null = null;
  for (const x of f.fases) {
    const tipo = SEASON_TYPES.has(String(x.tipo)) ? String(x.tipo) : 'construcao';
    const inicio = isDate(x.inicio ?? null) ? mondayOf(x.inicio as string) : cursor; if (!inicio) continue;
    const semanas = Math.max(1, Math.min(52, Math.round(Number(x.semanas) || 1)));
    const fim = addDays(inicio, 7 * semanas - 1);
    const fix = Array.isArray(x.strain) && x.strain.length === 2 && x.strain.every((v) => Number(v) >= 0) ? [Number(x.strain[0]), Number(x.strain[1])].sort((p, q) => p - q) as [number, number] : null;
    const fitT = Number(x.fitness) > 0 ? Math.round(Number(x.fitness)) : null;
    phases.push({ tipo, nome: String(x.nome ?? '').slice(0, 60) || tipo, inicio, semanas, fim, objetivo: x.objetivo ? String(x.objetivo).slice(0, 900) : null, fix, band: null, fitTarget: fitT });
    cursor = addDays(fim, 1);
  }
  if (!phases.length) return { today, season: null };
  const start = phases[0].inicio, end = phases.at(-1)!.fim;
  // semana normal: mediana do Strain das 26 semanas completas antes da temporada (semanas zeradas fora)
  const { results: prev } = await env.DB.prepare(
    `SELECT date(date, '-' || ((CAST(strftime('%w', date) AS INTEGER) + 6) % 7) || ' days') wk, SUM(COALESCE(${STRAIN_SQL}, 0)) st
     FROM activities WHERE date BETWEEN ?1 AND ?2 GROUP BY wk`,
  ).bind(addDays(start, -7 * 26), addDays(start, -1)).all<{ wk: string; st: number }>();
  const pv = prev.map((r) => r.st).filter((v) => v > 0).sort((a, b) => a - b);
  const normal = pv.length >= 6 ? pv[Math.floor(pv.length / 2)] : null;
  for (const p of phases) { const f = PHASE_LOAD[p.tipo]; p.band = p.fix ?? (normal && f ? [Math.round(normal * f[0]), Math.round(normal * f[1])] : null); }
  // carga feita por semana (Strain e horas), para comparar com o que cada fase pede
  const { results } = await env.DB.prepare(
    `SELECT date(date, '-' || ((CAST(strftime('%w', date) AS INTEGER) + 6) % 7) || ' days') wk, SUM(COALESCE(${STRAIN_SQL}, 0)) st, SUM(min) / 60.0 h
     FROM activities WHERE date BETWEEN ?1 AND ?2 GROUP BY wk`,
  ).bind(start, today < end ? today : end).all<{ wk: string; st: number; h: number }>();
  const done = new Map(results.map((r) => [r.wk, r]));
  const weeks: { monday: string; phase: number; strain: number | null; hours: number | null }[] = [];
  phases.forEach((p, i) => { for (let k = 0; k < p.semanas; k++) { const m = addDays(p.inicio, 7 * k), r = done.get(m);
    weeks.push({ monday: m, phase: i, strain: m <= today ? Math.round(r?.st ?? 0) : null, hours: m <= today ? Math.round((r?.h ?? 0) * 10) / 10 : null }); } });
  // planejador (01/12): Fitness real por semana e projeção até o fim da temporada com a carga esperada de cada fase
  // (faixa baixa, meio e alta). Fitness = média exponencial de 42 dias da carga diária, como no resto do app.
  const all = await dailyLoads(env, addDays(start < today ? start : today, -200), today);
  const P = pmc(all), fitOn = new Map(P.map((x) => [x.date, x.fitness]));
  const fitNow = P.at(-1)?.fitness ?? 0;
  const proj = { lo: fitNow, mid: fitNow, hi: fitNow };
  const k = 1 / 42;
  const fitWeeks: { monday: string; real: number | null; lo: number | null; mid: number | null; hi: number | null }[] = [];
  for (const w of weeks) {
    const sun = addDays(w.monday, 6), ph = phases[w.phase];
    if (sun <= today) { fitWeeks.push({ monday: w.monday, real: Math.round((fitOn.get(sun) ?? 0) * 10) / 10, lo: null, mid: null, hi: null }); continue; }
    const days = w.monday > today ? 7 : daysBetween(today, sun);
    const b = ph.band ?? [0, 0], dl = { lo: b[0] / 7, mid: (b[0] + b[1]) / 14, hi: b[1] / 7 };
    for (let d = 0; d < days; d++) for (const key of ['lo', 'mid', 'hi'] as const) proj[key] += (dl[key] - proj[key]) * k;
    fitWeeks.push({ monday: w.monday, real: w.monday <= today ? Math.round((fitOn.get(today) ?? 0) * 10) / 10 : null, lo: Math.round(proj.lo * 10) / 10, mid: Math.round(proj.mid * 10) / 10, hi: Math.round(proj.hi * 10) / 10 });
  }
  // por fase: Fitness esperado no fim (meio da faixa) e, se o plano der um alvo, a carga semanal que leva até ele
  const phaseFit = phases.map((p) => {
    const endW = fitWeeks.filter((w) => w.monday >= p.inicio && w.monday <= p.fim).at(-1);
    let need: number | null = null;
    if (p.fitTarget != null && p.fim > today) {
      const f0 = p.inicio > today ? (fitWeeks.find((w) => addDays(w.monday, 6) === addDays(p.inicio, -1))?.mid ?? fitNow) : fitNow;
      const n = daysBetween(p.inicio > today ? p.inicio : today, p.fim) + 1, a = Math.pow(1 - k, n);
      need = Math.max(0, Math.round(((p.fitTarget - f0 * a) / (1 - a)) * 7));
    }
    return { end: endW ? (endW.real ?? endW.mid) : null, target: p.fitTarget, needWeekly: need };
  });
  const races = [
    ...(f.prova && isDate(f.prova.data ?? null) ? [{ nome: f.prova.nome ?? 'Prova', data: f.prova.data as string, prioridade: 'A' }] : []),
    ...(f.provas ?? []).filter((x) => isDate(x.data ?? null)).map((x) => ({ nome: String(x.nome ?? 'Prova').slice(0, 60), data: x.data as string, prioridade: ['A', 'B', 'C'].includes(String(x.prioridade).toUpperCase()) ? String(x.prioridade).toUpperCase() : 'B' })),
  ].sort((a, b) => a.data.localeCompare(b.data)).map((r) => ({ ...r, days: daysBetween(today, r.data) }));
  const curIdx = phases.findIndex((p) => today >= p.inicio && today <= p.fim);
  const cur = curIdx >= 0 ? phases[curIdx] : null;
  // contagem (02/12, pedido do Luca): só a partir de 30 dias antes da prova A mais próxima (ou da "prova" do arquivo), até 7 dias depois
  const nextA = races.find((r) => r.prioridade === 'A' && r.days >= -7);
  const raceDate = nextA && nextA.days <= 30 ? nextA.data : null;
  const raceName = nextA?.nome ?? 'Prova';
  return {
    today, updated: f.atualizado ?? null,
    season: {
      race: raceDate ? { name: raceName, date: raceDate, days: daysBetween(today, raceDate) } : null,
      start, end, phases: phases.map(({ fix, ...p }, i) => ({ ...p, fixed: !!fix, fit: phaseFit[i] })), weeks, normal: normal == null ? null : Math.round(normal),
      fitness: { now: Math.round(fitNow * 10) / 10, weeks: fitWeeks }, races,
      current: cur ? { index: curIdx, week: Math.floor(daysBetween(cur.inicio, today) / 7) + 1, of: cur.semanas, left: Math.ceil((daysBetween(today, cur.fim) + 1) / 7) } : null,
      status: today < start ? 'antes' : today > end ? 'depois' : 'em_curso',
    },
  };
}

// ---------- Body Battery × REC (30/11): o Body Battery ao acordar, da Garmin, conta a mesma história que o REC? ----------
async function bbRecPayload(env: Env) {
  const to = brtToday(), from = addDays(to, -89);
  const [series, { results }] = await Promise.all([
    readinessSeries(env, from, to),
    env.DB.prepare('SELECT date, bb_wake FROM daily_metrics WHERE date BETWEEN ?1 AND ?2 AND bb_wake IS NOT NULL').bind(from, to).all<{ date: string; bb_wake: number }>(),
  ]);
  const bb = new Map(results.map((r) => [r.date, Math.round(r.bb_wake)]));
  const days = series.filter((x) => x.rec != null && bb.has(x.date)).map((x) => ({ date: x.date, rec: x.rec as number, ready: x.ready, bb: bb.get(x.date) as number }));
  const pear = (a: number[], b: number[]) => { const n = a.length; if (n < 5) return null; const ma = a.reduce((s, v) => s + v, 0) / n, mb = b.reduce((s, v) => s + v, 0) / n;
    let sab = 0, sa = 0, sb = 0; for (let i = 0; i < n; i++) { sab += (a[i] - ma) * (b[i] - mb); sa += (a[i] - ma) ** 2; sb += (b[i] - mb) ** 2; } return sa && sb ? Math.round((sab / Math.sqrt(sa * sb)) * 100) / 100 : null; };
  const avg = (xs: number[]) => (xs.length ? Math.round(xs.reduce((s, v) => s + v, 0) / xs.length) : null);
  const rd = days.filter((d) => d.ready != null);
  // dias em que discordam: um diz "bom" (≥ 67) e o outro "ruim" (≤ 33), ou diferença de 35+ pontos
  const disagree = days.filter((d) => Math.abs(d.rec - d.bb) >= 35 || (d.rec >= 67 && d.bb <= 33) || (d.rec <= 33 && d.bb >= 67))
    .sort((a, b) => Math.abs(b.rec - b.bb) - Math.abs(a.rec - a.bb)).slice(0, 8);
  const zone = (v: number) => (v <= 33 ? 0 : v <= 66 ? 1 : 2);
  return {
    n: days.length, from: days[0]?.date ?? null,
    rRec: pear(days.map((d) => d.rec), days.map((d) => d.bb)),
    rReady: pear(rd.map((d) => d.ready as number), rd.map((d) => d.bb)),
    meanRec: avg(days.map((d) => d.rec)), meanBb: avg(days.map((d) => d.bb)),
    sameZone: days.length ? Math.round((days.filter((d) => zone(d.rec) === zone(d.bb)).length / days.length) * 100) : null,
    days, disagree,
  };
}

// ---------- Nutrição e peso (30/11) ----------
// Gasto: calorias do dia da Garmin (basal + ativas). Consumo: refeições registradas aos poucos (kcal e macros).
// Peso: registro a cada alguns dias, média de 7 dias e a percepção (secando, estável, engordando).

// ---------- Academia (21/12): marcar exercício feito e a carga, para ir subindo ----------
const gymKey = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/\(.*?\)/g, ' ').replace(/\d+\s*[x×]\s*\S+/g, ' ').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);
function gymParse(b: string) {
  const sets = b.match(/\d+\s*[x×]\s*[\d–\-"'\u2033]+/)?.[0] ?? null;
  const name = b.replace(/\s*\d+\s*[x×]\s*[\d–\-"'\u2033]+/, '').replace(/\s+/g, ' ').trim();
  return { key: gymKey(b), name, sets, note: null as string | null };
}
// exercícios marcados por dia (24/12): ajudam a casar o planejado com o feito
async function gymDone(env: Env, from: string, to: string) {
  const { results } = await env.DB.prepare('SELECT date, key FROM gym_log WHERE done = 1 AND date BETWEEN ?1 AND ?2').bind(from, to).all<{ date: string; key: string }>().catch(() => ({ results: [] as { date: string; key: string }[] }));
  const m = new Map<string, Set<string>>();
  for (const r of results) { if (!m.has(r.date)) m.set(r.date, new Set()); m.get(r.date)!.add(r.key); }
  return m;
}
function gymTicks(p: PlanSession, on?: Set<string>) {
  if (normSport(p.modalidade) !== 'academia' || !Array.isArray(p.blocos)) return { done: 0, total: 0 };
  return { done: on ? p.blocos.filter((b) => on.has(gymKey(String(b)))).length : 0, total: p.blocos.length };
}
async function gymPayload(env: Env, req: Request, date: string) {
  const plan = await readPlan(env, req, mondayOf(date));
  const ses = (((plan?.dias as Record<string, PlanSession[]> | undefined)?.[date] ?? []) as (PlanSession & { blocos?: string[] })[])
    .filter((x) => normSport(x.modalidade) === 'academia' && Array.isArray(x.blocos) && x.blocos.length);
  const { results: log } = await env.DB.prepare('SELECT key, done, kg FROM gym_log WHERE date = ?1').bind(date).all<{ key: string; done: number; kg: number | null }>();
  const by = new Map(log.map((r) => [r.key, r]));
  const sessions = [];
  for (const x of ses) {
    const ex = [];
    for (const b of x.blocos as string[]) {
      const e = gymParse(String(b));
      // última carga: mesmo exercício antes desta data (chave igual, ou uma contém a outra: "supino reto" × "supino reto no smith")
      const last = await env.DB.prepare(`SELECT date, kg FROM gym_log WHERE date < ?1 AND kg IS NOT NULL AND (key = ?2 OR instr(key, ?2) = 1 OR instr(?2, key) = 1) ORDER BY date DESC LIMIT 1`)
        .bind(date, e.key).first<{ date: string; kg: number }>();
      const r = by.get(e.key);
      ex.push({ ...e, done: !!r?.done, kg: r?.kg ?? null, last: last ?? null });
    }
    sessions.push({ title: x.titulo ?? 'Academia', note: (x as { nota?: string }).nota ?? null, ex });
  }
  return { date, sessions };
}

async function nutritionPayload(env: Env, date: string, req?: Request) {
  if (date === brtToday() && hasKey(env)) {
    // pesagens da Garmin (01/12): no máximo a cada 6 h; não sobrescreve peso digitado no app
    const at = await getSetting<number>(env, 'garmin_w_at');
    if (!at || Date.now() - at > 6 * 3600e3) {
      await setSetting(env, 'garmin_w_at', Date.now());
      try {
        const ws = await fetchWeighIns(env, addDays(date, -60), date);
        if (ws.length) await env.DB.batch(ws.map((w) => env.DB.prepare("INSERT INTO weights (date, kg, src, updated_at) VALUES (?1, ?2, 'garmin', datetime('now')) ON CONFLICT(date) DO UPDATE SET kg = excluded.kg, src = 'garmin', updated_at = excluded.updated_at WHERE weights.src = 'garmin' OR weights.kg IS NULL").bind(w.date, w.kg)));
      } catch { /* sem pesagens */ }
    }
  }
  const from = addDays(date, -89), w0 = addDays(date, -6);
  const [meals, burn, weekIn, weekOut, weights] = await Promise.all([
    env.DB.prepare('SELECT id, time, name, kcal, p, c, g FROM meals WHERE date = ?1 ORDER BY COALESCE(time, created_at)').bind(date).all<{ id: number; time: string | null; name: string | null; kcal: number; p: number | null; c: number | null; g: number | null }>(),
    env.DB.prepare('SELECT kcal_total, kcal_active, kcal_bmr, updated_at FROM daily_metrics WHERE date = ?1').bind(date).first<{ kcal_total: number | null; kcal_active: number | null; kcal_bmr: number | null; updated_at: string | null }>(),
    env.DB.prepare('SELECT date, SUM(kcal) kcal, SUM(p) p FROM meals WHERE date BETWEEN ?1 AND ?2 GROUP BY date').bind(w0, date).all<{ date: string; kcal: number; p: number | null }>(),
    env.DB.prepare('SELECT date, kcal_total FROM daily_metrics WHERE date BETWEEN ?1 AND ?2').bind(w0, date).all<{ date: string; kcal_total: number | null }>(),
    env.DB.prepare('SELECT date, kg, feel, src FROM weights WHERE date BETWEEN ?1 AND ?2 ORDER BY date').bind(addDays(date, -364), date).all<{ date: string; kg: number | null; feel: string | null; src: string | null }>(),
  ]);
  const M = meals.results, sum = (k: 'kcal' | 'p' | 'c' | 'g') => Math.round(M.reduce((a, m) => a + (m[k] ?? 0), 0));
  const intake = M.length ? { kcal: sum('kcal'), p: sum('p'), c: sum('c'), g: sum('g') } : null;
  const out = burn?.kcal_total ?? null;
  const inBy = new Map(weekIn.results.map((r) => [r.date, r])), outBy = new Map(weekOut.results.map((r) => [r.date, r.kcal_total]));
  const week = Array.from({ length: 7 }, (_, i) => { const d = addDays(w0, i); const i_ = inBy.get(d)?.kcal ?? null, o = outBy.get(d) ?? null;
    return { date: d, in: i_ == null ? null : Math.round(i_), out: o == null ? null : Math.round(o), bal: i_ != null && o != null ? Math.round(i_ - o) : null }; });
  const pauseSet = await pausedDays(env);
  for (const x of week as any[]) x.paused = pauseSet(x.date);
  const full = week.filter((x: any) => x.bal != null && x.date < date && !x.paused);
  const W = weights.results.filter((x) => x.kg != null) as { date: string; kg: number; feel: string | null }[];
  // média dos últimos 7 dias com pesagem, para cada pesagem
  const series = W.filter((x) => x.date >= from).map((x) => { const win = W.filter((y) => y.date <= x.date && y.date > addDays(x.date, -7)); return { date: x.date, kg: x.kg, avg7: Math.round((win.reduce((a, y) => a + y.kg, 0) / win.length) * 10) / 10 }; });
  const last = W.at(-1) ?? null, ago28 = W.filter((x) => x.date <= addDays(date, -21)).at(-1) ?? null;
  const feelLast = weights.results.filter((x) => x.feel).at(-1) ?? null;
  // ---- gasto previsto do dia e meta (30/11) ----
  const today = brtToday(), isToday = date === today;
  const histQ = () => env.DB.prepare('SELECT date, kcal_bmr, kcal_active FROM daily_metrics WHERE date BETWEEN ?1 AND ?2 AND kcal_bmr IS NOT NULL ORDER BY date').bind(addDays(date, -15), addDays(date, -1)).all<{ date: string; kcal_bmr: number; kcal_active: number | null }>();
  let hist = await histQ();
  // sem dias fechados no banco: busca as calorias dos 15 dias anteriores de uma vez (1 chamada à Garmin)
  if (isToday && hist.results.length < 5 && hasKey(env)) {
    try {
      const rows = (await fetchCaloriesRange(env, addDays(date, -15), addDays(date, -1))).filter((r) => r.bmr != null);
      if (rows.length) {
        await env.DB.batch(rows.map((r) => env.DB.prepare("INSERT INTO daily_metrics (date, kcal_total, kcal_active, kcal_bmr, source, updated_at) VALUES (?1, ?2, ?3, ?4, 'garmin_api', datetime('now')) ON CONFLICT(date) DO UPDATE SET kcal_total = excluded.kcal_total, kcal_active = excluded.kcal_active, kcal_bmr = excluded.kcal_bmr").bind(r.date, r.total, r.active, r.bmr)));
        hist = await histQ();
      }
    } catch { /* fica sem histórico */ }
  }
  const med = (xs: number[]) => { const a = xs.filter((x) => Number.isFinite(x)).sort((x, y) => x - y); return a.length ? a[Math.floor(a.length / 2)] : null; };
  // basal (30/11): a Garmin entrega o "em repouso" acumulado até a última sincronização do relógio.
  // O basal do dia inteiro é a mediana dos dias fechados; o que falta = dia inteiro − o que já foi.
  const bmrNow = burn?.kcal_bmr ?? null;
  const bmrDay = isToday ? Math.max(med(hist.results.map((r) => r.kcal_bmr)) ?? 0, bmrNow ?? 0) || null : bmrNow;
  const bmrLeft = isToday && bmrDay != null ? Math.max(0, Math.round(bmrDay - (bmrNow ?? 0))) : 0;
  // ativo fora de treino (passos, rotina): ativo do dia − ativo dos treinos, mediana de 14 dias
  const wk = await env.DB.prepare('SELECT date, sport, min, kcal, kcal_bmr FROM activities WHERE date BETWEEN ?1 AND ?2').bind(addDays(date, -90), date).all<{ date: string; sport: string; min: number | null; kcal: number | null; kcal_bmr: number | null }>();
  const actKcal = (a: { kcal: number | null; kcal_bmr: number | null }) => (a.kcal == null ? null : a.kcal - (a.kcal_bmr ?? 0));
  const neat = med(hist.results.filter((r) => r.kcal_active != null).map((r) => (r.kcal_active as number) - wk.results.filter((a) => a.date === r.date).reduce((x, a) => x + (actKcal(a) ?? 0), 0)));
  let plannedLeft = 0, neatLeft = 0; const plannedNames: string[] = [];
  if (isToday) {
    const h = Number(new Date(Date.now() - 3 * 3600e3).toISOString().slice(11, 13));
    neatLeft = neat != null ? Math.max(0, Math.round(neat * Math.max(0, Math.min(1, (22 - h) / 16)))) : 0;
    if (req) {
      const plan = await readPlan(env, req, mondayOf(date));
      const sessions = ((plan?.dias as Record<string, PlanSession[]> | undefined)?.[date] ?? []) as PlanSession[];
      const doneSports = wk.results.filter((a) => a.date === date).map((a) => a.sport);
      for (const ps of sessions) {
        const sp = normSport(ps.modalidade); if (!sp) continue;
        const i = doneSports.indexOf(sp); if (i >= 0) { doneSports.splice(i, 1); continue; } // já feito: entra no ativo até agora
        const rate = med(wk.results.filter((a) => a.sport === sp && a.min && a.kcal != null).map((a) => (actKcal(a) as number) / (a.min as number)));
        plannedLeft += Math.round((rate ?? 8) * (Number(ps.minutos) || 45)); plannedNames.push(ps.titulo || ps.modalidade);
      }
    }
  }
  const activeNow = burn?.kcal_active ?? 0;
  // 10/12: treino planejado só entra no gasto depois de feito (o gasto real vem do relógio); antes aparece só como aviso
  const projected = isToday ? (bmrDay != null ? Math.round((bmrNow ?? 0) + bmrLeft + activeNow + neatLeft) : out) : out;
  const goal = (await getSetting<{ mode: string; delta: number }>(env, 'nu_goal')) ?? { mode: 'manter', delta: 0 };
  const pause = await getSetting<{ since: string; until: string }>(env, 'nu_pause');
  const pausedOn = await pausedDays(env);
  const paused = pausedOn(date);
  const target = projected != null && !paused ? Math.round(projected + goal.delta) : null;
  const kg = W.at(-1)?.kg ?? null;
  // 10/12: proteína 2,0 g/kg (2,2 em déficit) para ganhar massa na base; gordura 0,9 g/kg; carbo = o que sobra (segue o treino feito)
  const pK = goal.mode === 'deficit' ? 2.2 : 2.0;
  const pT = kg ? Math.round(kg * pK) : null, gT = kg ? Math.round(kg * 0.9) : null;
  const cT = target != null && pT != null && gT != null ? Math.max(0, Math.round((target - pT * 4 - gT * 9) / 4)) : null;
  // sugestão pela fase da temporada
  let phase: { tipo: string; nome: string } | null = null;
  if (req) { try { const sp = await seasonPayload(env, req); const c = sp.season?.current ? sp.season.phases[sp.season.current.index] : null; if (c) phase = { tipo: c.tipo, nome: c.nome }; } catch { /* sem temporada */ } }
  const suggest = !phase ? null : ['base', 'forca', 'transicao'].includes(phase.tipo) ? 'deficit' : 'manter';
  const plan = {
    projected, bmrDay: bmrDay == null ? null : Math.round(bmrDay), bmrNow: bmrNow == null ? null : Math.round(bmrNow), bmrLeft, activeNow: Math.round(activeNow), plannedLeft, plannedLabel: plannedNames.length ? `${plannedNames.join(' e ')} de hoje` : null, neatLeft, isToday,
    goal, target, left: target != null ? Math.round(target - (intake?.kcal ?? 0)) : null,
    macros: pT != null && !paused ? { p: pT, c: cT, g: gT, pPerKg: pK, cPerKg: cT != null && kg ? Math.round((cT / kg) * 10) / 10 : null,
      dose: Math.round(pT / 4) } : null, phase, suggest,
    paused, pause: pause && pause.until >= today ? pause : null,
  };
  return {
    date, meals: M, intake, plan,
    burn: burn ? { total: burn.kcal_total == null ? null : Math.round(burn.kcal_total), active: burn.kcal_active == null ? null : Math.round(burn.kcal_active), bmr: burn.kcal_bmr == null ? null : Math.round(burn.kcal_bmr) } : null,
    balance: intake && out != null ? Math.round(intake.kcal - out) : null,
    protein: last ? { perKg: intake?.p != null ? Math.round((intake.p / last.kg) * 10) / 10 : null, ref: Math.round(last.kg * 1.6) } : null,
    week, weekAvg: full.length >= 3 ? Math.round(full.reduce((a, x) => a + (x.bal as number), 0) / full.length) : null, weekDays: full.length,
    weight: { last, change4w: last && ago28 ? Math.round((last.kg - ago28.kg) * 10) / 10 : null, series, feel: feelLast },
    fuel: { units: (await getSetting<FuelUnits>(env, 'fuel_units')) ?? FUEL_DEFAULT,
      log: (await env.DB.prepare('SELECT date, idx, planned_g, done FROM fuel_log WHERE date BETWEEN ?1 AND ?2 ORDER BY date DESC').bind(addDays(date, -27), date).all<{ date: string; idx: number; planned_g: number | null; done: string }>()).results },
  };
}

// ---------- Strava (30/11): nome e descrição que o Luca escreve em cada treino ----------
// Chaves do app do Strava ficam em secrets (STRAVA_CLIENT_ID/SECRET). O token do Luca fica só no banco (settings), nunca no código.
type StravaAuth = { access_token: string; refresh_token: string; expires_at: number; athlete?: { id: number; firstname?: string } };
const stravaBase = (env: Env) => env.STRAVA_API ?? 'https://www.strava.com';
async function stravaToken(env: Env, body: Record<string, string>) {
  const r = await fetch(`${stravaBase(env)}/oauth/token`, { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ client_id: env.STRAVA_CLIENT_ID, client_secret: env.STRAVA_CLIENT_SECRET, ...body }) });
  if (!r.ok) throw new Error(`Strava recusou (${r.status})`);
  return (await r.json()) as StravaAuth;
}
async function stravaCallback(env: Env, url: URL) {
  const st = await getSetting<{ nonce: string; at: number }>(env, 'strava_state');
  const ok = st && st.nonce === url.searchParams.get('state') && Date.now() - st.at < 15 * 60e3;
  await env.DB.prepare("DELETE FROM settings WHERE key = 'strava_state'").run();
  const go = (q: string) => Response.redirect(`${url.origin}/#strava?${q}`, 302);
  if (!ok) return go('erro=link_expirado');
  if (url.searchParams.get('error') || !url.searchParams.get('code')) return go('erro=negado');
  if (!/activity:read/.test(url.searchParams.get('scope') ?? 'activity:read')) return go('erro=sem_permissao');
  try {
    const t = await stravaToken(env, { code: url.searchParams.get('code') as string, grant_type: 'authorization_code' });
    await setSetting(env, 'strava_auth', { access_token: t.access_token, refresh_token: t.refresh_token, expires_at: t.expires_at, athlete: t.athlete ? { id: t.athlete.id, firstname: t.athlete.firstname } : undefined });
    await stravaSync(env, { force: true, days: 60 }).catch(() => null);
    return go('ok=1');
  } catch { return go('erro=troca'); }
}
async function stravaAccess(env: Env): Promise<string | null> {
  const a = await getSetting<StravaAuth>(env, 'strava_auth'); if (!a) return null;
  if (a.expires_at * 1000 > Date.now() + 120e3) return a.access_token;
  const t = await stravaToken(env, { refresh_token: a.refresh_token, grant_type: 'refresh_token' });
  await setSetting(env, 'strava_auth', { ...a, access_token: t.access_token, refresh_token: t.refresh_token, expires_at: t.expires_at });
  return t.access_token;
}
const S_SPORT: Record<string, string> = { Ride: 'bike', VirtualRide: 'bike', GravelRide: 'bike', MountainBikeRide: 'bike', EBikeRide: 'bike', Run: 'corrida', TrailRun: 'corrida', VirtualRun: 'corrida', Swim: 'natacao', WeightTraining: 'academia', Crossfit: 'hyrox', Workout: 'hyrox' };
/** Busca as atividades recentes do Strava e casa com as da Garmin (mesmo dia e início até 10 min de diferença). Descrição: 1 chamada por treino, até 20 por vez. */
async function stravaSync(env: Env, o: { force?: boolean; days?: number } = {}) {
  if (!env.STRAVA_CLIENT_ID) return { skipped: 'sem_app' };
  const last = await getSetting<{ at: number }>(env, 'strava_last');
  if (!o.force && last && Date.now() - last.at < 30 * 60e3) return { skipped: 'recente' };
  const tok = await stravaAccess(env); if (!tok) return { skipped: 'desconectado' };
  const after = Math.floor((Date.now() - (o.days ?? 7) * 864e5) / 1000);
  const H = { authorization: `Bearer ${tok}` };
  const list: any[] = [];
  for (let page = 1; page <= 3; page++) {
    const r = await fetch(`${stravaBase(env)}/api/v3/athlete/activities?after=${after}&per_page=100&page=${page}`, { headers: H });
    if (!r.ok) throw new Error(`Strava ${r.status}`);
    const j = (await r.json()) as any[]; list.push(...j); if (j.length < 100) break;
  }
  const from = addDays(brtToday(), -(o.days ?? 7) - 1);
  const { results: acts } = await env.DB.prepare('SELECT id, date, time, sport, min, s_id, s_desc FROM activities WHERE date >= ?1').bind(from).all<{ id: string; date: string; time: string | null; sport: string; min: number | null; s_id: string | null; s_desc: string | null }>();
  const mins = (t: string | null) => (t ? Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5)) : null);
  let matched = 0, descs = 0;
  const up = env.DB.prepare('UPDATE activities SET s_id = ?2, s_name = ?3, s_re = ?4 WHERE id = ?1');
  const batch: D1PreparedStatement[] = [], needDesc: { id: string; sid: string }[] = [];
  for (const s of list) {
    const loc = String(s.start_date_local ?? ''), d = loc.slice(0, 10), t = mins(loc.slice(11, 16)); if (!isDate(d)) continue;
    const sp = S_SPORT[s.sport_type ?? s.type] ?? null;
    const cands = acts.filter((a) => a.date === d);
    let best = cands.map((a) => ({ a, dt: t != null && mins(a.time) != null ? Math.abs((mins(a.time) as number) - t) : 999 })).sort((x, y) => x.dt - y.dt)[0];
    if (!best || best.dt > 10) { // sem horário perto: mesma modalidade e duração parecida
      const alt = cands.filter((a) => sp && a.sport === sp && a.min != null && Math.abs(a.min - s.moving_time / 60) <= Math.max(5, a.min * 0.15));
      best = alt.length === 1 ? { a: alt[0], dt: 0 } : undefined as any;
    }
    if (!best) continue;
    matched++;
    batch.push(up.bind(best.a.id, String(s.id), String(s.name ?? '').slice(0, 120) || null, s.suffer_score ?? null));
    if (best.a.s_desc == null) needDesc.push({ id: best.a.id, sid: String(s.id) });
  }
  if (batch.length) await env.DB.batch(batch);
  for (const n of needDesc.slice(0, 20)) {
    const r = await fetch(`${stravaBase(env)}/api/v3/activities/${n.sid}?include_all_efforts=false`, { headers: H });
    if (r.status === 429) break; if (!r.ok) continue;
    const j = (await r.json()) as any;
    await env.DB.prepare('UPDATE activities SET s_desc = ?2 WHERE id = ?1').bind(n.id, String(j.description ?? '').slice(0, 2000)).run(); descs++;
  }
  await setSetting(env, 'strava_last', { at: Date.now(), matched, descs, seen: list.length });
  return { seen: list.length, matched, descs };
}
async function stravaStatus(env: Env) {
  const a = await getSetting<StravaAuth>(env, 'strava_auth'), last = await getSetting<Record<string, number>>(env, 'strava_last');
  const n = await env.DB.prepare('SELECT COUNT(*) n, SUM(CASE WHEN s_desc IS NOT NULL AND s_desc <> \'\' THEN 1 ELSE 0 END) d FROM activities WHERE s_id IS NOT NULL').first<{ n: number; d: number }>();
  return { configured: !!(env.STRAVA_CLIENT_ID && env.STRAVA_CLIENT_SECRET), connected: !!a, athlete: a?.athlete?.firstname ?? null, last, linked: n?.n ?? 0, withDesc: n?.d ?? 0 };
}
