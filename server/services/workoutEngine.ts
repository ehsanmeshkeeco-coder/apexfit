import type { OverloadRecommendation } from '../../src/types/fitness';

export interface PreviousSetInput {
  set_number: number;
  weight_kg: number;
  reps: number;
  rir: number | null;
}

export interface OverloadInput {
  exercise_id: number;
  exercise_name: string;
  target_sets: number;
  rep_range_min: number;
  rep_range_max: number;
  previous_sets: PreviousSetInput[];
  recent_readiness_score?: number; // 0-100
  recent_fatigue?: number; // 1-10 (higher = more fatigued)
  equipment?: string;
}

/**
 * Epley 1RM estimation formula for strength progression tracking.
 */
export function calculateEstimated1RM(weightKg: number, reps: number): number {
  if (weightKg <= 0 || reps <= 0) return 0;
  if (reps === 1) return Math.round(weightKg * 10) / 10;
  return Math.round(weightKg * (1 + reps / 30) * 10) / 10;
}

/**
 * Science-based Double Progression Engine.
 * Accounts for previous working sets, RIR, technique headroom, and recovery readiness.
 * Never increases weight when recovery is poor (readiness < 55 or fatigue >= 8) or RIR < 1.
 */
export function calculateProgressiveOverload(input: OverloadInput): OverloadRecommendation {
  const {
    exercise_id,
    exercise_name,
    target_sets,
    rep_range_min,
    rep_range_max,
    previous_sets,
    recent_readiness_score = 75,
    recent_fatigue = 4,
    equipment = 'barbell',
  } = input;

  if (previous_sets.length === 0) {
    const defaultReps = Array.from({ length: target_sets }, () => rep_range_min + 2);
    return {
      exercise_id,
      exercise_name,
      previous_sets: [],
      recommended_weight_kg: equipment === 'bodyweight' ? 0 : 20,
      recommended_reps_plan: defaultReps,
      action: 'hold_consolidate',
      reason:
        'First recorded session for this lift. Start with a conservative load at 2–3 RIR to establish baseline technique.',
      confidence: 'medium',
    };
  }

  const ordered = [...previous_sets].sort((a, b) => a.set_number - b.set_number);
  const workingWeight = ordered[0].weight_kg;
  const rirValues = ordered.map((s) => s.rir).filter((r): r is number => r !== null);
  const avgRir =
    rirValues.length > 0 ? rirValues.reduce((sum, v) => sum + v, 0) / rirValues.length : 2;
  const minRir = rirValues.length > 0 ? Math.min(...rirValues) : 2;
  const allSetsHitTopRep =
    ordered.length >= target_sets && ordered.every((s) => s.reps >= rep_range_max);
  const poorRecovery = recent_readiness_score < 55 || recent_fatigue >= 8;

  const weightIncrement =
    /dumbbell|cable|machine/i.test(equipment) ? 2 : workingWeight >= 60 ? 2.5 : 2.5;

  // Guardrail: never push load up when recovery is compromised
  if (poorRecovery) {
    return {
      exercise_id,
      exercise_name,
      previous_sets: ordered,
      recommended_weight_kg: workingWeight,
      recommended_reps_plan: ordered.map((s) => Math.max(rep_range_min, s.reps)),
      action: 'deload_caution',
      reason: `Recovery check-in shows elevated fatigue (${recent_fatigue}/10) or lower readiness (${recent_readiness_score}/100). Hold ${workingWeight} kg and keep 2–3 RIR rather than forcing a weight jump today.`,
      confidence: 'high',
    };
  }

  // Case 1: All working sets hit the top of the rep range with clean RIR >= 1.5
  if (allSetsHitTopRep && minRir >= 1 && avgRir >= 1.5) {
    const nextWeight = Math.round((workingWeight + weightIncrement) * 2) / 2;
    const resetReps = Array.from({ length: target_sets }, () => rep_range_min);
    return {
      exercise_id,
      exercise_name,
      previous_sets: ordered,
      recommended_weight_kg: nextWeight,
      recommended_reps_plan: resetReps,
      action: 'increase_weight',
      reason: `All ${target_sets} sets reached ${rep_range_max} reps at ${workingWeight} kg with solid technique reserve (avg ${avgRir.toFixed(1)} RIR). Progress to ${nextWeight} kg for ${rep_range_min}–${rep_range_max} reps.`,
      confidence: 'high',
    };
  }

  // Case 2: Near failure (RIR 0) -> consolidate current load before adding reps or weight
  if (minRir === 0 && avgRir < 1) {
    return {
      exercise_id,
      exercise_name,
      previous_sets: ordered,
      recommended_weight_kg: workingWeight,
      recommended_reps_plan: ordered.map((s) => s.reps),
      action: 'hold_consolidate',
      reason: `Last session hit 0 RIR at ${workingWeight} kg. Repeat ${workingWeight} kg and aim for cleaner bar speed with 1–2 RIR before progressing.`,
      confidence: 'high',
    };
  }

  // Case 3: Double progression — hold weight and add +1 rep to sets still below rep_range_max
  const nextRepsPlan = Array.from({ length: target_sets }, (_, idx) => {
    const prev = ordered[idx]?.reps ?? rep_range_min;
    return prev < rep_range_max ? Math.min(rep_range_max, prev + 1) : prev;
  });

  const planStr = nextRepsPlan.join(', ');
  return {
    exercise_id,
    exercise_name,
    previous_sets: ordered,
    recommended_weight_kg: workingWeight,
    recommended_reps_plan: nextRepsPlan,
    action: 'increase_reps',
    reason: `Keep ${workingWeight} kg and target ${planStr} reps. Once all ${target_sets} sets hit ${rep_range_max} reps with clean technique, increase weight by +${weightIncrement} kg next session.`,
    confidence: 'high',
  };
}

export interface ParsedVoiceCommand {
  intent:
    | 'log_set'
    | 'start_rest_timer'
    | 'query_previous_weight'
    | 'replace_exercise'
    | 'sets_remaining'
    | 'unknown';
  reps?: number;
  weight_kg?: number;
  rir?: number;
  rest_seconds?: number;
  exercise_query?: string;
  raw_transcript: string;
}

/**
 * Natural-language voice command parser for hands-free gym workouts (English + Persian).
 */
export function parseVoiceWorkoutCommand(transcript: string): ParsedVoiceCommand {
  const clean = transcript.trim();
  const lower = clean.toLowerCase();

  // Convert Persian/Arabic numerals to ASCII digits
  const normalized = lower
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632));

  // 1. Start rest timer
  if (
    /rest\s*timer|start\s*(my\s*)?timer|start\s*rest|تایمر|استراحت/.test(normalized)
  ) {
    const secMatch = normalized.match(/(\d+)\s*(?:sec|seconds|s|ثانیه)/);
    const minMatch = normalized.match(/(\d+)\s*(?:min|minutes|m|دقیقه)/);
    let rest_seconds: number | undefined;
    if (secMatch) rest_seconds = Number(secMatch[1]);
    else if (minMatch) rest_seconds = Number(minMatch[1]) * 60;
    return { intent: 'start_rest_timer', rest_seconds, raw_transcript: clean };
  }

  // 2. Replace exercise
  if (
    /replace|substitute|swap|alternative|جایگزین|عوض/.test(normalized)
  ) {
    return { intent: 'replace_exercise', raw_transcript: clean };
  }

  // 3. Remaining sets
  if (
    /how many sets|sets.*left|remaining sets|چند ست|ست باقی/.test(normalized)
  ) {
    return { intent: 'sets_remaining', raw_transcript: clean };
  }

  // 4. Query previous performance
  if (
    /previous|last\s*(session|time|weight)|وزن قبلی|جلسه قبل/.test(normalized)
  ) {
    const exMatch = normalized.match(
      /(?:previous|last)\s+(?:session\s+)?([a-z\s]+?)\s*(?:weight|reps|\?|$)/
    );
    return {
      intent: 'query_previous_weight',
      exercise_query: exMatch?.[1]?.trim() || undefined,
      raw_transcript: clean,
    };
  }

  // 5. Log set: e.g. "I completed 10 reps with 40 kilograms", "40kg for 10 reps RIR 2", "۱۰ تکرار با ۴۰ کیلو"
  const repsMatch = normalized.match(/(\d+)\s*(?:reps?|repetitions?|تکرار)/);
  const weightMatch = normalized.match(/(\d+(?:\.\d+)?)\s*(?:kg|kilos?|kilograms?|کیلو|کیلوگرم)/);
  const rirMatch = normalized.match(/(?:rir\s*(\d)|(\d)\s*rir)/);

  // Also support shorthand "40 by 10" or "40 x 10"
  const shorthandMatch = normalized.match(/(\d+(?:\.\d+)?)\s*(?:x|by|×)\s*(\d+)/);

  if (repsMatch && weightMatch) {
    return {
      intent: 'log_set',
      reps: Number(repsMatch[1]),
      weight_kg: Number(weightMatch[1]),
      rir: rirMatch ? Number(rirMatch[1] ?? rirMatch[2]) : 2,
      raw_transcript: clean,
    };
  }

  if (shorthandMatch) {
    return {
      intent: 'log_set',
      weight_kg: Number(shorthandMatch[1]),
      reps: Number(shorthandMatch[2]),
      rir: rirMatch ? Number(rirMatch[1] ?? rirMatch[2]) : 2,
      raw_transcript: clean,
    };
  }

  return { intent: 'unknown', raw_transcript: clean };
}

export function calculateWeeklyMuscleVolume(
  sets: { primary_muscle: string; secondary_muscles?: string[] }[]
): Record<string, number> {
  const volume: Record<string, number> = {};
  for (const s of sets) {
    volume[s.primary_muscle] = (volume[s.primary_muscle] ?? 0) + 1;
    for (const sec of s.secondary_muscles ?? []) {
      volume[sec] = Math.round(((volume[sec] ?? 0) + 0.5) * 10) / 10;
    }
  }
  return volume;
}
