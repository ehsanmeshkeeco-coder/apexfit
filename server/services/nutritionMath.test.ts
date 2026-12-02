import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateIngredientMacros,
  calculateTdeeAndTargets,
  convertHouseholdUnitToGrams,
  optimizeBudgetMealPlan,
  rankProteinSourcesByCost,
} from './nutritionMath';
import type { FoodItem } from '../../src/types/fitness';

const sampleFoods: FoodItem[] = [
  {
    id: 1,
    name: 'Chicken Breast (Cooked, Grilled)',
    name_fa: 'سینه مرغ پخته (گریل)',
    category: 'protein',
    origin: 'international',
    state: 'cooked',
    calories_per_100g: 165,
    protein_per_100g: 31,
    carbs_per_100g: 0,
    fat_per_100g: 3.6,
    fiber_per_100g: 0,
    default_serving_g: 150,
    household_unit: 'palm',
    household_unit_fa: 'کف دست',
    is_verified: true,
    is_custom: false,
    price_per_kg: 7.5,
    price_currency: 'USD',
    supplier_name: 'Local Market',
    price_is_estimate: false,
  },
  {
    id: 2,
    name: 'Chicken Breast (Raw)',
    name_fa: 'سینه مرغ خام',
    category: 'protein',
    origin: 'international',
    state: 'raw',
    calories_per_100g: 120,
    protein_per_100g: 22.5,
    carbs_per_100g: 0,
    fat_per_100g: 2.6,
    fiber_per_100g: 0,
    default_serving_g: 180,
    household_unit: 'serving',
    household_unit_fa: 'پرس',
    is_verified: true,
    is_custom: false,
    price_per_kg: 5.5,
    price_currency: 'USD',
    supplier_name: 'Local Market',
    price_is_estimate: false,
  },
  {
    id: 3,
    name: 'Whole Eggs (Boiled)',
    name_fa: 'تخم‌مرغ آب‌پز',
    category: 'protein',
    origin: 'international',
    state: 'cooked',
    calories_per_100g: 155,
    protein_per_100g: 12.6,
    carbs_per_100g: 1.1,
    fat_per_100g: 10.6,
    fiber_per_100g: 0,
    default_serving_g: 120,
    household_unit: 'piece',
    household_unit_fa: 'عدد',
    is_verified: true,
    is_custom: false,
    price_per_kg: 3.6,
    price_currency: 'USD',
    supplier_name: 'Local Market',
    price_is_estimate: false,
  },
  {
    id: 4,
    name: 'Sangak Bread (Whole Wheat)',
    name_fa: 'نان سنگک سبوس‌دار',
    category: 'grains',
    origin: 'persian',
    state: 'prepared',
    calories_per_100g: 258,
    protein_per_100g: 9.2,
    carbs_per_100g: 51.5,
    fat_per_100g: 1.5,
    fiber_per_100g: 5.8,
    default_serving_g: 90,
    household_unit: 'palm',
    household_unit_fa: 'کف دست',
    is_verified: true,
    is_custom: false,
    price_per_kg: 1.2,
    price_currency: 'USD',
    supplier_name: 'Bakery',
    price_is_estimate: false,
  },
  {
    id: 5,
    name: 'Iranian White Rice (Cooked, Kateh)',
    name_fa: 'برنج سفید ایرانی پخته (کته)',
    category: 'grains',
    origin: 'persian',
    state: 'cooked',
    calories_per_100g: 130,
    protein_per_100g: 2.7,
    carbs_per_100g: 28.2,
    fat_per_100g: 0.3,
    fiber_per_100g: 0.4,
    default_serving_g: 200,
    household_unit: 'plate',
    household_unit_fa: 'بشقاب',
    is_verified: true,
    is_custom: false,
    price_per_kg: 2.8,
    price_currency: 'USD',
    supplier_name: 'Local Market',
    price_is_estimate: false,
  },
  {
    id: 6,
    name: 'Strained Yogurt (Mast Chekideh, Low-Fat)',
    name_fa: 'ماست چکیده کم‌چرب',
    category: 'dairy',
    origin: 'persian',
    state: 'prepared',
    calories_per_100g: 73,
    protein_per_100g: 9.5,
    carbs_per_100g: 4.1,
    fat_per_100g: 2.0,
    fiber_per_100g: 0,
    default_serving_g: 150,
    household_unit: 'bowl',
    household_unit_fa: 'کاسه',
    is_verified: true,
    is_custom: false,
    price_per_kg: 3.0,
    price_currency: 'USD',
    supplier_name: 'Dairy Shop',
    price_is_estimate: false,
  },
  {
    id: 7,
    name: 'Lentils (Cooked, Adas)',
    name_fa: 'عدس پخته',
    category: 'legumes',
    origin: 'persian',
    state: 'cooked',
    calories_per_100g: 116,
    protein_per_100g: 9.0,
    carbs_per_100g: 20.1,
    fat_per_100g: 0.4,
    fiber_per_100g: 7.9,
    default_serving_g: 150,
    household_unit: 'bowl',
    household_unit_fa: 'کاسه',
    is_verified: true,
    is_custom: false,
    price_per_kg: 2.2,
    price_currency: 'USD',
    supplier_name: 'Local Market',
    price_is_estimate: false,
  },
  {
    id: 8,
    name: 'Canned Tuna in Water (Drained)',
    name_fa: 'تن ماهی در آب نمک (آبکش‌شده)',
    category: 'protein',
    origin: 'international',
    state: 'prepared',
    calories_per_100g: 116,
    protein_per_100g: 25.5,
    carbs_per_100g: 0,
    fat_per_100g: 0.8,
    fiber_per_100g: 0,
    default_serving_g: 130,
    household_unit: 'serving',
    household_unit_fa: 'قوطی',
    is_verified: true,
    is_custom: false,
    price_per_kg: 9.8,
    price_currency: 'USD',
    supplier_name: 'Supermarket',
    price_is_estimate: false,
  },
  {
    id: 9,
    name: 'Roasted Peanuts',
    name_fa: 'بادام‌زمینی بو داده',
    category: 'fats',
    origin: 'international',
    state: 'prepared',
    calories_per_100g: 585,
    protein_per_100g: 23.7,
    carbs_per_100g: 21.5,
    fat_per_100g: 49.7,
    fiber_per_100g: 8.0,
    default_serving_g: 30,
    household_unit: 'tablespoon',
    household_unit_fa: 'قاشق غذاخوری',
    is_verified: true,
    is_custom: false,
    price_per_kg: 5.0,
    price_currency: 'USD',
    supplier_name: 'Nut Shop',
    price_is_estimate: true,
  },
];

test('distinguishes raw vs cooked chicken breast accurately', () => {
  const cooked = calculateIngredientMacros(sampleFoods[0], 200);
  const raw = calculateIngredientMacros(sampleFoods[1], 200);
  assert.equal(cooked.calories, 330);
  assert.equal(cooked.protein_g, 62);
  assert.equal(raw.calories, 240);
  assert.equal(raw.protein_g, 45);
  assert.ok(cooked.protein_g > raw.protein_g);
});

test('calculates realistic recomposition targets for 25yo male 185cm 94kg sedentary', () => {
  const targets = calculateTdeeAndTargets({
    age: 25,
    sex: 'male',
    height_cm: 185,
    weight_kg: 94,
    activity_level: 'sedentary',
    primary_goal: 'hybrid_physique',
  });
  assert.equal(targets.bmr, 1976);
  assert.ok(targets.daily_calorie_target >= 2000 && targets.daily_calorie_target <= 2300);
  assert.ok(targets.protein_target_g >= 165 && targets.protein_target_g <= 190);
});

test('converts household measurements to grams deterministically', () => {
  assert.equal(convertHouseholdUnitToGrams('tablespoon', 2), 30);
  assert.equal(convertHouseholdUnitToGrams('glass', 1), 240);
});

test('ranks protein sources by cost per 30g protein accurately', () => {
  const ranking = rankProteinSourcesByCost(sampleFoods);
  assert.ok(ranking.length >= 5);
  for (let i = 1; i < ranking.length; i++) {
    assert.ok(ranking[i].cost_per_30g_protein >= ranking[i - 1].cost_per_30g_protein);
  }
});

test('budget meal optimizer generates balanced meals, shopping list, and estimate flags', () => {
  const plan = optimizeBudgetMealPlan(sampleFoods, {
    calorieTarget: 2250,
    proteinTargetG: 175,
    carbsTargetG: 230,
    fatTargetG: 65,
    monthlyBudget: 250,
    currency: 'USD',
    maxPrepMinutes: 30,
    mealsPerDay: 4,
  });
  assert.equal(plan.meals.length, 4);
  assert.ok(plan.total_protein_g >= 135);
  assert.ok(plan.shopping_list.length >= 5);
  assert.equal(plan.weekly_cost, Math.round(plan.daily_cost * 7 * 100) / 100);
  assert.equal(plan.has_estimated_prices, true); // peanuts marked as estimate
});
