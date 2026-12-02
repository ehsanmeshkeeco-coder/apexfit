import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeProgressAndPlateaus } from './plateauEngine';

test('identifies positive body recomposition instead of false plateau when weight is flat but waist drops and strength rises', () => {
  const report = analyzeProgressAndPlateaus({
    measurements: [
      { date: '2026-11-01', weight_kg: 94.0, waist_cm: 98.5 },
      { date: '2026-11-08', weight_kg: 93.9, waist_cm: 97.8 },
      { date: '2026-11-15', weight_kg: 94.1, waist_cm: 97.1 },
      { date: '2026-11-22', weight_kg: 93.8, waist_cm: 96.4 },
    ],
    exerciseSessions: [
      { date: '2026-11-02', exercise_id: 1, exercise_name: 'Bench Press', best_e1rm: 52, total_volume: 1320, avg_rir: 2 },
      { date: '2026-11-12', exercise_id: 1, exercise_name: 'Bench Press', best_e1rm: 55, total_volume: 1400, avg_rir: 2 },
      { date: '2026-11-22', exercise_id: 1, exercise_name: 'Bench Press', best_e1rm: 58, total_volume: 1500, avg_rir: 2 },
    ],
    nutritionDays: [
      { date: '2026-11-15', calories: 2180, protein_g: 175 },
      { date: '2026-11-16', calories: 2210, protein_g: 178 },
      { date: '2026-11-17', calories: 2150, protein_g: 172 },
      { date: '2026-11-18', calories: 2200, protein_g: 180 },
    ],
    recoveryDays: [
      { date: '2026-11-15', sleep_hours: 7.5, fatigue: 4, readiness_score: 80, steps: 7800 },
      { date: '2026-11-16', sleep_hours: 7.8, fatigue: 3, readiness_score: 84, steps: 8200 },
      { date: '2026-11-17', sleep_hours: 7.2, fatigue: 4, readiness_score: 78, steps: 7500 },
      { date: '2026-11-18', sleep_hours: 7.6, fatigue: 3, readiness_score: 82, steps: 8100 },
    ],
    calorieTarget: 2200,
    proteinTargetG: 175,
    plannedWorkoutsPerWeek: 3,
    completedWorkoutsLast14Days: 6,
  });

  assert.equal(report.status, 'recomposition');
  assert.ok(report.insights.some((i) => i.category === 'recomposition'));
});

test('detects excessive calorie deficit when weight drops rapidly and strength declines', () => {
  const report = analyzeProgressAndPlateaus({
    measurements: [
      { date: '2026-11-01', weight_kg: 94.0, waist_cm: 98.0 },
      { date: '2026-11-05', weight_kg: 93.0, waist_cm: 97.6 },
      { date: '2026-11-09', weight_kg: 91.6, waist_cm: 97.1 },
      { date: '2026-11-14', weight_kg: 90.3, waist_cm: 96.7 },
    ],
    exerciseSessions: [
      { date: '2026-11-02', exercise_id: 1, exercise_name: 'Bench Press', best_e1rm: 60, total_volume: 1500, avg_rir: 2 },
      { date: '2026-11-13', exercise_id: 1, exercise_name: 'Bench Press', best_e1rm: 56, total_volume: 1350, avg_rir: 0 },
    ],
    nutritionDays: [
      { date: '2026-11-10', calories: 1650, protein_g: 130 },
      { date: '2026-11-11', calories: 1600, protein_g: 125 },
      { date: '2026-11-12', calories: 1700, protein_g: 135 },
      { date: '2026-11-13', calories: 1620, protein_g: 128 },
    ],
    recoveryDays: [
      { date: '2026-11-10', sleep_hours: 6.0, fatigue: 7, readiness_score: 52, steps: 9000 },
      { date: '2026-11-11', sleep_hours: 5.8, fatigue: 8, readiness_score: 48, steps: 9200 },
      { date: '2026-11-12', sleep_hours: 6.2, fatigue: 7, readiness_score: 55, steps: 8800 },
      { date: '2026-11-13', sleep_hours: 5.9, fatigue: 8, readiness_score: 50, steps: 9100 },
    ],
    calorieTarget: 2150,
    proteinTargetG: 175,
    plannedWorkoutsPerWeek: 3,
    completedWorkoutsLast14Days: 6,
  });

  assert.equal(report.status, 'recovery_limited');
  assert.ok(report.insights.some((i) => /Excessive Calorie Deficit/i.test(i.title)));
  assert.ok(report.insights.some((i) => /Protein Intake/i.test(i.title)));
  assert.ok(report.insights.some((i) => /Sleep & Fatigue/i.test(i.title)));
});

test('detects single exercise plateau across 3+ sessions with structured reasoning', () => {
  const report = analyzeProgressAndPlateaus({
    measurements: [
      { date: '2026-11-01', weight_kg: 94.0, waist_cm: 98.0 },
      { date: '2026-11-08', weight_kg: 93.6, waist_cm: 97.6 },
      { date: '2026-11-15', weight_kg: 93.2, waist_cm: 97.1 },
      { date: '2026-11-22', weight_kg: 92.8, waist_cm: 96.7 },
    ],
    exerciseSessions: [
      { date: '2026-11-02', exercise_id: 1, exercise_name: 'Barbell Bench Press', best_e1rm: 56, total_volume: 1320, avg_rir: 1 },
      { date: '2026-11-09', exercise_id: 1, exercise_name: 'Barbell Bench Press', best_e1rm: 56, total_volume: 1320, avg_rir: 1 },
      { date: '2026-11-16', exercise_id: 1, exercise_name: 'Barbell Bench Press', best_e1rm: 56, total_volume: 1320, avg_rir: 1 },
    ],
    nutritionDays: [
      { date: '2026-11-15', calories: 2200, protein_g: 176 },
      { date: '2026-11-16', calories: 2180, protein_g: 174 },
      { date: '2026-11-17', calories: 2210, protein_g: 180 },
      { date: '2026-11-18', calories: 2190, protein_g: 175 },
    ],
    recoveryDays: [
      { date: '2026-11-15', sleep_hours: 7.4, fatigue: 4, readiness_score: 78, steps: 7600 },
      { date: '2026-11-16', sleep_hours: 7.5, fatigue: 4, readiness_score: 79, steps: 7900 },
      { date: '2026-11-17', sleep_hours: 7.3, fatigue: 4, readiness_score: 77, steps: 7400 },
      { date: '2026-11-18', sleep_hours: 7.6, fatigue: 3, readiness_score: 82, steps: 8100 },
    ],
    calorieTarget: 2200,
    proteinTargetG: 175,
    plannedWorkoutsPerWeek: 3,
    completedWorkoutsLast14Days: 6,
  });

  const plateau = report.insights.find((i) => i.category === 'plateau');
  assert.ok(plateau);
  assert.ok(plateau.observed_pattern.length > 10);
  assert.ok(plateau.supporting_data.length > 10);
  assert.ok(plateau.explanation.length > 10);
  assert.ok(plateau.suggested_action.length > 10);
  assert.ok(plateau.evaluation_period.length > 2);
});
