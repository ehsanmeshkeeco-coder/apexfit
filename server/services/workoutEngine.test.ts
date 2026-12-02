import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateEstimated1RM,
  calculateProgressiveOverload,
  calculateWeeklyMuscleVolume,
  parseVoiceWorkoutCommand,
} from './workoutEngine';

test('recommends rep progression matching bench press example (12, 11, 10 -> 12, 12, 11)', () => {
  const rec = calculateProgressiveOverload({
    exercise_id: 1,
    exercise_name: 'Barbell Bench Press',
    target_sets: 3,
    rep_range_min: 8,
    rep_range_max: 12,
    previous_sets: [
      { set_number: 1, weight_kg: 40, reps: 12, rir: 2 },
      { set_number: 2, weight_kg: 40, reps: 11, rir: 2 },
      { set_number: 3, weight_kg: 40, reps: 10, rir: 1 },
    ],
    recent_readiness_score: 80,
    recent_fatigue: 4,
  });

  assert.equal(rec.recommended_weight_kg, 40);
  assert.deepEqual(rec.recommended_reps_plan, [12, 12, 11]);
  assert.equal(rec.action, 'increase_reps');
});

test('recommends weight increase only when all sets hit top rep range with clean RIR & good recovery', () => {
  const rec = calculateProgressiveOverload({
    exercise_id: 1,
    exercise_name: 'Barbell Bench Press',
    target_sets: 3,
    rep_range_min: 8,
    rep_range_max: 12,
    previous_sets: [
      { set_number: 1, weight_kg: 40, reps: 12, rir: 2 },
      { set_number: 2, weight_kg: 40, reps: 12, rir: 2 },
      { set_number: 3, weight_kg: 40, reps: 12, rir: 1 },
    ],
    recent_readiness_score: 82,
    recent_fatigue: 3,
  });

  assert.equal(rec.recommended_weight_kg, 42.5);
  assert.deepEqual(rec.recommended_reps_plan, [8, 8, 8]);
  assert.equal(rec.action, 'increase_weight');
});

test('refuses to increase weight when recovery is poor or fatigue is high', () => {
  const rec = calculateProgressiveOverload({
    exercise_id: 1,
    exercise_name: 'Barbell Bench Press',
    target_sets: 3,
    rep_range_min: 8,
    rep_range_max: 12,
    previous_sets: [
      { set_number: 1, weight_kg: 40, reps: 12, rir: 2 },
      { set_number: 2, weight_kg: 40, reps: 12, rir: 2 },
      { set_number: 3, weight_kg: 40, reps: 12, rir: 2 },
    ],
    recent_readiness_score: 45,
    recent_fatigue: 8,
  });

  assert.equal(rec.recommended_weight_kg, 40);
  assert.equal(rec.action, 'deload_caution');
});

test('parses natural language English and Persian voice workout commands', () => {
  const logEn = parseVoiceWorkoutCommand('I completed 10 reps with 40 kilograms');
  assert.equal(logEn.intent, 'log_set');
  assert.equal(logEn.reps, 10);
  assert.equal(logEn.weight_kg, 40);

  const logFa = parseVoiceWorkoutCommand('۱۰ تکرار با ۴۵ کیلو زدم');
  assert.equal(logFa.intent, 'log_set');
  assert.equal(logFa.reps, 10);
  assert.equal(logFa.weight_kg, 45);

  const timer = parseVoiceWorkoutCommand('Start my rest timer for 90 seconds');
  assert.equal(timer.intent, 'start_rest_timer');
  assert.equal(timer.rest_seconds, 90);

  const prev = parseVoiceWorkoutCommand("What's my previous bench press weight?");
  assert.equal(prev.intent, 'query_previous_weight');

  const swap = parseVoiceWorkoutCommand('Replace this exercise');
  assert.equal(swap.intent, 'replace_exercise');

  const rem = parseVoiceWorkoutCommand('How many sets do I have left?');
  assert.equal(rem.intent, 'sets_remaining');
});

test('computes Epley 1RM and weekly muscle volume accurately', () => {
  assert.equal(calculateEstimated1RM(60, 10), 80);
  const vol = calculateWeeklyMuscleVolume([
    { primary_muscle: 'Chest', secondary_muscles: ['Triceps', 'Shoulders'] },
    { primary_muscle: 'Chest', secondary_muscles: ['Triceps'] },
  ]);
  assert.equal(vol.Chest, 2);
  assert.equal(vol.Triceps, 1);
  assert.equal(vol.Shoulders, 0.5);
});
