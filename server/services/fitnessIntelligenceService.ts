import { Type, type Content, type FunctionDeclaration } from '@google/genai';
import { db } from '../db/database';
import { getAIProvider } from './aiProvider';
import { analyzeProgressAndPlateaus, summarizeExerciseSessionsFromSets } from './plateauEngine';
import { calculateEstimated1RM } from './workoutEngine';
import type { UserProfile, WeeklyReport } from '../../src/types/fitness';

/**
 * Unified Personal Fitness Intelligence Layer
 * Connects User Profile, Measurements, Workouts, Nutrition, Recovery, Supplements,
 * Budget Optimizer, and Plateau Detection into a single queryable tool layer for the AI Coach.
 */
export function getUserProfileRecord(userId: number): UserProfile {
  const row = db
    .prepare(`SELECT * FROM user_profiles WHERE user_id = ?`)
    .get(userId) as UserProfile;
  return row;
}

export function getWeightAndMeasurementHistory(userId: number, limit = 30) {
  return db
    .prepare(`
      SELECT recorded_date, weight_kg, waist_cm, chest_cm, arm_cm, thigh_cm, hip_cm, neck_cm, notes
      FROM body_measurements
      WHERE user_id = ?
      ORDER BY recorded_date DESC
      LIMIT ?
    `)
    .all(userId, limit);
}

export function getWorkoutHistoryData(userId: number, limit = 12) {
  const sessions = db
    .prepare(`
      SELECT id, day_name, session_date, duration_min, status, notes
      FROM workout_sessions
      WHERE user_id = ?
      ORDER BY session_date DESC, id DESC
      LIMIT ?
    `)
    .all(userId, limit) as Array<{
    id: number;
    day_name: string;
    session_date: string;
    duration_min: number | null;
    status: string;
    notes: string | null;
  }>;

  const setStmt = db.prepare(`
    SELECT s.exercise_id, e.name as exercise_name, e.primary_muscle, s.set_number, s.weight_kg, s.reps, s.rir
    FROM exercise_sets s
    JOIN exercises e ON e.id = s.exercise_id
    WHERE s.session_id = ?
    ORDER BY s.id ASC
  `);

  return sessions.map((sess) => ({
    ...sess,
    sets: setStmt.all(sess.id),
  }));
}

export function getExerciseProgressData(userId: number, exerciseQuery?: string) {
  const rows = db
    .prepare(`
      SELECT ws.session_date, s.exercise_id, e.name as exercise_name, s.weight_kg, s.reps, s.rir
      FROM exercise_sets s
      JOIN workout_sessions ws ON ws.id = s.session_id
      JOIN exercises e ON e.id = s.exercise_id
      WHERE ws.user_id = ?
      ORDER BY ws.session_date ASC, s.set_number ASC
    `)
    .all(userId) as Array<{
    session_date: string;
    exercise_id: number;
    exercise_name: string;
    weight_kg: number;
    reps: number;
    rir: number | null;
  }>;

  const filtered = exerciseQuery
    ? rows.filter((r) => r.exercise_name.toLowerCase().includes(exerciseQuery.toLowerCase()))
    : rows;

  return summarizeExerciseSessionsFromSets(filtered);
}

export function getNutritionSummaryData(userId: number, days = 14) {
  return db
    .prepare(`
      SELECT
        log_date,
        SUM(calories) as calories,
        ROUND(SUM(protein_g), 1) as protein_g,
        ROUND(SUM(carbs_g), 1) as carbs_g,
        ROUND(SUM(fat_g), 1) as fat_g,
        ROUND(SUM(fiber_g), 1) as fiber_g,
        ROUND(SUM(estimated_cost), 2) as estimated_cost,
        COUNT(*) as entries_count
      FROM meal_entries
      WHERE user_id = ?
      GROUP BY log_date
      ORDER BY log_date DESC
      LIMIT ?
    `)
    .all(userId, days) as Array<{
    log_date: string;
    calories: number;
    protein_g: number;
    carbs_g: number;
    fat_g: number;
    fiber_g: number;
    estimated_cost: number;
    entries_count: number;
  }>;
}

export function getSleepAndRecoveryHistory(userId: number, days = 14) {
  return db
    .prepare(`
      SELECT log_date, sleep_hours, sleep_quality, steps, water_ml, soreness, fatigue, energy, readiness_score, is_rest_day, notes
      FROM recovery_logs
      WHERE user_id = ?
      ORDER BY log_date DESC
      LIMIT ?
    `)
    .all(userId, days) as Array<{
    log_date: string;
    sleep_hours: number;
    sleep_quality: number;
    steps: number;
    water_ml: number;
    soreness: number;
    fatigue: number;
    energy: number;
    readiness_score: number;
    is_rest_day: number;
    notes: string | null;
  }>;
}

export function computeFullPlateauReport(userId: number) {
  const profile = getUserProfileRecord(userId);
  const measurements = db
    .prepare(`
      SELECT recorded_date as date, weight_kg, waist_cm
      FROM body_measurements
      WHERE user_id = ?
      ORDER BY recorded_date ASC
    `)
    .all(userId) as Array<{ date: string; weight_kg: number; waist_cm: number | null }>;

  const exerciseSessions = getExerciseProgressData(userId);
  const nutritionDays = getNutritionSummaryData(userId, 14).map((d) => ({
    date: d.log_date,
    calories: d.calories,
    protein_g: d.protein_g,
  }));
  const recoveryDays = getSleepAndRecoveryHistory(userId, 14).map((r) => ({
    date: r.log_date,
    sleep_hours: r.sleep_hours,
    fatigue: r.fatigue,
    readiness_score: r.readiness_score,
    steps: r.steps,
  }));

  const cutoff14 = new Date();
  cutoff14.setDate(cutoff14.getDate() - 14);
  const completed14 = db
    .prepare(`
      SELECT COUNT(*) as cnt
      FROM workout_sessions
      WHERE user_id = ? AND status = 'completed' AND session_date >= ?
    `)
    .get(userId, cutoff14.toISOString().slice(0, 10)) as { cnt: number };

  return analyzeProgressAndPlateaus({
    measurements,
    exerciseSessions,
    nutritionDays,
    recoveryDays,
    calorieTarget: profile.daily_calorie_target,
    proteinTargetG: profile.protein_target_g,
    plannedWorkoutsPerWeek: profile.training_frequency,
    completedWorkoutsLast14Days: completed14.cnt,
  });
}

export function buildDeterministicWeeklyReport(userId: number): Omit<WeeklyReport, 'id' | 'created_at'> {
  const profile = getUserProfileRecord(userId);
  const plateau = computeFullPlateauReport(userId);
  const measurements = getWeightAndMeasurementHistory(userId, 10) as Array<{
    recorded_date: string;
    weight_kg: number;
    waist_cm: number | null;
  }>;
  const nutrition = getNutritionSummaryData(userId, 7);
  const recovery = getSleepAndRecoveryHistory(userId, 7);

  const today = new Date();
  const weekStartD = new Date();
  weekStartD.setDate(today.getDate() - 6);
  const week_start = weekStartD.toISOString().slice(0, 10);
  const week_end = today.toISOString().slice(0, 10);

  const workoutsCompletedRow = db
    .prepare(`
      SELECT COUNT(*) as cnt
      FROM workout_sessions
      WHERE user_id = ? AND status = 'completed' AND session_date >= ?
    `)
    .get(userId, week_start) as { cnt: number };

  const workouts_completed = workoutsCompletedRow.cnt;
  const workouts_planned = profile.training_frequency;
  const workout_completion_pct = Math.min(
    100,
    Math.round((workouts_completed / Math.max(1, workouts_planned)) * 100)
  );

  const avg_calories =
    nutrition.length > 0
      ? Math.round(nutrition.reduce((s, n) => s + n.calories, 0) / nutrition.length)
      : 0;
  const avg_protein_g =
    nutrition.length > 0
      ? Math.round((nutrition.reduce((s, n) => s + n.protein_g, 0) / nutrition.length) * 10) / 10
      : 0;

  const latestMeas = measurements[0];
  const oldestMeas = measurements[measurements.length - 1];
  const weightDelta =
    latestMeas && oldestMeas
      ? Math.round((latestMeas.weight_kg - oldestMeas.weight_kg) * 10) / 10
      : 0;
  const waistDelta =
    latestMeas?.waist_cm && oldestMeas?.waist_cm
      ? Math.round((latestMeas.waist_cm - oldestMeas.waist_cm) * 10) / 10
      : null;

  const avgSleep =
    recovery.length > 0
      ? Math.round((recovery.reduce((s, r) => s + r.sleep_hours, 0) / recovery.length) * 10) / 10
      : 0;
  const avgReadiness =
    recovery.length > 0
      ? Math.round(recovery.reduce((s, r) => s + r.readiness_score, 0) / recovery.length)
      : 0;

  const improvements: string[] = [];
  const problems: string[] = [];
  const adjustments: string[] = [];

  if (waistDelta !== null && waistDelta <= -0.5) {
    improvements.push(`Waist circumference tightened by ${Math.abs(waistDelta)} cm across recent check-ins.`);
  }
  if (plateau.strength_trend_pct > 1) {
    improvements.push(`Estimated strength increased +${plateau.strength_trend_pct}% across tracked compound lifts.`);
  }
  if (avg_protein_g >= profile.protein_target_g * 0.9) {
    improvements.push(`Strong protein consistency averaging ${avg_protein_g}g/day against your ${profile.protein_target_g}g target.`);
  }
  if (improvements.length === 0) {
    improvements.push('Consistent tracking foundation established across training, nutrition, and recovery.');
  }

  for (const ins of plateau.insights) {
    if (ins.severity !== 'info') {
      problems.push(`${ins.title}: ${ins.observed_pattern}`);
      adjustments.push(ins.suggested_action);
    }
  }
  if (problems.length === 0) {
    problems.push('No major recovery or adherence bottlenecks detected this week.');
  }
  if (adjustments.length === 0) {
    adjustments.push(
      `Keep daily calories around ${profile.daily_calorie_target} kcal and protein >= ${profile.protein_target_g}g; continue double progression on all 3 Full Body sessions.`
    );
  }

  return {
    week_start,
    week_end,
    weight_trend_summary: latestMeas
      ? `${latestMeas.weight_kg} kg current (${weightDelta > 0 ? '+' : ''}${weightDelta} kg across tracked window; rolling rate ${plateau.weight_weekly_rate_kg ?? 0} kg/wk).`
      : 'No weight logs recorded yet.',
    waist_trend_summary:
      latestMeas?.waist_cm != null
        ? `${latestMeas.waist_cm} cm current (${waistDelta !== null ? `${waistDelta > 0 ? '+' : ''}${waistDelta} cm` : 'baseline'}).`
        : 'Record a weekly morning waist measurement for recomposition tracking.',
    workout_completion_pct,
    workouts_completed,
    workouts_planned,
    strength_progression_summary:
      plateau.strength_trend_pct !== 0
        ? `${plateau.strength_trend_pct > 0 ? '+' : ''}${plateau.strength_trend_pct}% average e1RM trend across logged exercises.`
        : 'Baseline strength benchmarks recorded; ready for double progression.',
    avg_calories,
    avg_protein_g,
    sleep_recovery_summary: `Avg sleep ${avgSleep}h/night · Self-reported readiness ${avgReadiness}/100 (non-medical estimate).`,
    biggest_improvements: improvements,
    main_problems: problems,
    recommended_adjustments: adjustments,
  };
}

const COACH_FUNCTION_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: 'get_user_profile',
    description: 'Fetch the user profile, physical stats, training structure, goals, calorie/macro targets, and monthly food budget.',
    parameters: { type: Type.OBJECT, properties: {} },
  },
  {
    name: 'get_weight_history',
    description: 'Get chronological body weight history.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        limit: { type: Type.INTEGER, description: 'Max number of records (default 20)' },
      },
    },
  },
  {
    name: 'get_body_measurements',
    description: 'Get full body measurements including waist, chest, arm, thigh, hip, neck.',
    parameters: { type: Type.OBJECT, properties: {} },
  },
  {
    name: 'get_workout_history',
    description: 'Get recent workout sessions with sets, weights, reps, and RIR.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        limit: { type: Type.INTEGER, description: 'Number of sessions (default 8)' },
      },
    },
  },
  {
    name: 'get_exercise_progress',
    description: 'Get estimated 1RM and volume progression for exercises, optionally filtered by exercise name.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        exercise_name: { type: Type.STRING, description: 'Optional exercise name filter e.g. Bench Press' },
      },
    },
  },
  {
    name: 'get_nutrition_summary',
    description: 'Get multi-day nutrition logs including calories, protein, carbs, fat, fiber, and estimated cost.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        days: { type: Type.INTEGER, description: 'Number of days (default 14)' },
      },
    },
  },
  {
    name: 'get_daily_calories',
    description: 'Get today calorie and macro intake compared against daily targets.',
    parameters: { type: Type.OBJECT, properties: {} },
  },
  {
    name: 'get_sleep_history',
    description: 'Get recent sleep duration, sleep quality, daily steps, water intake, soreness, fatigue, and readiness check-ins.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        days: { type: Type.INTEGER, description: 'Number of days (default 10)' },
      },
    },
  },
  {
    name: 'recommend_training_adjustment',
    description: 'Run the Plateau Detection & Training Optimization Engine to analyze progress and optionally propose a plan adjustment that requires explicit user approval.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        propose_calorie_target: {
          type: Type.INTEGER,
          description: 'Optional proposed new daily calorie target (ONLY proposed as pending approval, never auto-applied)',
        },
        propose_protein_target_g: {
          type: Type.INTEGER,
          description: 'Optional proposed new daily protein target in grams (pending user approval)',
        },
        proposal_title: { type: Type.STRING, description: 'Short title for the proposed plan change' },
        proposal_summary: { type: Type.STRING, description: 'Reason for proposing this plan adjustment' },
      },
    },
  },
  {
    name: 'generate_weekly_report',
    description: 'Compile a 10-point weekly progress report from the user database.',
    parameters: { type: Type.OBJECT, properties: {} },
  },
];

export async function runAICoachTurn(params: {
  userId: number;
  message: string;
  language: 'en' | 'fa';
}): Promise<{
  reply: string;
  toolsUsed: string[];
  pendingPlanChange: {
    id: number;
    title: string;
    summary: string;
    changes: Record<string, unknown>;
    status: 'pending';
  } | null;
}> {
  const provider = getAIProvider();
  let pendingPlanChange: {
    id: number;
    title: string;
    summary: string;
    changes: Record<string, unknown>;
    status: 'pending';
  } | null = null;

  // Load last 8 messages for context
  const historyRows = db
    .prepare(`
      SELECT role, content FROM ai_messages
      WHERE user_id = ?
      ORDER BY id DESC
      LIMIT 8
    `)
    .all(params.userId) as Array<{ role: 'user' | 'assistant'; content: string }>;

  const contents: Content[] = historyRows
    .reverse()
    .map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content }],
    }));

  contents.push({
    role: 'user',
    parts: [{ text: params.message }],
  });

  const systemInstruction = [
    'You are Kinetix Coach — an elite, evidence-based natural bodybuilding coach, sports nutritionist, and fitness data analyst dedicated strictly to this single user.',
    'ALWAYS call the provided tools before citing personal metrics, workout numbers, calories, weight, waist, or sleep. NEVER invent or fabricate personal measurements.',
    'Distinguish clearly between evidence-based recommendations and uncertain estimates (e.g., consumer sleep scores, visual body composition impressions).',
    'NEVER claim to diagnose medical conditions, NEVER prescribe medication, and NEVER recommend anabolic steroids or unsafe practices.',
    'NEVER change an active training or nutrition plan silently — if an adjustment is warranted, call recommend_training_adjustment with the proposed change and explicitly ask the user for permission.',
    'Be concise, actionable, structured, and warm yet professional.',
    params.language === 'fa'
      ? 'Respond in natural, clear Persian (Farsi) with metric units (kg, cm, kcal).'
      : 'Respond in clear English with metric units (kg, cm, kcal).',
  ].join('\n');

  const { text, toolsUsed } = await provider.chatWithTools({
    contents,
    systemInstruction,
    functionDeclarations: COACH_FUNCTION_DECLARATIONS,
    taskType: 'ai_coach_chat',
    executeTool: async (name, args) => {
      switch (name) {
        case 'get_user_profile':
          return getUserProfileRecord(params.userId);
        case 'get_weight_history':
          return getWeightAndMeasurementHistory(params.userId, Number(args.limit) || 20);
        case 'get_body_measurements':
          return getWeightAndMeasurementHistory(params.userId, 12);
        case 'get_workout_history':
          return getWorkoutHistoryData(params.userId, Number(args.limit) || 8);
        case 'get_exercise_progress':
          return getExerciseProgressData(
            params.userId,
            typeof args.exercise_name === 'string' ? args.exercise_name : undefined
          );
        case 'get_nutrition_summary':
          return getNutritionSummaryData(params.userId, Number(args.days) || 14);
        case 'get_daily_calories': {
          const today = new Date().toISOString().slice(0, 10);
          const profile = getUserProfileRecord(params.userId);
          const todaySum = db
            .prepare(`
              SELECT COALESCE(SUM(calories),0) as calories,
                     ROUND(COALESCE(SUM(protein_g),0),1) as protein_g,
                     ROUND(COALESCE(SUM(carbs_g),0),1) as carbs_g,
                     ROUND(COALESCE(SUM(fat_g),0),1) as fat_g
              FROM meal_entries WHERE user_id = ? AND log_date = ?
            `)
            .get(params.userId, today) as {
            calories: number;
            protein_g: number;
            carbs_g: number;
            fat_g: number;
          };
          return {
            date: today,
            consumed: todaySum,
            targets: {
              calories: profile.daily_calorie_target,
              protein_g: profile.protein_target_g,
              carbs_g: profile.carbs_target_g,
              fat_g: profile.fat_target_g,
            },
            remaining_calories: profile.daily_calorie_target - todaySum.calories,
          };
        }
        case 'get_sleep_history':
          return getSleepAndRecoveryHistory(params.userId, Number(args.days) || 10);
        case 'recommend_training_adjustment': {
          const report = computeFullPlateauReport(params.userId);
          const changes: Record<string, unknown> = {};
          if (typeof args.propose_calorie_target === 'number' && args.propose_calorie_target >= 1500) {
            changes.daily_calorie_target = Math.round(args.propose_calorie_target);
          }
          if (typeof args.propose_protein_target_g === 'number' && args.propose_protein_target_g >= 100) {
            changes.protein_target_g = Math.round(args.propose_protein_target_g);
          }
          if (Object.keys(changes).length > 0) {
            const title = String(args.proposal_title || 'Proposed Plan Adjustment');
            const summary = String(args.proposal_summary || 'AI Coach requested approval to update your daily nutrition target.');
            const ins = db
              .prepare(`
                INSERT INTO ai_recommendations (
                  user_id, category, severity, title, observed_pattern, supporting_data,
                  explanation, suggested_action, evaluation_period, status, action_payload_json
                ) VALUES (?, 'nutrition', 'attention', ?, ?, ?, ?, ?, '14 days', 'pending', ?)
              `)
              .run(
                params.userId,
                title,
                summary,
                `Current rolling weight rate ${report.weight_weekly_rate_kg ?? 0} kg/wk · Strength ${report.strength_trend_pct}%`,
                summary,
                `Approve change: ${JSON.stringify(changes)}`,
                JSON.stringify(changes)
              );
            pendingPlanChange = {
              id: Number(ins.lastInsertRowid),
              title,
              summary,
              changes,
              status: 'pending',
            };
          }
          return {
            analytics_report: report,
            proposal_created_pending_user_approval: pendingPlanChange,
          };
        }
        case 'generate_weekly_report': {
          const wr = buildDeterministicWeeklyReport(params.userId);
          return wr;
        }
        default:
          return { error: `Unknown tool: ${name}` };
      }
    },
  });

  // Also calculate personal records helper when useful
  void calculateEstimated1RM;

  return {
    reply: text,
    toolsUsed,
    pendingPlanChange,
  };
}
