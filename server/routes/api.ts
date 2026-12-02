import crypto from 'crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import {
  db,
  decryptSensitivePayload,
  encryptSensitivePayload,
  hashPasscode,
  verifyPasscode,
} from '../db/database';
import { seedInitialDataIfEmpty } from '../db/seed';
import { getAIUsageSummary } from '../services/aiProvider';
import { analyzeBodyProgressPhotos } from '../services/bodyImageAnalysisService';
import {
  buildDeterministicWeeklyReport,
  computeFullPlateauReport,
  getExerciseProgressData,
  getNutritionSummaryData,
  getSleepAndRecoveryHistory,
  getUserProfileRecord,
  getWeightAndMeasurementHistory,
  getWorkoutHistoryData,
  runAICoachTurn,
} from '../services/fitnessIntelligenceService';
import { analyzeFoodPhoto } from '../services/foodRecognitionService';
import {
  calculateIngredientCost,
  calculateIngredientMacros,
  calculateTdeeAndTargets,
  optimizeBudgetMealPlan,
} from '../services/nutritionMath';
import {
  calculateEstimated1RM,
  calculateProgressiveOverload,
  calculateWeeklyMuscleVolume,
  parseVoiceWorkoutCommand,
} from '../services/workoutEngine';
import type { FoodItem, WorkoutProgram } from '../../src/types/fitness';

export const apiRouter = express.Router();

interface AuthedRequest extends Request {
  userId?: number;
}

function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

function getPrimaryUser(): { id: number; display_name: string; passcode_hash: string | null } {
  let user = db.prepare(`SELECT id, display_name, passcode_hash FROM users LIMIT 1`).get() as
    | { id: number; display_name: string; passcode_hash: string | null }
    | undefined;
  if (!user) {
    seedInitialDataIfEmpty();
    user = db.prepare(`SELECT id, display_name, passcode_hash FROM users LIMIT 1`).get() as {
      id: number;
      display_name: string;
      passcode_hash: string | null;
    };
  }
  return user;
}

function createSessionToken(userId: number): string {
  const token = crypto.randomBytes(32).toString('hex');
  const expires = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  db.prepare(`INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)`).run(
    token,
    userId,
    expires
  );
  return token;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const user = getPrimaryUser();
  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    const sess = db
      .prepare(`SELECT user_id, expires_at FROM sessions WHERE token = ?`)
      .get(token) as { user_id: number; expires_at: string } | undefined;
    if (sess && new Date(sess.expires_at).getTime() > Date.now()) {
      req.userId = sess.user_id;
      next();
      return;
    }
  }

  // If user has NOT enabled a personal privacy passcode yet, allow single-user local access cleanly
  if (!user.passcode_hash) {
    req.userId = user.id;
    next();
    return;
  }

  res.status(401).json({ error: 'Authentication required. Please unlock with your passcode.' });
}

function extractBase64Image(dataUrl: string): { mimeType: string; base64Data: string } | null {
  const match = dataUrl.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/);
  if (!match) return null;
  const mimeType = match[1] === 'image/jpg' ? 'image/jpeg' : match[1];
  const base64Data = match[2].replace(/\s+/g, '');
  // Cap decoded payload at ~8MB
  if (base64Data.length > 11_000_000) return null;
  return { mimeType, base64Data };
}

function getFoodsFromDb(): FoodItem[] {
  const rows = db
    .prepare(`
      SELECT f.*, p.price_per_kg, p.currency as price_currency, p.supplier_name, p.is_estimate as price_is_estimate
      FROM food_items f
      LEFT JOIN food_prices p ON p.food_item_id = f.id
      ORDER BY f.is_custom DESC, f.origin DESC, f.name ASC
    `)
    .all() as Array<Record<string, unknown>>;

  return rows.map((r) => ({
    id: Number(r.id),
    name: String(r.name),
    name_fa: String(r.name_fa),
    category: String(r.category),
    origin: r.origin as 'persian' | 'international',
    state: r.state as 'raw' | 'cooked' | 'prepared',
    calories_per_100g: Number(r.calories_per_100g),
    protein_per_100g: Number(r.protein_per_100g),
    carbs_per_100g: Number(r.carbs_per_100g),
    fat_per_100g: Number(r.fat_per_100g),
    fiber_per_100g: Number(r.fiber_per_100g),
    default_serving_g: Number(r.default_serving_g),
    household_unit: String(r.household_unit),
    household_unit_fa: String(r.household_unit_fa),
    is_verified: Boolean(r.is_verified),
    is_custom: Boolean(r.is_custom),
    price_per_kg: r.price_per_kg !== null ? Number(r.price_per_kg) : null,
    price_currency: (r.price_currency as 'USD' | 'IRR_TOMAN') ?? 'USD',
    supplier_name: r.supplier_name ? String(r.supplier_name) : null,
    price_is_estimate: Boolean(r.price_is_estimate),
  }));
}

function getProgramsWithDays(userId: number): WorkoutProgram[] {
  const progs = db
    .prepare(`SELECT * FROM workout_programs WHERE user_id = ? ORDER BY is_active DESC, id ASC`)
    .all(userId) as Array<Record<string, unknown>>;

  const dayStmt = db.prepare(`SELECT * FROM program_days WHERE program_id = ? ORDER BY day_index ASC`);
  const exStmt = db.prepare(`
    SELECT pe.*, e.slug, e.name, e.name_fa, e.primary_muscle, e.secondary_muscles_json,
           e.equipment, e.difficulty, e.instructions, e.common_mistakes, e.substitutions_json, e.default_rest_sec
    FROM program_exercises pe
    JOIN exercises e ON e.id = pe.exercise_id
    WHERE pe.program_day_id = ?
    ORDER BY pe.order_index ASC
  `);

  return progs.map((p) => {
    const days = dayStmt.all(Number(p.id)) as Array<Record<string, unknown>>;
    return {
      id: Number(p.id),
      name: String(p.name),
      name_fa: String(p.name_fa),
      structure: p.structure as WorkoutProgram['structure'],
      days_per_week: Number(p.days_per_week),
      level: String(p.level),
      is_active: Boolean(p.is_active),
      notes: String(p.notes ?? ''),
      days: days.map((d) => {
        const items = exStmt.all(Number(d.id)) as Array<Record<string, unknown>>;
        return {
          id: Number(d.id),
          program_id: Number(d.program_id),
          day_index: Number(d.day_index),
          name: String(d.name),
          name_fa: String(d.name_fa),
          focus: String(d.focus),
          exercises: items.map((item) => ({
            id: Number(item.id),
            program_day_id: Number(item.program_day_id),
            exercise_id: Number(item.exercise_id),
            order_index: Number(item.order_index),
            target_sets: Number(item.target_sets),
            rep_range_min: Number(item.rep_range_min),
            rep_range_max: Number(item.rep_range_max),
            target_rir: Number(item.target_rir),
            rest_sec: Number(item.rest_sec),
            exercise: {
              id: Number(item.exercise_id),
              slug: String(item.slug),
              name: String(item.name),
              name_fa: String(item.name_fa),
              primary_muscle: String(item.primary_muscle),
              secondary_muscles: JSON.parse(String(item.secondary_muscles_json || '[]')),
              equipment: String(item.equipment),
              difficulty: item.difficulty as 'beginner' | 'intermediate' | 'advanced',
              instructions: String(item.instructions),
              common_mistakes: String(item.common_mistakes),
              substitutions: JSON.parse(String(item.substitutions_json || '[]')),
              default_rest_sec: Number(item.default_rest_sec),
            },
          })),
        };
      }),
    };
  });
}

// ==========================================
// AUTH & PRIVACY ROUTES
// ==========================================

apiRouter.get('/auth/status', (req: Request, res: Response) => {
  const user = getPrimaryUser();
  const hasPasscode = Boolean(user.passcode_hash);
  const authHeader = req.headers.authorization;
  let authenticated = !hasPasscode;
  let token: string | null = null;

  if (authHeader?.startsWith('Bearer ')) {
    const provided = authHeader.slice(7).trim();
    const sess = db
      .prepare(`SELECT user_id, expires_at FROM sessions WHERE token = ?`)
      .get(provided) as { user_id: number; expires_at: string } | undefined;
    if (sess && new Date(sess.expires_at).getTime() > Date.now()) {
      authenticated = true;
    }
  } else if (!hasPasscode) {
    token = createSessionToken(user.id);
    authenticated = true;
  }

  res.json({ hasPasscode, authenticated, token });
});

apiRouter.post('/auth/login', (req: Request, res: Response) => {
  const schema = z.object({ passcode: z.string().min(4).max(64) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Enter a valid passcode (4–64 characters).' });
    return;
  }
  const user = getPrimaryUser();
  if (!user.passcode_hash) {
    const token = createSessionToken(user.id);
    res.json({ token, authenticated: true });
    return;
  }
  if (!verifyPasscode(parsed.data.passcode, user.passcode_hash)) {
    res.status(401).json({ error: 'Incorrect passcode.' });
    return;
  }
  const token = createSessionToken(user.id);
  res.json({ token, authenticated: true });
});

apiRouter.post('/auth/setup-passcode', requireAuth, (req: AuthedRequest, res: Response) => {
  const schema = z.object({
    passcode: z.string().min(4).max(64).nullable(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Passcode must be 4–64 characters or null to disable lock.' });
    return;
  }
  const hash = parsed.data.passcode ? hashPasscode(parsed.data.passcode) : null;
  db.prepare(`UPDATE users SET passcode_hash = ? WHERE id = ?`).run(hash, req.userId!);
  const token = createSessionToken(req.userId!);
  res.json({ hasPasscode: Boolean(hash), token });
});

apiRouter.post('/auth/logout', (req: Request, res: Response) => {
  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    db.prepare(`DELETE FROM sessions WHERE token = ?`).run(token);
  }
  res.json({ ok: true });
});

// ==========================================
// DASHBOARD & PROFILE
// ==========================================

apiRouter.get('/dashboard', requireAuth, (req: AuthedRequest, res: Response) => {
  const userId = req.userId!;
  const today = todayISO();
  const profile = getUserProfileRecord(userId);

  const todayMeals = db
    .prepare(`SELECT * FROM meal_entries WHERE user_id = ? AND log_date = ? ORDER BY id ASC`)
    .all(userId, today) as Array<Record<string, unknown>>;

  const consumed = todayMeals.reduce(
    (acc, m) => ({
      calories: acc.calories + Number(m.calories),
      protein_g: Math.round((acc.protein_g + Number(m.protein_g)) * 10) / 10,
      carbs_g: Math.round((acc.carbs_g + Number(m.carbs_g)) * 10) / 10,
      fat_g: Math.round((acc.fat_g + Number(m.fat_g)) * 10) / 10,
      fiber_g: Math.round((acc.fiber_g + Number(m.fiber_g)) * 10) / 10,
      estimated_cost: Math.round((acc.estimated_cost + Number(m.estimated_cost)) * 100) / 100,
    }),
    { calories: 0, protein_g: 0, carbs_g: 0, fat_g: 0, fiber_g: 0, estimated_cost: 0 }
  );

  const todayRecovery =
    (db
      .prepare(`SELECT * FROM recovery_logs WHERE user_id = ? AND log_date = ?`)
      .get(userId, today) as Record<string, unknown> | undefined) ??
    (db
      .prepare(`SELECT * FROM recovery_logs WHERE user_id = ? ORDER BY log_date DESC LIMIT 1`)
      .get(userId) as Record<string, unknown> | undefined) ??
    null;

  const programs = getProgramsWithDays(userId);
  const activeProgram = programs.find((p) => p.is_active) ?? programs[0] ?? null;

  const lastSession = db
    .prepare(`
      SELECT * FROM workout_sessions
      WHERE user_id = ? AND status = 'completed'
      ORDER BY session_date DESC, id DESC LIMIT 1
    `)
    .get(userId) as { program_day_id: number | null; day_name: string } | undefined;

  let nextDay = activeProgram?.days[0] ?? null;
  if (activeProgram && lastSession?.program_day_id) {
    const idx = activeProgram.days.findIndex((d) => d.id === lastSession.program_day_id);
    if (idx >= 0) {
      nextDay = activeProgram.days[(idx + 1) % activeProgram.days.length];
    }
  }

  const weekStart = new Date();
  weekStart.setDate(weekStart.getDate() - 6);
  const weeklyWorkoutsRow = db
    .prepare(`
      SELECT COUNT(*) as cnt FROM workout_sessions
      WHERE user_id = ? AND status = 'completed' AND session_date >= ?
    `)
    .get(userId, weekStart.toISOString().slice(0, 10)) as { cnt: number };

  const measurements = (getWeightAndMeasurementHistory(userId, 24) as Array<Record<string, unknown>>).reverse();
  const nutritionHistory = getNutritionSummaryData(userId, 10).reverse();
  const strengthProgress = getExerciseProgressData(userId);

  // Build strength trend chart series (Bench Press + Squat / top 2 exercises)
  const byEx = new Map<string, { date: string; e1rm: number }[]>();
  for (const s of strengthProgress) {
    const arr = byEx.get(s.exercise_name) ?? [];
    arr.push({ date: s.date, e1rm: s.best_e1rm });
    byEx.set(s.exercise_name, arr);
  }
  const topExercises = Array.from(byEx.entries())
    .sort((a, b) => b[1].length - a[1].length)
    .slice(0, 3)
    .map(([name, points]) => ({ name, points }));

  const plateau = computeFullPlateauReport(userId);

  const pendingRecs = db
    .prepare(`SELECT COUNT(*) as cnt FROM ai_recommendations WHERE user_id = ? AND status = 'pending'`)
    .get(userId) as { cnt: number };

  res.json({
    today,
    profile,
    nutrition_today: {
      ...consumed,
      remaining_calories: profile.daily_calorie_target - consumed.calories,
      entries_count: todayMeals.length,
    },
    recovery_today: todayRecovery,
    today_workout: nextDay
      ? {
          program_id: activeProgram?.id,
          program_name: activeProgram?.name,
          program_name_fa: activeProgram?.name_fa,
          day_id: nextDay.id,
          day_name: nextDay.name,
          day_name_fa: nextDay.name_fa,
          focus: nextDay.focus,
          exercise_count: nextDay.exercises.length,
          total_sets: nextDay.exercises.reduce((s, e) => s + e.target_sets, 0),
        }
      : null,
    weekly_workouts: {
      completed: weeklyWorkoutsRow.cnt,
      planned: profile.training_frequency,
    },
    charts: {
      measurements,
      nutrition_history: nutritionHistory,
      strength_series: topExercises,
    },
    intelligence_summary: {
      status: plateau.status,
      top_insight: plateau.insights[0] ?? null,
      pending_recommendations: pendingRecs.cnt,
    },
  });
});

apiRouter.get('/profile', requireAuth, (req: AuthedRequest, res: Response) => {
  const userId = req.userId!;
  const profile = getUserProfileRecord(userId);
  const history = db
    .prepare(`SELECT * FROM plan_change_history WHERE user_id = ? ORDER BY id DESC LIMIT 20`)
    .all(userId);
  const aiUsage = getAIUsageSummary();
  res.json({ profile, change_history: history, ai_usage: aiUsage });
});

apiRouter.put('/profile', requireAuth, (req: AuthedRequest, res: Response) => {
  const userId = req.userId!;
  const schema = z.object({
    name: z.string().min(1).max(80).optional(),
    age: z.number().int().min(14).max(95).optional(),
    sex: z.enum(['male', 'female']).optional(),
    height_cm: z.number().min(120).max(240).optional(),
    current_weight_kg: z.number().min(35).max(250).optional(),
    target_weight_kg: z.number().min(35).max(250).optional(),
    target_waist_cm: z.number().min(50).max(180).optional(),
    experience_level: z.enum(['beginner', 'returning_beginner', 'intermediate', 'advanced']).optional(),
    training_location: z.enum(['full_gym', 'home_gym', 'bodyweight']).optional(),
    training_frequency: z.number().int().min(1).max(7).optional(),
    training_preference: z.enum(['full_body', 'upper_lower', 'ppl', 'custom']).optional(),
    primary_goal: z.enum(['hybrid_physique', 'fat_loss', 'hypertrophy', 'strength']).optional(),
    muscle_preference: z.string().max(160).optional(),
    nutrition_budget_tier: z.enum(['low', 'moderate', 'flexible']).optional(),
    monthly_food_budget: z.number().min(20).max(500000000).optional(),
    budget_currency: z.enum(['USD', 'IRR_TOMAN']).optional(),
    activity_level: z.enum(['sedentary', 'lightly_active', 'moderately_active', 'very_active']).optional(),
    transformation_phase: z.string().max(120).optional(),
    daily_calorie_target: z.number().int().min(1200).max(6000).optional(),
    protein_target_g: z.number().int().min(60).max(400).optional(),
    carbs_target_g: z.number().int().min(30).max(800).optional(),
    fat_target_g: z.number().int().min(30).max(250).optional(),
    water_target_ml: z.number().int().min(1000).max(8000).optional(),
    steps_target: z.number().int().min(1000).max(30000).optional(),
    sleep_target_hours: z.number().min(5).max(11).optional(),
    preferred_language: z.enum(['en', 'fa']).optional(),
    recalculate_targets: z.boolean().optional(),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid profile values.', details: parsed.error.flatten() });
    return;
  }

  const current = getUserProfileRecord(userId);
  const next = { ...current, ...parsed.data };

  if (parsed.data.recalculate_targets) {
    const calc = calculateTdeeAndTargets({
      age: next.age,
      sex: next.sex,
      height_cm: next.height_cm,
      weight_kg: next.current_weight_kg,
      activity_level: next.activity_level,
      primary_goal: next.primary_goal,
    });
    next.daily_calorie_target = calc.daily_calorie_target;
    next.protein_target_g = calc.protein_target_g;
    next.carbs_target_g = calc.carbs_target_g;
    next.fat_target_g = calc.fat_target_g;
    next.water_target_ml = calc.water_target_ml;
  }

  db.prepare(`
    UPDATE user_profiles SET
      name = ?, age = ?, sex = ?, height_cm = ?, current_weight_kg = ?, target_weight_kg = ?,
      target_waist_cm = ?, experience_level = ?, training_location = ?, training_frequency = ?,
      training_preference = ?, primary_goal = ?, muscle_preference = ?, nutrition_budget_tier = ?,
      monthly_food_budget = ?, budget_currency = ?, activity_level = ?, transformation_phase = ?,
      daily_calorie_target = ?, protein_target_g = ?, carbs_target_g = ?, fat_target_g = ?,
      water_target_ml = ?, steps_target = ?, sleep_target_hours = ?, preferred_language = ?,
      updated_at = datetime('now')
    WHERE user_id = ?
  `).run(
    next.name,
    next.age,
    next.sex,
    next.height_cm,
    next.current_weight_kg,
    next.target_weight_kg,
    next.target_waist_cm,
    next.experience_level,
    next.training_location,
    next.training_frequency,
    next.training_preference,
    next.primary_goal,
    next.muscle_preference,
    next.nutrition_budget_tier,
    next.monthly_food_budget,
    next.budget_currency,
    next.activity_level,
    next.transformation_phase,
    next.daily_calorie_target,
    next.protein_target_g,
    next.carbs_target_g,
    next.fat_target_g,
    next.water_target_ml,
    next.steps_target,
    next.sleep_target_hours,
    next.preferred_language,
    userId
  );

  if (
    current.daily_calorie_target !== next.daily_calorie_target ||
    current.protein_target_g !== next.protein_target_g ||
    current.training_frequency !== next.training_frequency
  ) {
    db.prepare(`
      INSERT INTO plan_change_history (user_id, change_type, summary, before_json, after_json, approved_by_user)
      VALUES (?, 'profile_update', ?, ?, ?, 1)
    `).run(
      userId,
      `Profile updated: ${next.daily_calorie_target} kcal · ${next.protein_target_g}g protein · ${next.training_frequency}x/wk`,
      JSON.stringify({
        calories: current.daily_calorie_target,
        protein: current.protein_target_g,
        frequency: current.training_frequency,
      }),
      JSON.stringify({
        calories: next.daily_calorie_target,
        protein: next.protein_target_g,
        frequency: next.training_frequency,
      })
    );
  }

  res.json({ profile: getUserProfileRecord(userId) });
});

// ==========================================
// WORKOUT MANAGEMENT & MODULE 2 COMPANION
// ==========================================

apiRouter.get('/workouts/overview', requireAuth, (req: AuthedRequest, res: Response) => {
  const userId = req.userId!;
  const programs = getProgramsWithDays(userId);
  const activeProgram = programs.find((p) => p.is_active) ?? programs[0] ?? null;
  const exercisesRaw = db.prepare(`SELECT * FROM exercises ORDER BY primary_muscle, name`).all() as Array<
    Record<string, unknown>
  >;
  const exercises = exercisesRaw.map((e) => ({
    id: Number(e.id),
    slug: String(e.slug),
    name: String(e.name),
    name_fa: String(e.name_fa),
    primary_muscle: String(e.primary_muscle),
    secondary_muscles: JSON.parse(String(e.secondary_muscles_json || '[]')),
    equipment: String(e.equipment),
    difficulty: e.difficulty as 'beginner' | 'intermediate' | 'advanced',
    instructions: String(e.instructions),
    common_mistakes: String(e.common_mistakes),
    substitutions: JSON.parse(String(e.substitutions_json || '[]')),
    default_rest_sec: Number(e.default_rest_sec),
  }));

  const recentSessions = getWorkoutHistoryData(userId, 12);
  const activeSessionRow = db
    .prepare(`SELECT * FROM workout_sessions WHERE user_id = ? AND status = 'in_progress' ORDER BY id DESC LIMIT 1`)
    .get(userId) as Record<string, unknown> | undefined;

  let activeSession = null;
  if (activeSessionRow) {
    const sets = db
      .prepare(`
        SELECT s.*, e.name as exercise_name
        FROM exercise_sets s
        JOIN exercises e ON e.id = s.exercise_id
        WHERE s.session_id = ?
        ORDER BY s.id ASC
      `)
      .all(Number(activeSessionRow.id));
    activeSession = { ...activeSessionRow, sets };
  }

  // Recent recovery for overload safety guardrail
  const latestRec = db
    .prepare(`SELECT readiness_score, fatigue FROM recovery_logs WHERE user_id = ? ORDER BY log_date DESC LIMIT 1`)
    .get(userId) as { readiness_score: number; fatigue: number } | undefined;

  // Compute progressive overload recommendation for each exercise in the active program
  const recommendations: Record<number, ReturnType<typeof calculateProgressiveOverload>> = {};
  if (activeProgram) {
    const prevSessionIdStmt = db.prepare(`
      SELECT ws.id
      FROM workout_sessions ws
      JOIN exercise_sets s ON s.session_id = ws.id
      WHERE ws.user_id = ? AND ws.status = 'completed' AND s.exercise_id = ?
      ORDER BY ws.session_date DESC, ws.id DESC
      LIMIT 1
    `);
    const prevSetsStmt = db.prepare(`
      SELECT set_number, weight_kg, reps, rir
      FROM exercise_sets
      WHERE session_id = ? AND exercise_id = ?
      ORDER BY set_number ASC
    `);

    for (const day of activeProgram.days) {
      for (const item of day.exercises) {
        if (recommendations[item.exercise_id]) continue;
        const prevSess = prevSessionIdStmt.get(userId, item.exercise_id) as { id: number } | undefined;
        const prevSets = prevSess
          ? (prevSetsStmt.all(prevSess.id, item.exercise_id) as Array<{
              set_number: number;
              weight_kg: number;
              reps: number;
              rir: number | null;
            }>)
          : [];
        recommendations[item.exercise_id] = calculateProgressiveOverload({
          exercise_id: item.exercise_id,
          exercise_name: item.exercise.name,
          target_sets: item.target_sets,
          rep_range_min: item.rep_range_min,
          rep_range_max: item.rep_range_max,
          previous_sets: prevSets,
          recent_readiness_score: latestRec?.readiness_score ?? 78,
          recent_fatigue: latestRec?.fatigue ?? 4,
          equipment: item.exercise.equipment,
        });
      }
    }
  }

  // Personal Records per exercise
  const allSets = db
    .prepare(`
      SELECT s.exercise_id, e.name as exercise_name, e.primary_muscle, e.secondary_muscles_json,
             s.weight_kg, s.reps, ws.session_date
      FROM exercise_sets s
      JOIN workout_sessions ws ON ws.id = s.session_id
      JOIN exercises e ON e.id = s.exercise_id
      WHERE ws.user_id = ?
    `)
    .all(userId) as Array<{
    exercise_id: number;
    exercise_name: string;
    primary_muscle: string;
    secondary_muscles_json: string;
    weight_kg: number;
    reps: number;
    session_date: string;
  }>;

  const prMap = new Map<
    number,
    { exercise_id: number; exercise_name: string; best_weight_kg: number; best_reps: number; best_e1rm: number; date: string }
  >();
  for (const s of allSets) {
    const e1rm = calculateEstimated1RM(s.weight_kg, s.reps);
    const cur = prMap.get(s.exercise_id);
    if (!cur || e1rm > cur.best_e1rm) {
      prMap.set(s.exercise_id, {
        exercise_id: s.exercise_id,
        exercise_name: s.exercise_name,
        best_weight_kg: s.weight_kg,
        best_reps: s.reps,
        best_e1rm: e1rm,
        date: s.session_date,
      });
    }
  }

  // Weekly volume (last 7 days)
  const weekCutoff = new Date();
  weekCutoff.setDate(weekCutoff.getDate() - 7);
  const weekIso = weekCutoff.toISOString().slice(0, 10);
  const weekSets = allSets
    .filter((s) => s.session_date >= weekIso)
    .map((s) => ({
      primary_muscle: s.primary_muscle,
      secondary_muscles: JSON.parse(s.secondary_muscles_json || '[]') as string[],
    }));
  const weeklyVolume = calculateWeeklyMuscleVolume(weekSets);

  res.json({
    programs,
    active_program: activeProgram,
    active_session: activeSession,
    exercises,
    recent_sessions: recentSessions,
    recommendations,
    personal_records: Array.from(prMap.values()).sort((a, b) => b.best_e1rm - a.best_e1rm),
    weekly_muscle_volume: weeklyVolume,
  });
});

apiRouter.post('/workouts/programs/activate', requireAuth, (req: AuthedRequest, res: Response) => {
  const userId = req.userId!;
  const schema = z.object({ program_id: z.number().int().positive() });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid program_id required.' });
    return;
  }
  db.prepare(`UPDATE workout_programs SET is_active = 0 WHERE user_id = ?`).run(userId);
  db.prepare(`UPDATE workout_programs SET is_active = 1 WHERE id = ? AND user_id = ?`).run(
    parsed.data.program_id,
    userId
  );
  res.json({ ok: true });
});

apiRouter.post('/workouts/sessions', requireAuth, (req: AuthedRequest, res: Response) => {
  const userId = req.userId!;
  const schema = z.object({
    program_id: z.number().int().nullable().optional(),
    program_day_id: z.number().int().nullable().optional(),
    day_name: z.string().min(1).max(80),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid session payload.' });
    return;
  }

  // Close any stale open sessions before creating a fresh one
  const existing = db
    .prepare(`SELECT * FROM workout_sessions WHERE user_id = ? AND status = 'in_progress' LIMIT 1`)
    .get(userId) as Record<string, unknown> | undefined;

  if (existing && existing.program_day_id === (parsed.data.program_day_id ?? null)) {
    const sets = db
      .prepare(`
        SELECT s.*, e.name as exercise_name
        FROM exercise_sets s JOIN exercises e ON e.id = s.exercise_id
        WHERE s.session_id = ? ORDER BY s.id ASC
      `)
      .all(Number(existing.id));
    res.json({ session: { ...existing, sets } });
    return;
  }

  const info = db
    .prepare(`
      INSERT INTO workout_sessions (user_id, program_id, program_day_id, day_name, session_date, status)
      VALUES (?, ?, ?, ?, ?, 'in_progress')
    `)
    .run(
      userId,
      parsed.data.program_id ?? null,
      parsed.data.program_day_id ?? null,
      parsed.data.day_name,
      todayISO()
    );

  const session = db
    .prepare(`SELECT * FROM workout_sessions WHERE id = ?`)
    .get(Number(info.lastInsertRowid)) as Record<string, unknown>;
  res.json({ session: { ...session, sets: [] } });
});

apiRouter.post('/workouts/sessions/:id/sets', requireAuth, (req: AuthedRequest, res: Response) => {
  const userId = req.userId!;
  const sessionId = Number(req.params.id);
  const schema = z.object({
    exercise_id: z.number().int().positive(),
    weight_kg: z.number().min(0).max(600),
    reps: z.number().int().min(1).max(100),
    rir: z.number().int().min(0).max(6).nullable().optional(),
    rest_sec: z.number().int().min(15).max(600).nullable().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid set data.', details: parsed.error.flatten() });
    return;
  }

  const sess = db
    .prepare(`SELECT id FROM workout_sessions WHERE id = ? AND user_id = ?`)
    .get(sessionId, userId);
  if (!sess) {
    res.status(404).json({ error: 'Workout session not found.' });
    return;
  }

  const countRow = db
    .prepare(`SELECT COUNT(*) as cnt FROM exercise_sets WHERE session_id = ? AND exercise_id = ?`)
    .get(sessionId, parsed.data.exercise_id) as { cnt: number };

  const setNumber = countRow.cnt + 1;
  const ins = db
    .prepare(`
      INSERT INTO exercise_sets (session_id, exercise_id, set_number, weight_kg, reps, rir, rest_sec)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      sessionId,
      parsed.data.exercise_id,
      setNumber,
      parsed.data.weight_kg,
      parsed.data.reps,
      parsed.data.rir ?? 2,
      parsed.data.rest_sec ?? 120
    );

  const created = db
    .prepare(`
      SELECT s.*, e.name as exercise_name
      FROM exercise_sets s JOIN exercises e ON e.id = s.exercise_id
      WHERE s.id = ?
    `)
    .get(Number(ins.lastInsertRowid));

  res.status(201).json({ set: created });
});

apiRouter.delete('/workouts/sets/:setId', requireAuth, (req: AuthedRequest, res: Response) => {
  const userId = req.userId!;
  const setId = Number(req.params.setId);
  const row = db
    .prepare(`
      SELECT s.id FROM exercise_sets s
      JOIN workout_sessions ws ON ws.id = s.session_id
      WHERE s.id = ? AND ws.user_id = ?
    `)
    .get(setId, userId);
  if (!row) {
    res.status(404).json({ error: 'Set not found.' });
    return;
  }
  db.prepare(`DELETE FROM exercise_sets WHERE id = ?`).run(setId);
  res.json({ ok: true });
});

apiRouter.post('/workouts/sessions/:id/complete', requireAuth, (req: AuthedRequest, res: Response) => {
  const userId = req.userId!;
  const sessionId = Number(req.params.id);
  const schema = z.object({
    duration_min: z.number().int().min(5).max(300).optional(),
    notes: z.string().max(500).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid completion payload.' });
    return;
  }

  db.prepare(`
    UPDATE workout_sessions
    SET status = 'completed', duration_min = COALESCE(?, 50), notes = COALESCE(?, notes)
    WHERE id = ? AND user_id = ?
  `).run(parsed.data.duration_min ?? 50, parsed.data.notes ?? null, sessionId, userId);

  res.json({ ok: true });
});

apiRouter.post('/workouts/voice', requireAuth, (req: AuthedRequest, res: Response) => {
  const userId = req.userId!;
  const schema = z.object({
    transcript: z.string().min(1).max(300),
    active_session_id: z.number().int().nullable().optional(),
    current_exercise_id: z.number().int().nullable().optional(),
    target_sets: z.number().int().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Transcript is required.' });
    return;
  }

  const cmd = parseVoiceWorkoutCommand(parsed.data.transcript);
  const exId = parsed.data.current_exercise_id ?? null;

  if (cmd.intent === 'log_set' && cmd.reps && cmd.weight_kg !== undefined) {
    if (!parsed.data.active_session_id || !exId) {
      res.json({
        command: cmd,
        executed: false,
        spoken_response: 'Start a workout session and select an exercise first so I can log that set.',
      });
      return;
    }
    const countRow = db
      .prepare(`SELECT COUNT(*) as cnt FROM exercise_sets WHERE session_id = ? AND exercise_id = ?`)
      .get(parsed.data.active_session_id, exId) as { cnt: number };
    const setNum = countRow.cnt + 1;
    const ins = db
      .prepare(`
        INSERT INTO exercise_sets (session_id, exercise_id, set_number, weight_kg, reps, rir, rest_sec)
        VALUES (?, ?, ?, ?, ?, ?, 120)
      `)
      .run(parsed.data.active_session_id, exId, setNum, cmd.weight_kg, cmd.reps, cmd.rir ?? 2);

    const created = db
      .prepare(`
        SELECT s.*, e.name as exercise_name
        FROM exercise_sets s JOIN exercises e ON e.id = s.exercise_id
        WHERE s.id = ?
      `)
      .get(Number(ins.lastInsertRowid)) as { exercise_name: string };

    res.json({
      command: cmd,
      executed: true,
      logged_set: created,
      start_timer_sec: 120,
      spoken_response: `Logged Set ${setNum} on ${created.exercise_name}: ${cmd.weight_kg} kg × ${cmd.reps} reps (RIR ${cmd.rir ?? 2}). Rest timer ready.`,
    });
    return;
  }

  if (cmd.intent === 'start_rest_timer') {
    const sec = cmd.rest_seconds ?? 120;
    res.json({
      command: cmd,
      executed: true,
      start_timer_sec: sec,
      spoken_response: `Rest timer started for ${sec} seconds.`,
    });
    return;
  }

  if (cmd.intent === 'query_previous_weight') {
    let targetExId = exId;
    if (cmd.exercise_query) {
      const matched = db
        .prepare(`SELECT id FROM exercises WHERE LOWER(name) LIKE ? LIMIT 1`)
        .get(`%${cmd.exercise_query.toLowerCase()}%`) as { id: number } | undefined;
      if (matched) targetExId = matched.id;
    }
    if (!targetExId) {
      res.json({
        command: cmd,
        executed: false,
        spoken_response: 'Select an exercise or name it (e.g. bench press) to check your previous session.',
      });
      return;
    }
    const prevSess = db
      .prepare(`
        SELECT ws.id, ws.session_date, e.name
        FROM workout_sessions ws
        JOIN exercise_sets s ON s.session_id = ws.id
        JOIN exercises e ON e.id = s.exercise_id
        WHERE ws.user_id = ? AND ws.status = 'completed' AND s.exercise_id = ?
        ORDER BY ws.session_date DESC, ws.id DESC LIMIT 1
      `)
      .get(userId, targetExId) as { id: number; session_date: string; name: string } | undefined;

    if (!prevSess) {
      res.json({
        command: cmd,
        executed: true,
        spoken_response: 'No previous completed session found for this exercise yet.',
      });
      return;
    }
    const prevSets = db
      .prepare(`SELECT set_number, weight_kg, reps FROM exercise_sets WHERE session_id = ? AND exercise_id = ? ORDER BY set_number ASC`)
      .all(prevSess.id, targetExId) as Array<{ set_number: number; weight_kg: number; reps: number }>;
    const summary = prevSets.map((s) => `${s.weight_kg}kg×${s.reps}`).join(', ');
    res.json({
      command: cmd,
      executed: true,
      spoken_response: `Last ${prevSess.name} (${prevSess.session_date}): ${summary}.`,
    });
    return;
  }

  if (cmd.intent === 'replace_exercise' && exId) {
    const ex = db
      .prepare(`SELECT name, substitutions_json FROM exercises WHERE id = ?`)
      .get(exId) as { name: string; substitutions_json: string } | undefined;
    const subs: string[] = ex ? JSON.parse(ex.substitutions_json || '[]') : [];
    res.json({
      command: cmd,
      executed: true,
      substitutions: subs,
      spoken_response: subs.length
        ? `Equipment busy? Best substitutes for ${ex?.name}: ${subs.join(', ')}.`
        : 'No direct substitutions listed for this exercise.',
    });
    return;
  }

  if (cmd.intent === 'sets_remaining') {
    const target = parsed.data.target_sets ?? 3;
    let done = 0;
    if (parsed.data.active_session_id && exId) {
      const r = db
        .prepare(`SELECT COUNT(*) as cnt FROM exercise_sets WHERE session_id = ? AND exercise_id = ?`)
        .get(parsed.data.active_session_id, exId) as { cnt: number };
      done = r.cnt;
    }
    const left = Math.max(0, target - done);
    res.json({
      command: cmd,
      executed: true,
      sets_remaining: left,
      spoken_response:
        left === 0
          ? `You have completed all ${target} target sets for this exercise.`
          : `You have ${left} of ${target} sets remaining on this exercise.`,
    });
    return;
  }

  res.json({
    command: cmd,
    executed: false,
    spoken_response:
      'Command not recognized. Try: "I completed 10 reps with 40 kilograms", "Start my rest timer", "What\'s my previous bench press weight?", "Replace this exercise", or "How many sets do I have left?"',
  });
});

// ==========================================
// NUTRITION, MODULE 1 (FOOD SCANNER) & MODULE 4 (BUDGET OPTIMIZER)
// ==========================================

apiRouter.get('/foods', requireAuth, (req: AuthedRequest, res: Response) => {
  const q = String(req.query.q ?? '').trim().toLowerCase();
  const origin = String(req.query.origin ?? 'all');
  const state = String(req.query.state ?? 'all');

  let foods = getFoodsFromDb();
  if (q) {
    foods = foods.filter(
      (f) =>
        f.name.toLowerCase().includes(q) ||
        f.name_fa.includes(q) ||
        f.category.toLowerCase().includes(q)
    );
  }
  if (origin === 'persian' || origin === 'international') {
    foods = foods.filter((f) => f.origin === origin);
  }
  if (state === 'raw' || state === 'cooked' || state === 'prepared') {
    foods = foods.filter((f) => f.state === state);
  }
  res.json({ foods });
});

apiRouter.post('/foods', requireAuth, (req: AuthedRequest, res: Response) => {
  const schema = z.object({
    name: z.string().min(2).max(120),
    name_fa: z.string().max(120).optional(),
    category: z.string().min(2).max(40),
    origin: z.enum(['persian', 'international']),
    state: z.enum(['raw', 'cooked', 'prepared']),
    calories_per_100g: z.number().min(0).max(950),
    protein_per_100g: z.number().min(0).max(100),
    carbs_per_100g: z.number().min(0).max(100),
    fat_per_100g: z.number().min(0).max(100),
    fiber_per_100g: z.number().min(0).max(80).default(0),
    default_serving_g: z.number().min(5).max(1000).default(100),
    household_unit: z.string().max(40).default('serving'),
    price_per_kg: z.number().min(0).nullable().optional(),
    supplier_name: z.string().max(80).nullable().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid food item fields.', details: parsed.error.flatten() });
    return;
  }
  const d = parsed.data;
  const ins = db
    .prepare(`
      INSERT INTO food_items (
        name, name_fa, category, origin, state, calories_per_100g, protein_per_100g,
        carbs_per_100g, fat_per_100g, fiber_per_100g, default_serving_g,
        household_unit, household_unit_fa, is_verified, is_custom
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 1)
    `)
    .run(
      d.name,
      d.name_fa || d.name,
      d.category,
      d.origin,
      d.state,
      d.calories_per_100g,
      d.protein_per_100g,
      d.carbs_per_100g,
      d.fat_per_100g,
      d.fiber_per_100g,
      d.default_serving_g,
      d.household_unit,
      d.household_unit
    );
  const foodId = Number(ins.lastInsertRowid);
  if (d.price_per_kg && d.price_per_kg > 0) {
    db.prepare(`
      INSERT INTO food_prices (food_item_id, price_per_kg, currency, supplier_name, is_estimate)
      VALUES (?, ?, 'USD', ?, 0)
    `).run(foodId, d.price_per_kg, d.supplier_name ?? 'User Entry');
  }

  const foods = getFoodsFromDb();
  res.status(201).json({ food: foods.find((f) => f.id === foodId) });
});

apiRouter.put('/foods/:id/price', requireAuth, (req: AuthedRequest, res: Response) => {
  const foodId = Number(req.params.id);
  const schema = z.object({
    price_per_kg: z.number().positive().max(100000000),
    currency: z.enum(['USD', 'IRR_TOMAN']).default('USD'),
    supplier_name: z.string().max(80).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Valid price_per_kg required.' });
    return;
  }

  db.prepare(`
    INSERT INTO food_prices (food_item_id, price_per_kg, currency, supplier_name, is_estimate, updated_at)
    VALUES (?, ?, ?, ?, 0, datetime('now'))
    ON CONFLICT(food_item_id) DO UPDATE SET
      price_per_kg = excluded.price_per_kg,
      currency = excluded.currency,
      supplier_name = COALESCE(excluded.supplier_name, food_prices.supplier_name),
      is_estimate = 0,
      updated_at = datetime('now')
  `).run(foodId, parsed.data.price_per_kg, parsed.data.currency, parsed.data.supplier_name ?? 'Local Store');

  res.json({ ok: true });
});

apiRouter.get('/nutrition/logs', requireAuth, (req: AuthedRequest, res: Response) => {
  const userId = req.userId!;
  const logDate = typeof req.query.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date)
    ? req.query.date
    : todayISO();

  const entries = db
    .prepare(`SELECT * FROM meal_entries WHERE user_id = ? AND log_date = ? ORDER BY id ASC`)
    .all(userId, logDate);

  const history = getNutritionSummaryData(userId, 14);
  res.json({ log_date: logDate, entries, history });
});

apiRouter.post('/nutrition/logs', requireAuth, (req: AuthedRequest, res: Response) => {
  const userId = req.userId!;
  const schema = z.object({
    log_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    meal_slot: z.enum(['breakfast', 'lunch', 'dinner', 'snack', 'pre_workout', 'post_workout']),
    food_item_id: z.number().int().positive(),
    grams: z.number().min(1).max(3000),
    household_qty: z.number().positive().nullable().optional(),
    household_unit: z.string().max(40).nullable().optional(),
    source: z.enum(['database', 'ai_photo_confirmed', 'custom', 'meal_plan']).default('database'),
  });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid meal entry.', details: parsed.error.flatten() });
    return;
  }

  const food = getFoodsFromDb().find((f) => f.id === parsed.data.food_item_id);
  if (!food) {
    res.status(404).json({ error: 'Food item not found.' });
    return;
  }

  const macros = calculateIngredientMacros(food, parsed.data.grams);
  const cost = calculateIngredientCost(food.price_per_kg, parsed.data.grams);

  const ins = db
    .prepare(`
      INSERT INTO meal_entries (
        user_id, log_date, meal_slot, food_item_id, food_name, food_state,
        grams, household_qty, household_unit, calories, protein_g, carbs_g, fat_g, fiber_g, estimated_cost, source
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      userId,
      parsed.data.log_date ?? todayISO(),
      parsed.data.meal_slot,
      food.id,
      food.name,
      food.state,
      parsed.data.grams,
      parsed.data.household_qty ?? Math.round((parsed.data.grams / food.default_serving_g) * 10) / 10,
      parsed.data.household_unit ?? food.household_unit,
      macros.calories,
      macros.protein_g,
      macros.carbs_g,
      macros.fat_g,
      macros.fiber_g,
      cost,
      parsed.data.source
    );

  const created = db
    .prepare(`SELECT * FROM meal_entries WHERE id = ?`)
    .get(Number(ins.lastInsertRowid));
  res.status(201).json({ entry: created });
});

apiRouter.post('/nutrition/confirm-scan', requireAuth, (req: AuthedRequest, res: Response) => {
  const userId = req.userId!;
  const schema = z.object({
    log_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    meal_slot: z.enum(['breakfast', 'lunch', 'dinner', 'snack', 'pre_workout', 'post_workout']),
    items: z
      .array(
        z.object({
          food_item_id: z.number().int().positive().nullable().optional(),
          food_name: z.string().min(1).max(160),
          food_state: z.enum(['raw', 'cooked', 'prepared']).default('cooked'),
          grams: z.number().min(1).max(3000),
          calories: z.number().min(0).max(5000),
          protein_g: z.number().min(0).max(400),
          carbs_g: z.number().min(0).max(600),
          fat_g: z.number().min(0).max(300),
          fiber_g: z.number().min(0).max(120).default(0),
          household_unit: z.string().max(60).optional(),
        })
      )
      .min(1),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid confirmed meal items.', details: parsed.error.flatten() });
    return;
  }

  const allFoods = getFoodsFromDb();
  const logDate = parsed.data.log_date ?? todayISO();
  const createdIds: number[] = [];

  const insertStmt = db.prepare(`
    INSERT INTO meal_entries (
      user_id, log_date, meal_slot, food_item_id, food_name, food_state,
      grams, household_qty, household_unit, calories, protein_g, carbs_g, fat_g, fiber_g, estimated_cost, source
    ) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, 'ai_photo_confirmed')
  `);

  const tx = db.transaction(() => {
    for (const item of parsed.data.items) {
      const matched = item.food_item_id ? allFoods.find((f) => f.id === item.food_item_id) : null;
      const cost = matched ? calculateIngredientCost(matched.price_per_kg, item.grams) : 0;
      const r = insertStmt.run(
        userId,
        logDate,
        parsed.data.meal_slot,
        matched?.id ?? null,
        item.food_name,
        item.food_state,
        item.grams,
        item.household_unit ?? 'serving',
        Math.round(item.calories),
        Math.round(item.protein_g * 10) / 10,
        Math.round(item.carbs_g * 10) / 10,
        Math.round(item.fat_g * 10) / 10,
        Math.round(item.fiber_g * 10) / 10,
        cost
      );
      createdIds.push(Number(r.lastInsertRowid));
    }
  });
  tx();

  res.status(201).json({ saved_count: createdIds.length, ids: createdIds });
});

apiRouter.delete('/nutrition/logs/:id', requireAuth, (req: AuthedRequest, res: Response) => {
  const userId = req.userId!;
  const id = Number(req.params.id);
  db.prepare(`DELETE FROM meal_entries WHERE id = ? AND user_id = ?`).run(id, userId);
  res.json({ ok: true });
});

apiRouter.post('/ai/food-scan', requireAuth, async (req: AuthedRequest, res: Response) => {
  const schema = z.object({
    image_data_url: z.string().min(40),
    user_hint: z.string().max(300).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please upload a valid meal photograph (JPEG, PNG, or WebP).' });
    return;
  }
  const extracted = extractBase64Image(parsed.data.image_data_url);
  if (!extracted) {
    res.status(400).json({ error: 'Unsupported image format or file too large (max 8MB JPEG/PNG/WebP).' });
    return;
  }
  try {
    const result = await analyzeFoodPhoto({
      base64Data: extracted.base64Data,
      mimeType: extracted.mimeType,
      userHint: parsed.data.user_hint,
    });
    res.json(result);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Food recognition failed.';
    res.status(502).json({ error: message });
  }
});

apiRouter.post('/nutrition/budget-plan', requireAuth, (req: AuthedRequest, res: Response) => {
  const userId = req.userId!;
  const profile = getUserProfileRecord(userId);
  const schema = z.object({
    monthly_budget: z.number().min(30).max(500000000).optional(),
    max_prep_minutes: z.number().int().min(10).max(120).default(30),
    meals_per_day: z.union([z.literal(3), z.literal(4)]).default(4),
    excluded_food_ids: z.array(z.number().int()).default([]),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid budget plan parameters.' });
    return;
  }

  const foods = getFoodsFromDb();
  const plan = optimizeBudgetMealPlan(foods, {
    calorieTarget: profile.daily_calorie_target,
    proteinTargetG: profile.protein_target_g,
    carbsTargetG: profile.carbs_target_g,
    fatTargetG: profile.fat_target_g,
    monthlyBudget: parsed.data.monthly_budget ?? profile.monthly_food_budget,
    currency: profile.budget_currency,
    maxPrepMinutes: parsed.data.max_prep_minutes,
    mealsPerDay: parsed.data.meals_per_day,
    excludedFoodIds: parsed.data.excluded_food_ids,
  });

  res.json({ plan });
});

// ==========================================
// MODULE 3: BODY TRANSFORMATION & MEASUREMENTS
// ==========================================

apiRouter.get('/measurements', requireAuth, (req: AuthedRequest, res: Response) => {
  const userId = req.userId!;
  const rows = db
    .prepare(`SELECT * FROM body_measurements WHERE user_id = ? ORDER BY recorded_date DESC, id DESC LIMIT 60`)
    .all(userId);
  res.json({ measurements: rows });
});

apiRouter.post('/measurements', requireAuth, (req: AuthedRequest, res: Response) => {
  const userId = req.userId!;
  const schema = z.object({
    recorded_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    weight_kg: z.number().min(35).max(250),
    waist_cm: z.number().min(45).max(180).nullable().optional(),
    chest_cm: z.number().min(55).max(180).nullable().optional(),
    arm_cm: z.number().min(18).max(70).nullable().optional(),
    thigh_cm: z.number().min(30).max(110).nullable().optional(),
    hip_cm: z.number().min(60).max(180).nullable().optional(),
    neck_cm: z.number().min(25).max(65).nullable().optional(),
    notes: z.string().max(400).nullable().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid measurement input.', details: parsed.error.flatten() });
    return;
  }
  const d = parsed.data;
  const ins = db
    .prepare(`
      INSERT INTO body_measurements (
        user_id, recorded_date, weight_kg, waist_cm, chest_cm, arm_cm, thigh_cm, hip_cm, neck_cm, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      userId,
      d.recorded_date ?? todayISO(),
      d.weight_kg,
      d.waist_cm ?? null,
      d.chest_cm ?? null,
      d.arm_cm ?? null,
      d.thigh_cm ?? null,
      d.hip_cm ?? null,
      d.neck_cm ?? null,
      d.notes ?? null
    );

  // Sync current weight on unified user profile
  db.prepare(`UPDATE user_profiles SET current_weight_kg = ?, updated_at = datetime('now') WHERE user_id = ?`).run(
    d.weight_kg,
    userId
  );

  const created = db
    .prepare(`SELECT * FROM body_measurements WHERE id = ?`)
    .get(Number(ins.lastInsertRowid));
  res.status(201).json({ measurement: created });
});

apiRouter.get('/photos', requireAuth, (req: AuthedRequest, res: Response) => {
  const userId = req.userId!;
  const rows = db
    .prepare(`SELECT * FROM progress_photos WHERE user_id = ? ORDER BY recorded_date DESC, id DESC`)
    .all(userId) as Array<Record<string, unknown>>;

  const photos = rows.map((r) => ({
    id: Number(r.id),
    recorded_date: String(r.recorded_date),
    pose: r.pose as 'front' | 'side' | 'back',
    lighting_note: r.lighting_note ? String(r.lighting_note) : null,
    weight_at_date: r.weight_at_date !== null ? Number(r.weight_at_date) : null,
    image_data_url: decryptSensitivePayload(String(r.encrypted_image_data)),
    ai_analysis: r.ai_analysis_json ? JSON.parse(String(r.ai_analysis_json)) : null,
    created_at: String(r.created_at),
  }));

  res.json({ photos });
});

apiRouter.post('/photos', requireAuth, (req: AuthedRequest, res: Response) => {
  const userId = req.userId!;
  const schema = z.object({
    recorded_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    pose: z.enum(['front', 'side', 'back']),
    lighting_note: z.string().max(200).optional(),
    weight_at_date: z.number().min(35).max(250).nullable().optional(),
    image_data_url: z.string().min(40),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid photo upload.' });
    return;
  }
  const extracted = extractBase64Image(parsed.data.image_data_url);
  if (!extracted) {
    res.status(400).json({ error: 'Only JPEG, PNG, or WebP images under 8MB are allowed.' });
    return;
  }

  const encrypted = encryptSensitivePayload(parsed.data.image_data_url);
  const profile = getUserProfileRecord(userId);
  const ins = db
    .prepare(`
      INSERT INTO progress_photos (user_id, recorded_date, pose, lighting_note, weight_at_date, encrypted_image_data)
      VALUES (?, ?, ?, ?, ?, ?)
    `)
    .run(
      userId,
      parsed.data.recorded_date ?? todayISO(),
      parsed.data.pose,
      parsed.data.lighting_note ?? 'Morning natural front light',
      parsed.data.weight_at_date ?? profile.current_weight_kg,
      encrypted
    );

  res.status(201).json({
    photo: {
      id: Number(ins.lastInsertRowid),
      recorded_date: parsed.data.recorded_date ?? todayISO(),
      pose: parsed.data.pose,
      lighting_note: parsed.data.lighting_note ?? 'Morning natural front light',
      weight_at_date: parsed.data.weight_at_date ?? profile.current_weight_kg,
      image_data_url: parsed.data.image_data_url,
      ai_analysis: null,
      created_at: new Date().toISOString(),
    },
  });
});

apiRouter.delete('/photos/:id', requireAuth, (req: AuthedRequest, res: Response) => {
  const userId = req.userId!;
  db.prepare(`DELETE FROM progress_photos WHERE id = ? AND user_id = ?`).run(
    Number(req.params.id),
    userId
  );
  res.json({ ok: true });
});

apiRouter.post('/ai/body-analyze', requireAuth, async (req: AuthedRequest, res: Response) => {
  const userId = req.userId!;
  const schema = z.object({
    photo_ids: z.array(z.number().int().positive()).min(1).max(2),
    language: z.enum(['en', 'fa']).default('en'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Select 1 or 2 progress photos to analyze.' });
    return;
  }

  const placeholders = parsed.data.photo_ids.map(() => '?').join(',');
  const rows = db
    .prepare(`SELECT * FROM progress_photos WHERE user_id = ? AND id IN (${placeholders}) ORDER BY recorded_date ASC`)
    .all(userId, ...parsed.data.photo_ids) as Array<Record<string, unknown>>;

  if (rows.length === 0) {
    res.status(404).json({ error: 'Selected photos not found.' });
    return;
  }

  const images = [];
  for (const r of rows) {
    const dataUrl = decryptSensitivePayload(String(r.encrypted_image_data));
    const ext = extractBase64Image(dataUrl);
    if (ext) {
      images.push({
        mimeType: ext.mimeType,
        base64Data: ext.base64Data,
        label: `${String(r.recorded_date)} (${r.weight_at_date ?? '?'} kg)`,
      });
    }
  }

  try {
    const analysis = await analyzeBodyProgressPhotos({
      images,
      pose: String(rows[0].pose),
      language: parsed.data.language,
    });
    const latestId = Number(rows[rows.length - 1].id);
    db.prepare(`UPDATE progress_photos SET ai_analysis_json = ? WHERE id = ? AND user_id = ?`).run(
      JSON.stringify(analysis),
      latestId,
      userId
    );
    res.json({ analysis });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Body visual analysis failed.';
    res.status(502).json({ error: message });
  }
});

// ==========================================
// RECOVERY, HYDRATION & SUPPLEMENTS
// ==========================================

apiRouter.get('/recovery', requireAuth, (req: AuthedRequest, res: Response) => {
  const userId = req.userId!;
  const logs = getSleepAndRecoveryHistory(userId, 21);
  res.json({ logs });
});

apiRouter.post('/recovery', requireAuth, (req: AuthedRequest, res: Response) => {
  const userId = req.userId!;
  const schema = z.object({
    log_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    sleep_hours: z.number().min(2).max(16),
    sleep_quality: z.number().int().min(1).max(10),
    steps: z.number().int().min(0).max(60000),
    water_ml: z.number().int().min(0).max(12000),
    soreness: z.number().int().min(1).max(10),
    fatigue: z.number().int().min(1).max(10),
    energy: z.number().int().min(1).max(10),
    is_rest_day: z.boolean().default(false),
    notes: z.string().max(400).nullable().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid recovery check-in values.' });
    return;
  }
  const d = parsed.data;
  const logDate = d.log_date ?? todayISO();
  // Transparent heuristic readiness (explicitly labeled non-medical in UI)
  const readiness = Math.max(
    20,
    Math.min(
      100,
      Math.round(
        (Math.min(d.sleep_hours, 8.5) / 8.5) * 35 +
          (d.sleep_quality / 10) * 20 +
          (d.energy / 10) * 25 +
          ((11 - d.fatigue) / 10) * 12 +
          ((11 - d.soreness) / 10) * 8
      )
    )
  );

  db.prepare(`
    INSERT INTO recovery_logs (
      user_id, log_date, sleep_hours, sleep_quality, steps, water_ml,
      soreness, fatigue, energy, readiness_score, is_rest_day, notes
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(user_id, log_date) DO UPDATE SET
      sleep_hours = excluded.sleep_hours,
      sleep_quality = excluded.sleep_quality,
      steps = excluded.steps,
      water_ml = excluded.water_ml,
      soreness = excluded.soreness,
      fatigue = excluded.fatigue,
      energy = excluded.energy,
      readiness_score = excluded.readiness_score,
      is_rest_day = excluded.is_rest_day,
      notes = excluded.notes
  `).run(
    userId,
    logDate,
    d.sleep_hours,
    d.sleep_quality,
    d.steps,
    d.water_ml,
    d.soreness,
    d.fatigue,
    d.energy,
    readiness,
    d.is_rest_day ? 1 : 0,
    d.notes ?? null
  );

  const saved = db
    .prepare(`SELECT * FROM recovery_logs WHERE user_id = ? AND log_date = ?`)
    .get(userId, logDate);
  res.json({ recovery: saved });
});

apiRouter.post('/recovery/water', requireAuth, (req: AuthedRequest, res: Response) => {
  const userId = req.userId!;
  const schema = z.object({ delta_ml: z.number().int().min(-1000).max(2000) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid water delta.' });
    return;
  }
  const today = todayISO();
  const existing = db
    .prepare(`SELECT water_ml FROM recovery_logs WHERE user_id = ? AND log_date = ?`)
    .get(userId, today) as { water_ml: number } | undefined;

  if (existing) {
    const nextWater = Math.max(0, existing.water_ml + parsed.data.delta_ml);
    db.prepare(`UPDATE recovery_logs SET water_ml = ? WHERE user_id = ? AND log_date = ?`).run(
      nextWater,
      userId,
      today
    );
  } else {
    db.prepare(`
      INSERT INTO recovery_logs (user_id, log_date, water_ml)
      VALUES (?, ?, ?)
    `).run(userId, today, Math.max(0, parsed.data.delta_ml));
  }

  const updated = db
    .prepare(`SELECT * FROM recovery_logs WHERE user_id = ? AND log_date = ?`)
    .get(userId, today);
  res.json({ recovery: updated });
});

apiRouter.get('/supplements', requireAuth, (req: AuthedRequest, res: Response) => {
  const userId = req.userId!;
  const today = todayISO();
  const rows = db
    .prepare(`
      SELECT s.*, COALESCE(sl.taken, 0) as taken_today
      FROM supplements s
      LEFT JOIN supplement_logs sl ON sl.supplement_id = s.id AND sl.log_date = ?
      WHERE s.user_id = ?
      ORDER BY s.is_active DESC, s.id ASC
    `)
    .all(today, userId);
  res.json({ supplements: rows });
});

apiRouter.post('/supplements', requireAuth, (req: AuthedRequest, res: Response) => {
  const userId = req.userId!;
  const schema = z.object({
    name: z.string().min(2).max(100),
    dosage: z.string().min(1).max(60),
    frequency: z.string().min(1).max(60),
    timing: z.string().max(100).default('With meal'),
    estimated_monthly_cost: z.number().min(0).max(10000000).default(0),
    notes: z.string().max(300).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid supplement fields.' });
    return;
  }
  const d = parsed.data;
  const ins = db
    .prepare(`
      INSERT INTO supplements (
        user_id, name, dosage, frequency, timing, start_date, estimated_monthly_cost, currency, is_active, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 'USD', 1, ?)
    `)
    .run(userId, d.name, d.dosage, d.frequency, d.timing, todayISO(), d.estimated_monthly_cost, d.notes ?? null);

  const created = db.prepare(`SELECT * FROM supplements WHERE id = ?`).get(Number(ins.lastInsertRowid));
  res.status(201).json({ supplement: created });
});

apiRouter.post('/supplements/:id/toggle-today', requireAuth, (req: AuthedRequest, res: Response) => {
  const userId = req.userId!;
  const id = Number(req.params.id);
  const owned = db
    .prepare(`SELECT id FROM supplements WHERE id = ? AND user_id = ?`)
    .get(id, userId);
  if (!owned) {
    res.status(404).json({ error: 'Supplement not found.' });
    return;
  }
  const today = todayISO();
  const existing = db
    .prepare(`SELECT taken FROM supplement_logs WHERE supplement_id = ? AND log_date = ?`)
    .get(id, today) as { taken: number } | undefined;

  const nextTaken = existing?.taken ? 0 : 1;
  db.prepare(`
    INSERT INTO supplement_logs (supplement_id, log_date, taken)
    VALUES (?, ?, ?)
    ON CONFLICT(supplement_id, log_date) DO UPDATE SET taken = excluded.taken
  `).run(id, today, nextTaken);

  res.json({ taken_today: Boolean(nextTaken) });
});

apiRouter.delete('/supplements/:id', requireAuth, (req: AuthedRequest, res: Response) => {
  const userId = req.userId!;
  db.prepare(`DELETE FROM supplements WHERE id = ? AND user_id = ?`).run(
    Number(req.params.id),
    userId
  );
  res.json({ ok: true });
});

// ==========================================
// MODULE 5: PLATEAU ANALYTICS, WEEKLY REPORTS & AI COACH
// ==========================================

apiRouter.get('/analytics/plateau', requireAuth, (req: AuthedRequest, res: Response) => {
  const userId = req.userId!;
  const report = computeFullPlateauReport(userId);
  const storedRecs = db
    .prepare(`SELECT * FROM ai_recommendations WHERE user_id = ? ORDER BY id DESC LIMIT 20`)
    .all(userId) as Array<Record<string, unknown>>;

  const formattedRecs = storedRecs.map((r) => ({
    ...r,
    action_payload: r.action_payload_json ? JSON.parse(String(r.action_payload_json)) : null,
  }));

  res.json({ report, recommendations: formattedRecs });
});

apiRouter.post('/recommendations/:id/respond', requireAuth, (req: AuthedRequest, res: Response) => {
  const userId = req.userId!;
  const recId = Number(req.params.id);
  const schema = z.object({ decision: z.enum(['approved', 'dismissed']) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Decision must be approved or dismissed.' });
    return;
  }

  const rec = db
    .prepare(`SELECT * FROM ai_recommendations WHERE id = ? AND user_id = ?`)
    .get(recId, userId) as Record<string, unknown> | undefined;

  if (!rec) {
    res.status(404).json({ error: 'Recommendation not found.' });
    return;
  }

  db.prepare(`UPDATE ai_recommendations SET status = ? WHERE id = ?`).run(
    parsed.data.decision,
    recId
  );

  // Only apply plan mutations upon explicit user approval
  if (parsed.data.decision === 'approved' && rec.action_payload_json) {
    const payload = JSON.parse(String(rec.action_payload_json)) as Record<string, unknown>;
    const profile = getUserProfileRecord(userId);
    const nextCalories =
      typeof payload.daily_calorie_target === 'number'
        ? payload.daily_calorie_target
        : typeof payload.new_daily_calorie_target === 'number'
          ? payload.new_daily_calorie_target
          : profile.daily_calorie_target;
    const nextProtein =
      typeof payload.protein_target_g === 'number'
        ? payload.protein_target_g
        : profile.protein_target_g;
    const nextSteps =
      typeof payload.delta_steps === 'number'
        ? profile.steps_target + payload.delta_steps
        : profile.steps_target;

    db.prepare(`
      UPDATE user_profiles
      SET daily_calorie_target = ?, protein_target_g = ?, steps_target = ?, updated_at = datetime('now')
      WHERE user_id = ?
    `).run(nextCalories, nextProtein, nextSteps, userId);

    db.prepare(`
      INSERT INTO plan_change_history (user_id, change_type, summary, before_json, after_json, approved_by_user)
      VALUES (?, 'ai_recommendation_approved', ?, ?, ?, 1)
    `).run(
      userId,
      `Approved: ${String(rec.title)}`,
      JSON.stringify({
        calories: profile.daily_calorie_target,
        protein: profile.protein_target_g,
        steps: profile.steps_target,
      }),
      JSON.stringify({ calories: nextCalories, protein: nextProtein, steps: nextSteps })
    );
  }

  res.json({ ok: true, status: parsed.data.decision });
});

apiRouter.get('/reports/weekly', requireAuth, (req: AuthedRequest, res: Response) => {
  const userId = req.userId!;
  const rows = db
    .prepare(`SELECT * FROM weekly_reports WHERE user_id = ? ORDER BY id DESC LIMIT 12`)
    .all(userId) as Array<{ id: number; report_json: string; created_at: string }>;

  const reports = rows.map((r) => ({
    id: r.id,
    created_at: r.created_at,
    ...JSON.parse(r.report_json),
  }));

  res.json({ reports });
});

apiRouter.post('/reports/weekly/generate', requireAuth, (req: AuthedRequest, res: Response) => {
  const userId = req.userId!;
  const report = buildDeterministicWeeklyReport(userId);
  const ins = db
    .prepare(`INSERT INTO weekly_reports (user_id, week_start, week_end, report_json) VALUES (?, ?, ?, ?)`)
    .run(userId, report.week_start, report.week_end, JSON.stringify(report));

  res.status(201).json({
    report: {
      id: Number(ins.lastInsertRowid),
      created_at: new Date().toISOString(),
      ...report,
    },
  });
});

apiRouter.get('/coach/messages', requireAuth, (req: AuthedRequest, res: Response) => {
  const userId = req.userId!;
  const rows = db
    .prepare(`SELECT * FROM ai_messages WHERE user_id = ? ORDER BY id ASC LIMIT 60`)
    .all(userId) as Array<Record<string, unknown>>;

  const messages = rows.map((m) => ({
    id: Number(m.id),
    role: m.role as 'user' | 'assistant',
    content: String(m.content),
    tools_used: JSON.parse(String(m.tools_used_json || '[]')),
    pending_plan_change: m.pending_change_json ? JSON.parse(String(m.pending_change_json)) : null,
    created_at: String(m.created_at),
  }));

  res.json({ messages });
});

apiRouter.post('/coach/chat', requireAuth, async (req: AuthedRequest, res: Response) => {
  const userId = req.userId!;
  const schema = z.object({
    message: z.string().min(1).max(2000),
    language: z.enum(['en', 'fa']).default('en'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please enter a message for your AI Coach.' });
    return;
  }

  db.prepare(`INSERT INTO ai_messages (user_id, role, content, tools_used_json) VALUES (?, 'user', ?, '[]')`).run(
    userId,
    parsed.data.message
  );

  try {
    const turn = await runAICoachTurn({
      userId,
      message: parsed.data.message,
      language: parsed.data.language,
    });

    const ins = db
      .prepare(`
        INSERT INTO ai_messages (user_id, role, content, tools_used_json, pending_change_json)
        VALUES (?, 'assistant', ?, ?, ?)
      `)
      .run(
        userId,
        turn.reply,
        JSON.stringify(turn.toolsUsed),
        turn.pendingPlanChange ? JSON.stringify(turn.pendingPlanChange) : null
      );

    res.json({
      message: {
        id: Number(ins.lastInsertRowid),
        role: 'assistant',
        content: turn.reply,
        tools_used: turn.toolsUsed,
        pending_plan_change: turn.pendingPlanChange,
        created_at: new Date().toISOString(),
      },
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'AI Coach failed to respond.';
    res.status(502).json({ error: msg });
  }
});

apiRouter.delete('/coach/messages', requireAuth, (req: AuthedRequest, res: Response) => {
  const userId = req.userId!;
  db.prepare(`DELETE FROM ai_messages WHERE user_id = ?`).run(userId);
  res.json({ ok: true });
});

// ==========================================
// NOTIFICATIONS & DATA PRIVACY (EXPORT / DELETE)
// ==========================================

apiRouter.get('/notifications', requireAuth, (req: AuthedRequest, res: Response) => {
  const userId = req.userId!;
  const rows = db
    .prepare(`SELECT pref_key as key, label, label_fa, enabled, reminder_time, frequency FROM notification_preferences WHERE user_id = ? ORDER BY id ASC`)
    .all(userId) as Array<Record<string, unknown>>;
  res.json({
    preferences: rows.map((r) => ({
      ...r,
      enabled: Boolean(r.enabled),
    })),
  });
});

apiRouter.put('/notifications/:key', requireAuth, (req: AuthedRequest, res: Response) => {
  const userId = req.userId!;
  const schema = z.object({
    enabled: z.boolean().optional(),
    reminder_time: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid notification preference.' });
    return;
  }
  const existing = db
    .prepare(`SELECT * FROM notification_preferences WHERE user_id = ? AND pref_key = ?`)
    .get(userId, req.params.key) as { enabled: number; reminder_time: string } | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Notification preference not found.' });
    return;
  }
  db.prepare(`
    UPDATE notification_preferences
    SET enabled = ?, reminder_time = ?
    WHERE user_id = ? AND pref_key = ?
  `).run(
    parsed.data.enabled !== undefined ? (parsed.data.enabled ? 1 : 0) : existing.enabled,
    parsed.data.reminder_time ?? existing.reminder_time,
    userId,
    req.params.key
  );
  res.json({ ok: true });
});

apiRouter.get('/privacy/export', requireAuth, (req: AuthedRequest, res: Response) => {
  const userId = req.userId!;
  const payload = {
    exported_at: new Date().toISOString(),
    profile: getUserProfileRecord(userId),
    body_measurements: db.prepare(`SELECT * FROM body_measurements WHERE user_id = ?`).all(userId),
    workout_sessions: getWorkoutHistoryData(userId, 200),
    meal_entries: db.prepare(`SELECT * FROM meal_entries WHERE user_id = ?`).all(userId),
    recovery_logs: db.prepare(`SELECT * FROM recovery_logs WHERE user_id = ?`).all(userId),
    supplements: db.prepare(`SELECT * FROM supplements WHERE user_id = ?`).all(userId),
    weekly_reports: db.prepare(`SELECT * FROM weekly_reports WHERE user_id = ?`).all(userId),
    plan_change_history: db.prepare(`SELECT * FROM plan_change_history WHERE user_id = ?`).all(userId),
    progress_photos_metadata: db
      .prepare(`SELECT id, recorded_date, pose, lighting_note, weight_at_date, created_at FROM progress_photos WHERE user_id = ?`)
      .all(userId),
  };
  res.setHeader('Content-Disposition', `attachment; filename="kinetix-export-${todayISO()}.json"`);
  res.json(payload);
});

apiRouter.post('/privacy/reset-data', requireAuth, (req: AuthedRequest, res: Response) => {
  const userId = req.userId!;
  const tx = db.transaction(() => {
    db.prepare(`DELETE FROM progress_photos WHERE user_id = ?`).run(userId);
    db.prepare(`DELETE FROM ai_messages WHERE user_id = ?`).run(userId);
    db.prepare(`DELETE FROM ai_recommendations WHERE user_id = ?`).run(userId);
    db.prepare(`DELETE FROM weekly_reports WHERE user_id = ?`).run(userId);
    db.prepare(`DELETE FROM meal_entries WHERE user_id = ?`).run(userId);
    db.prepare(`DELETE FROM workout_sessions WHERE user_id = ?`).run(userId);
    db.prepare(`DELETE FROM body_measurements WHERE user_id = ?`).run(userId);
    db.prepare(`DELETE FROM recovery_logs WHERE user_id = ?`).run(userId);
    db.prepare(`DELETE FROM plan_change_history WHERE user_id = ?`).run(userId);
  });
  tx();
  res.json({ ok: true });
});
