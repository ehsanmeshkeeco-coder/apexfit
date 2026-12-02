export type Language = 'en' | 'fa';

export type NavSection =
  | 'dashboard'
  | 'workout'
  | 'nutrition'
  | 'meal-planner'
  | 'transformation'
  | 'analytics'
  | 'coach'
  | 'profile';

export interface UserProfile {
  id: number;
  name: string;
  age: number;
  sex: 'male' | 'female';
  height_cm: number;
  current_weight_kg: number;
  target_weight_kg: number;
  target_waist_cm: number;
  experience_level: 'beginner' | 'returning_beginner' | 'intermediate' | 'advanced';
  training_location: 'full_gym' | 'home_gym' | 'bodyweight';
  training_frequency: number;
  training_preference: 'full_body' | 'upper_lower' | 'ppl' | 'custom';
  primary_goal: 'hybrid_physique' | 'fat_loss' | 'hypertrophy' | 'strength';
  muscle_preference: string;
  nutrition_budget_tier: 'low' | 'moderate' | 'flexible';
  monthly_food_budget: number;
  budget_currency: 'USD' | 'IRR_TOMAN';
  activity_level: 'sedentary' | 'lightly_active' | 'moderately_active' | 'very_active';
  transformation_phase: string;
  daily_calorie_target: number;
  protein_target_g: number;
  carbs_target_g: number;
  fat_target_g: number;
  water_target_ml: number;
  steps_target: number;
  sleep_target_hours: number;
  preferred_language: Language;
  updated_at: string;
}

export interface BodyMeasurement {
  id: number;
  recorded_date: string;
  weight_kg: number;
  waist_cm: number | null;
  chest_cm: number | null;
  arm_cm: number | null;
  thigh_cm: number | null;
  hip_cm: number | null;
  neck_cm: number | null;
  notes: string | null;
}

export interface ProgressPhoto {
  id: number;
  recorded_date: string;
  pose: 'front' | 'side' | 'back';
  lighting_note: string | null;
  weight_at_date: number | null;
  image_data_url: string;
  ai_analysis: BodyVisualAnalysis | null;
  created_at: string;
}

export interface BodyVisualAnalysis {
  summary: string;
  observations: {
    region: string;
    observation: string;
    confidence: 'low' | 'medium' | 'high';
  }[];
  proportions_and_symmetry: string;
  posture_notes: string;
  confounders_and_uncertainty: string;
  disclaimer: string;
  analyzed_at: string;
}

export interface Exercise {
  id: number;
  slug: string;
  name: string;
  name_fa: string;
  primary_muscle: string;
  secondary_muscles: string[];
  equipment: string;
  difficulty: 'beginner' | 'intermediate' | 'advanced';
  instructions: string;
  common_mistakes: string;
  substitutions: string[];
  default_rest_sec: number;
}

export interface ProgramExerciseItem {
  id: number;
  program_day_id: number;
  exercise_id: number;
  order_index: number;
  target_sets: number;
  rep_range_min: number;
  rep_range_max: number;
  target_rir: number;
  rest_sec: number;
  exercise: Exercise;
}

export interface ProgramDay {
  id: number;
  program_id: number;
  day_index: number;
  name: string;
  name_fa: string;
  focus: string;
  exercises: ProgramExerciseItem[];
}

export interface WorkoutProgram {
  id: number;
  name: string;
  name_fa: string;
  structure: 'full_body' | 'upper_lower' | 'ppl' | 'custom';
  days_per_week: number;
  level: string;
  is_active: boolean;
  notes: string;
  days: ProgramDay[];
}

export interface ExerciseSetLog {
  id: number;
  session_id: number;
  exercise_id: number;
  exercise_name?: string;
  set_number: number;
  weight_kg: number;
  reps: number;
  rir: number | null;
  rest_sec: number | null;
  completed_at: string;
}

export interface WorkoutSession {
  id: number;
  program_id: number | null;
  program_day_id: number | null;
  day_name: string;
  session_date: string;
  duration_min: number | null;
  status: 'in_progress' | 'completed';
  notes: string | null;
  sets: ExerciseSetLog[];
}

export interface OverloadRecommendation {
  exercise_id: number;
  exercise_name: string;
  previous_sets: { set_number: number; weight_kg: number; reps: number; rir: number | null }[];
  recommended_weight_kg: number;
  recommended_reps_plan: number[];
  action: 'increase_weight' | 'increase_reps' | 'hold_consolidate' | 'deload_caution';
  reason: string;
  confidence: 'high' | 'medium' | 'low';
}

export interface FoodItem {
  id: number;
  name: string;
  name_fa: string;
  category: string;
  origin: 'persian' | 'international';
  state: 'raw' | 'cooked' | 'prepared';
  calories_per_100g: number;
  protein_per_100g: number;
  carbs_per_100g: number;
  fat_per_100g: number;
  fiber_per_100g: number;
  default_serving_g: number;
  household_unit: string;
  household_unit_fa: string;
  is_verified: boolean;
  is_custom: boolean;
  price_per_kg: number | null;
  price_currency: 'USD' | 'IRR_TOMAN';
  supplier_name: string | null;
  price_is_estimate: boolean;
}

export interface MealEntry {
  id: number;
  log_date: string;
  meal_slot: 'breakfast' | 'lunch' | 'dinner' | 'snack' | 'pre_workout' | 'post_workout';
  food_item_id: number | null;
  food_name: string;
  food_state: 'raw' | 'cooked' | 'prepared';
  grams: number;
  household_qty: number | null;
  household_unit: string | null;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  fiber_g: number;
  estimated_cost: number;
  source: 'database' | 'ai_photo_confirmed' | 'custom' | 'meal_plan';
  created_at: string;
}

export interface RecognizedFoodDraft {
  temp_id: string;
  detected_name: string;
  detected_name_fa: string;
  matched_food_id: number | null;
  matched_food_name: string | null;
  state: 'raw' | 'cooked' | 'prepared';
  cooking_method: string;
  estimated_grams: number;
  household_label: string;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  fiber_g: number;
  confidence: number;
  uncertainty_note: string;
  uses_verified_db: boolean;
}

export interface RecoveryLog {
  id: number;
  log_date: string;
  sleep_hours: number;
  sleep_quality: number;
  steps: number;
  water_ml: number;
  soreness: number;
  fatigue: number;
  energy: number;
  readiness_score: number;
  is_rest_day: boolean;
  notes: string | null;
}

export interface SupplementItem {
  id: number;
  name: string;
  dosage: string;
  frequency: string;
  timing: string;
  start_date: string;
  estimated_monthly_cost: number;
  currency: 'USD' | 'IRR_TOMAN';
  is_active: boolean;
  taken_today: boolean;
  notes: string | null;
}

export interface AIRecommendation {
  id: number;
  category: 'training' | 'nutrition' | 'recovery' | 'plateau' | 'recomposition';
  severity: 'info' | 'attention' | 'action_needed';
  title: string;
  observed_pattern: string;
  supporting_data: string;
  explanation: string;
  suggested_action: string;
  evaluation_period: string;
  status: 'pending' | 'approved' | 'dismissed';
  action_payload: Record<string, unknown> | null;
  created_at: string;
}

export interface WeeklyReport {
  id: number;
  week_start: string;
  week_end: string;
  weight_trend_summary: string;
  waist_trend_summary: string;
  workout_completion_pct: number;
  workouts_completed: number;
  workouts_planned: number;
  strength_progression_summary: string;
  avg_calories: number;
  avg_protein_g: number;
  sleep_recovery_summary: string;
  biggest_improvements: string[];
  main_problems: string[];
  recommended_adjustments: string[];
  created_at: string;
}

export interface ChatMessage {
  id: number;
  role: 'user' | 'assistant';
  content: string;
  tools_used: string[];
  pending_plan_change?: {
    id: number;
    title: string;
    summary: string;
    changes: Record<string, unknown>;
    status: 'pending' | 'approved' | 'dismissed';
  } | null;
  created_at: string;
}

export interface NotificationPreference {
  key: string;
  label: string;
  label_fa: string;
  enabled: boolean;
  reminder_time: string;
  frequency: string;
}

export interface BudgetPlanResult {
  currency: 'USD' | 'IRR_TOMAN';
  daily_cost: number;
  weekly_cost: number;
  monthly_projected_cost: number;
  monthly_budget: number;
  within_budget: boolean;
  has_estimated_prices: boolean;
  total_calories: number;
  total_protein_g: number;
  total_carbs_g: number;
  total_fat_g: number;
  meals: {
    slot: 'breakfast' | 'lunch' | 'dinner' | 'snack';
    title: string;
    title_fa: string;
    prep_minutes: number;
    calories: number;
    protein_g: number;
    carbs_g: number;
    fat_g: number;
    cost: number;
    ingredients: {
      food_id: number;
      name: string;
      name_fa: string;
      state: 'raw' | 'cooked' | 'prepared';
      grams: number;
      calories: number;
      protein_g: number;
      carbs_g: number;
      fat_g: number;
      cost: number;
      price_is_estimate: boolean;
    }[];
  }[];
  shopping_list: {
    food_id: number;
    name: string;
    name_fa: string;
    weekly_grams: number;
    estimated_weekly_cost: number;
    price_is_estimate: boolean;
    supplier_name: string | null;
  }[];
  protein_value_ranking: {
    food_id: number;
    name: string;
    name_fa: string;
    protein_per_100g: number;
    price_per_kg: number;
    cost_per_30g_protein: number;
    price_is_estimate: boolean;
  }[];
}
