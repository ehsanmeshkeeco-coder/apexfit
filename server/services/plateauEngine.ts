import { calculateEstimated1RM } from './workoutEngine';

export interface WeightPoint {
  date: string;
  weight_kg: number;
  waist_cm: number | null;
}

export interface ExerciseSessionSummary {
  date: string;
  exercise_id: number;
  exercise_name: string;
  best_e1rm: number;
  total_volume: number;
  avg_rir: number | null;
}

export interface NutritionDaySummary {
  date: string;
  calories: number;
  protein_g: number;
}

export interface RecoveryDaySummary {
  date: string;
  sleep_hours: number;
  fatigue: number;
  readiness_score: number;
  steps: number;
}

export interface PlateauAnalysisInput {
  measurements: WeightPoint[];
  exerciseSessions: ExerciseSessionSummary[];
  nutritionDays: NutritionDaySummary[];
  recoveryDays: RecoveryDaySummary[];
  calorieTarget: number;
  proteinTargetG: number;
  plannedWorkoutsPerWeek: number;
  completedWorkoutsLast14Days: number;
}

export interface StructuredInsight {
  category: 'training' | 'nutrition' | 'recovery' | 'plateau' | 'recomposition';
  severity: 'info' | 'attention' | 'action_needed';
  title: string;
  observed_pattern: string;
  supporting_data: string;
  explanation: string;
  suggested_action: string;
  evaluation_period: string;
  action_payload: Record<string, unknown> | null;
}

export interface PlateauAnalysisReport {
  status: 'progressing' | 'recomposition' | 'plateau_detected' | 'recovery_limited' | 'insufficient_data';
  weight_rolling_avg_recent: number | null;
  weight_rolling_avg_prior: number | null;
  weight_weekly_rate_kg: number | null;
  waist_change_cm: number | null;
  avg_calorie_adherence_pct: number;
  avg_protein_adherence_pct: number;
  avg_sleep_hours: number;
  avg_fatigue: number;
  strength_trend_pct: number;
  insights: StructuredInsight[];
}

export function computeRollingAverage(values: number[]): number | null {
  if (values.length === 0) return null;
  const sum = values.reduce((a, b) => a + b, 0);
  return Math.round((sum / values.length) * 100) / 100;
}

/**
 * Plateau Detection & Training Optimization Engine.
 * Evaluates rolling windows (never single isolated weigh-ins), recognizes positive
 * body recomposition, flags excessive deficits, strength plateaus, low protein, and fatigue.
 */
export function analyzeProgressAndPlateaus(input: PlateauAnalysisInput): PlateauAnalysisReport {
  const insights: StructuredInsight[] = [];

  const sortedMeasurements = [...input.measurements].sort((a, b) =>
    a.date.localeCompare(b.date)
  );

  // Rolling windows: compare earliest half vs recent half (requires >= 4 weigh-ins for trend reliability)
  const mid = Math.floor(sortedMeasurements.length / 2);
  const priorWeights = sortedMeasurements.slice(0, mid).map((m) => m.weight_kg);
  const recentWeights = sortedMeasurements.slice(mid).map((m) => m.weight_kg);
  const weightPrior = computeRollingAverage(priorWeights);
  const weightRecent = computeRollingAverage(recentWeights);

  let weightWeeklyRate: number | null = null;
  if (weightPrior !== null && weightRecent !== null && sortedMeasurements.length >= 4) {
    const firstDate = new Date(sortedMeasurements[0].date).getTime();
    const lastDate = new Date(sortedMeasurements[sortedMeasurements.length - 1].date).getTime();
    const weeks = Math.max(1, (lastDate - firstDate) / (1000 * 60 * 60 * 24 * 7));
    weightWeeklyRate = Math.round(((weightRecent - weightPrior) / Math.max(1, weeks / 2)) * 100) / 100;
  }

  // Waist trend
  const waistPoints = sortedMeasurements.filter((m) => m.waist_cm !== null);
  let waistChangeCm: number | null = null;
  if (waistPoints.length >= 2) {
    const firstWaist = waistPoints[0].waist_cm as number;
    const lastWaist = waistPoints[waistPoints.length - 1].waist_cm as number;
    waistChangeCm = Math.round((lastWaist - firstWaist) * 10) / 10;
  }

  // Nutrition adherence
  const loggedDays = input.nutritionDays.filter((d) => d.calories > 400);
  const avgCalories =
    loggedDays.length > 0
      ? loggedDays.reduce((s, d) => s + d.calories, 0) / loggedDays.length
      : 0;
  const avgProtein =
    loggedDays.length > 0
      ? loggedDays.reduce((s, d) => s + d.protein_g, 0) / loggedDays.length
      : 0;
  const avgCalorieAdherencePct =
    loggedDays.length > 0 && input.calorieTarget > 0
      ? Math.round((avgCalories / input.calorieTarget) * 100)
      : 0;
  const avgProteinAdherencePct =
    loggedDays.length > 0 && input.proteinTargetG > 0
      ? Math.round((avgProtein / input.proteinTargetG) * 100)
      : 0;

  // Recovery averages
  const avgSleep =
    input.recoveryDays.length > 0
      ? Math.round(
          (input.recoveryDays.reduce((s, r) => s + r.sleep_hours, 0) / input.recoveryDays.length) *
            10
        ) / 10
      : 0;
  const avgFatigue =
    input.recoveryDays.length > 0
      ? Math.round(
          (input.recoveryDays.reduce((s, r) => s + r.fatigue, 0) / input.recoveryDays.length) * 10
        ) / 10
      : 0;

  // Strength progression per exercise
  const byExercise = new Map<number, ExerciseSessionSummary[]>();
  for (const s of input.exerciseSessions) {
    const list = byExercise.get(s.exercise_id) ?? [];
    list.push(s);
    byExercise.set(s.exercise_id, list);
  }

  const exerciseDeltas: { name: string; pctChange: number; sessions: number; latestE1rm: number }[] = [];
  for (const [, sessions] of byExercise.entries()) {
    if (sessions.length < 2) continue;
    const ordered = [...sessions].sort((a, b) => a.date.localeCompare(b.date));
    const first = ordered[0].best_e1rm;
    const last = ordered[ordered.length - 1].best_e1rm;
    if (first > 0) {
      const pctChange = Math.round(((last - first) / first) * 1000) / 10;
      exerciseDeltas.push({
        name: ordered[0].exercise_name,
        pctChange,
        sessions: ordered.length,
        latestE1rm: last,
      });
    }
  }

  const strengthTrendPct =
    exerciseDeltas.length > 0
      ? Math.round(
          (exerciseDeltas.reduce((s, e) => s + e.pctChange, 0) / exerciseDeltas.length) * 10
        ) / 10
      : 0;

  // 1. Positive Body Recomposition Detection
  const weightStable =
    weightWeeklyRate !== null && Math.abs(weightWeeklyRate) <= 0.25;
  const waistShrinking = waistChangeCm !== null && waistChangeCm <= -1.0;
  const strengthRising = strengthTrendPct >= 2.5;

  let status: PlateauAnalysisReport['status'] = 'progressing';

  if (sortedMeasurements.length < 3 && exerciseDeltas.length === 0) {
    status = 'insufficient_data';
  }

  if (weightStable && waistShrinking && strengthRising) {
    status = 'recomposition';
    insights.push({
      category: 'recomposition',
      severity: 'info',
      title: 'Positive Body Recomposition Detected',
      observed_pattern:
        'Scale weight has remained stable while waist circumference decreased and gym strength increased.',
      supporting_data: `Rolling weight delta ${weightWeeklyRate} kg/wk · Waist ${waistChangeCm} cm · Strength +${strengthTrendPct}% across ${exerciseDeltas.length} tracked lifts.`,
      explanation:
        'For returning beginners, simultaneous muscle gain and fat loss commonly masks scale movement. This is a favorable outcome rather than a fat-loss plateau.',
      suggested_action:
        'Maintain your current calorie target and protein intake. Continue double progression in your 3-day Full Body split.',
      evaluation_period: '14 days',
      action_payload: null,
    });
  }

  // 2. Rapid Weight Loss + Declining Performance (Excessive Deficit)
  if (weightWeeklyRate !== null && weightWeeklyRate < -0.9 && strengthTrendPct < -1.0) {
    status = 'recovery_limited';
    const suggestedCalories = input.calorieTarget + 200;
    insights.push({
      category: 'nutrition',
      severity: 'action_needed',
      title: 'Potential Excessive Calorie Deficit',
      observed_pattern:
        'Body weight is dropping rapidly (>0.9 kg/week) while estimated strength is trending downward.',
      supporting_data: `Weight rate ${weightWeeklyRate} kg/wk · Avg strength ${strengthTrendPct}% · Avg intake ${Math.round(avgCalories)} kcal/day.`,
      explanation:
        'Losing more than ~1% bodyweight per week while performance drops increases muscle-loss risk and central fatigue.',
      suggested_action: `Consider increasing daily calories by +200 kcal (to ${suggestedCalories} kcal/day), primarily from pre/post-workout carbohydrates.`,
      evaluation_period: '14 days',
      action_payload: {
        type: 'update_calorie_target',
        new_daily_calorie_target: suggestedCalories,
      },
    });
  }

  // 3. Individual Exercise Plateau (>= 3 sessions, < 1% gain)
  const stalledLifts = exerciseDeltas.filter((e) => e.sessions >= 3 && e.pctChange <= 0.8);
  for (const stalled of stalledLifts.slice(0, 2)) {
    if (status === 'progressing') status = 'plateau_detected';
    insights.push({
      category: 'plateau',
      severity: 'attention',
      title: `${stalled.name} Progression Plateau`,
      observed_pattern: `No meaningful improvement in ${stalled.name} estimated 1RM over the last ${stalled.sessions} sessions.`,
      supporting_data: `e1RM change ${stalled.pctChange}% (current ${stalled.latestE1rm} kg) · Sleep avg ${avgSleep}h · Fatigue ${avgFatigue}/10.`,
      explanation:
        'Single-lift plateaus typically stem from accumulated local fatigue, inconsistent technique/tempo, insufficient rest between sets, or hitting the upper limit of linear loading.',
      suggested_action: `Audit bar path and rest a full 2.5–3 min between working sets on ${stalled.name}. If stalled one more week, drop load by 10% for a 1-week reset or rotate to an incline/dumbbell variation.`,
      evaluation_period: '2 sessions (~10–14 days)',
      action_payload: null,
    });
  }

  // 4. Weight & Waist Stalled Despite Consistent Calorie Logging
  if (
    !waistShrinking &&
    weightWeeklyRate !== null &&
    weightWeeklyRate >= -0.05 &&
    loggedDays.length >= 7 &&
    avgCalorieAdherencePct >= 92 &&
    avgCalorieAdherencePct <= 108
  ) {
    if (status === 'progressing') status = 'plateau_detected';
    insights.push({
      category: 'plateau',
      severity: 'attention',
      title: 'Fat-Loss Trend Stalled Across Rolling Window',
      observed_pattern:
        'Rolling average weight and waist measurements have remained flat despite consistent calorie logging.',
      supporting_data: `Weight rate ${weightWeeklyRate} kg/wk · Waist change ${waistChangeCm ?? 0} cm · Calorie adherence ${avgCalorieAdherencePct}% across ${loggedDays.length} days.`,
      explanation:
        'Daily energy expenditure (NEAT) often adapts downward during a deficit, or unmeasured cooking oils/raw-vs-cooked discrepancies can narrow the real deficit.',
      suggested_action:
        'First verify raw vs cooked weights and cooking oils for 7 days, and increase daily walking by +1,500 steps before reducing calories by 150 kcal.',
      evaluation_period: '14 days',
      action_payload: {
        type: 'update_steps_target',
        delta_steps: 1500,
      },
    });
  }

  // 5. Consistent Low Protein Adherence
  if (loggedDays.length >= 4 && avgProteinAdherencePct > 0 && avgProteinAdherencePct < 85) {
    insights.push({
      category: 'nutrition',
      severity: 'attention',
      title: 'Protein Intake Consistently Below Target',
      observed_pattern:
        'Average daily protein consumption is running below 85% of your muscle-retention target.',
      supporting_data: `Average ${Math.round(avgProtein)}g / ${input.proteinTargetG}g target (${avgProteinAdherencePct}% adherence over ${loggedDays.length} logged days).`,
      explanation:
        'Sub-optimal protein limits hypertrophy signaling and lean-mass preservation during body recomposition.',
      suggested_action:
        'Add one affordable high-protein anchor daily (e.g., 200g strained yogurt, 3 boiled eggs, 1 can tuna, or 1 scoop whey) via the Budget Optimizer.',
      evaluation_period: '7 days',
      action_payload: null,
    });
  }

  // 6. Sleep & Recovery Limitation
  if (input.recoveryDays.length >= 4 && (avgSleep < 6.5 || avgFatigue >= 7)) {
    status = 'recovery_limited';
    insights.push({
      category: 'recovery',
      severity: 'attention',
      title: 'Sleep & Fatigue Limiting Adaptation',
      observed_pattern:
        'Self-reported fatigue is elevated or average sleep duration is under 6.5 hours across recent check-ins.',
      supporting_data: `Avg sleep ${avgSleep} hrs/night · Subjective fatigue ${avgFatigue}/10 (non-medical self-report).`,
      explanation:
        'Short sleep blunts muscle protein synthesis, elevates hunger hormones, and reduces training drive.',
      suggested_action:
        'Prioritize a consistent 7.5-hour sleep window for the next week and avoid taking working sets to 0 RIR until fatigue drops below 5/10.',
      evaluation_period: '7 days',
      action_payload: null,
    });
  }

  // 7. Training Frequency Check
  const expectedWorkouts14d = input.plannedWorkoutsPerWeek * 2;
  if (expectedWorkouts14d >= 4 && input.completedWorkoutsLast14Days < expectedWorkouts14d * 0.65) {
    insights.push({
      category: 'training',
      severity: 'attention',
      title: 'Training Consistency Below Plan',
      observed_pattern:
        'Completed workouts over the past 14 days are below 65% of your scheduled 3-day Full Body plan.',
      supporting_data: `${input.completedWorkoutsLast14Days} of ${expectedWorkouts14d} planned sessions completed in the last 14 days.`,
      explanation:
        'For beginners, hitting 3 full-body sessions weekly drives neural strength gains far better than adding extra exercises to occasional workouts.',
      suggested_action:
        'Lock 3 fixed non-consecutive days (e.g., Sat/Mon/Wed or Mon/Wed/Fri) and keep sessions under 55 minutes.',
      evaluation_period: '14 days',
      action_payload: null,
    });
  }

  // Ensure positive reinforcement insight if progressing cleanly
  if (insights.length === 0 && status === 'progressing') {
    insights.push({
      category: 'training',
      severity: 'info',
      title: 'Steady Multi-Metric Progression',
      observed_pattern:
        'Training performance, nutrition adherence, and body composition trends are aligned with your hybrid physique phase.',
      supporting_data: `Strength trend +${strengthTrendPct}% · Protein adherence ${avgProteinAdherencePct}% · Avg sleep ${avgSleep}h.`,
      explanation:
        'No plateau or recovery bottleneck is detected across the current observation window.',
      suggested_action:
        'Stay the course — keep logging working sets with RIR and weekly waist/weight averages.',
      evaluation_period: '14 days',
      action_payload: null,
    });
  }

  return {
    status,
    weight_rolling_avg_recent: weightRecent,
    weight_rolling_avg_prior: weightPrior,
    weight_weekly_rate_kg: weightWeeklyRate,
    waist_change_cm: waistChangeCm,
    avg_calorie_adherence_pct: avgCalorieAdherencePct,
    avg_protein_adherence_pct: avgProteinAdherencePct,
    avg_sleep_hours: avgSleep,
    avg_fatigue: avgFatigue,
    strength_trend_pct: strengthTrendPct,
    insights,
  };
}

export function summarizeExerciseSessionsFromSets(
  sets: {
    session_date: string;
    exercise_id: number;
    exercise_name: string;
    weight_kg: number;
    reps: number;
    rir: number | null;
  }[]
): ExerciseSessionSummary[] {
  const grouped = new Map<string, typeof sets>();
  for (const s of sets) {
    const key = `${s.session_date}::${s.exercise_id}`;
    const arr = grouped.get(key) ?? [];
    arr.push(s);
    grouped.set(key, arr);
  }

  const summaries: ExerciseSessionSummary[] = [];
  for (const [, group] of grouped.entries()) {
    let bestE1rm = 0;
    let totalVolume = 0;
    const rirs: number[] = [];
    for (const s of group) {
      const e1rm = calculateEstimated1RM(s.weight_kg, s.reps);
      if (e1rm > bestE1rm) bestE1rm = e1rm;
      totalVolume += s.weight_kg * s.reps;
      if (s.rir !== null) rirs.push(s.rir);
    }
    summaries.push({
      date: group[0].session_date,
      exercise_id: group[0].exercise_id,
      exercise_name: group[0].exercise_name,
      best_e1rm: bestE1rm,
      total_volume: Math.round(totalVolume),
      avg_rir: rirs.length > 0 ? Math.round((rirs.reduce((a, b) => a + b, 0) / rirs.length) * 10) / 10 : null,
    });
  }
  return summaries.sort((a, b) => a.date.localeCompare(b.date));
}
