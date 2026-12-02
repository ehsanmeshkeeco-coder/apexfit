import type { BudgetPlanResult, FoodItem } from '../../src/types/fitness';

export interface MacroBreakdown {
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  fiber_g: number;
}

export interface TargetCalculationInput {
  age: number;
  sex: 'male' | 'female';
  height_cm: number;
  weight_kg: number;
  activity_level: 'sedentary' | 'lightly_active' | 'moderately_active' | 'very_active';
  primary_goal: 'hybrid_physique' | 'fat_loss' | 'hypertrophy' | 'strength';
}

export interface CalculatedNutritionTargets {
  bmr: number;
  tdee: number;
  daily_calorie_target: number;
  protein_target_g: number;
  carbs_target_g: number;
  fat_target_g: number;
  water_target_ml: number;
}

const ACTIVITY_MULTIPLIERS: Record<TargetCalculationInput['activity_level'], number> = {
  sedentary: 1.25,
  lightly_active: 1.375,
  moderately_active: 1.55,
  very_active: 1.725,
};

/**
 * Deterministic Mifflin-St Jeor TDEE & goal-aligned macro targets.
 * For hybrid physique / recomposition at higher bodyweight (e.g. 94kg @ 185cm),
 * sets a sustainable ~15% deficit with high protein (2.0g/kg target weight) to
 * support simultaneous muscle hypertrophy and progressive fat reduction.
 */
export function calculateTdeeAndTargets(input: TargetCalculationInput): CalculatedNutritionTargets {
  const bmrBase = 10 * input.weight_kg + 6.25 * input.height_cm - 5 * input.age;
  const bmr = Math.round(input.sex === 'male' ? bmrBase + 5 : bmrBase - 161);
  const tdee = Math.round(bmr * ACTIVITY_MULTIPLIERS[input.activity_level]);

  let calorieDelta = -350;
  if (input.primary_goal === 'fat_loss') calorieDelta = -500;
  else if (input.primary_goal === 'hypertrophy') calorieDelta = 250;
  else if (input.primary_goal === 'strength') calorieDelta = 150;
  else if (input.primary_goal === 'hybrid_physique') calorieDelta = -350;

  const daily_calorie_target = Math.max(1600, Math.round((tdee + calorieDelta) / 10) * 10);

  // Reference lean/height-adjusted mass for protein so heavier beginners don't get absurd protein goals
  const heightMeters = input.height_cm / 100;
  const referenceWeight = Math.min(input.weight_kg, Math.round(25.5 * heightMeters * heightMeters));
  const protein_target_g = Math.round(Math.max(140, referenceWeight * 2.0));
  const fat_target_g = Math.round(Math.max(55, (daily_calorie_target * 0.25) / 9));
  const remainingCals = Math.max(200, daily_calorie_target - protein_target_g * 4 - fat_target_g * 9);
  const carbs_target_g = Math.round(remainingCals / 4);
  const water_target_ml = Math.round((input.weight_kg * 35) / 50) * 50;

  return {
    bmr,
    tdee,
    daily_calorie_target,
    protein_target_g,
    carbs_target_g,
    fat_target_g,
    water_target_ml,
  };
}

export function calculateIngredientMacros(
  food: Pick<
    FoodItem,
    'calories_per_100g' | 'protein_per_100g' | 'carbs_per_100g' | 'fat_per_100g' | 'fiber_per_100g'
  >,
  grams: number
): MacroBreakdown {
  const safeGrams = Math.max(0, grams);
  const factor = safeGrams / 100;
  return {
    calories: Math.round(food.calories_per_100g * factor),
    protein_g: round1(food.protein_per_100g * factor),
    carbs_g: round1(food.carbs_per_100g * factor),
    fat_g: round1(food.fat_per_100g * factor),
    fiber_g: round1(food.fiber_per_100g * factor),
  };
}

export function sumMacros(items: MacroBreakdown[]): MacroBreakdown {
  const totals = items.reduce(
    (acc, item) => ({
      calories: acc.calories + item.calories,
      protein_g: acc.protein_g + item.protein_g,
      carbs_g: acc.carbs_g + item.carbs_g,
      fat_g: acc.fat_g + item.fat_g,
      fiber_g: acc.fiber_g + item.fiber_g,
    }),
    { calories: 0, protein_g: 0, carbs_g: 0, fat_g: 0, fiber_g: 0 }
  );

  return {
    calories: Math.round(totals.calories),
    protein_g: round1(totals.protein_g),
    carbs_g: round1(totals.carbs_g),
    fat_g: round1(totals.fat_g),
    fiber_g: round1(totals.fiber_g),
  };
}

/**
 * Household measurement conversions (tablespoon, glass, plate, palm, piece)
 */
export const HOUSEHOLD_UNIT_GRAMS: Record<string, number> = {
  tablespoon: 15,
  spoon: 15,
  teaspoon: 5,
  glass: 240,
  cup: 240,
  plate: 250,
  bowl: 220,
  slice: 45,
  palm: 85,
  piece: 60,
  serving: 150,
};

export function convertHouseholdUnitToGrams(
  unit: string,
  quantity: number,
  fallbackDefaultServingG = 100
): number {
  const normalized = unit.trim().toLowerCase();
  const unitWeight = HOUSEHOLD_UNIT_GRAMS[normalized] ?? fallbackDefaultServingG;
  return Math.max(1, Math.round(unitWeight * Math.max(0.1, quantity)));
}

export function calculateIngredientCost(pricePerKg: number | null, grams: number): number {
  if (!pricePerKg || pricePerKg <= 0 || grams <= 0) return 0;
  return round2((pricePerKg / 1000) * grams);
}

/**
 * Computes cost per 30g of protein for foods with >= 6g protein per 100g.
 * Never fabricates prices; marks items without explicit user-entered prices as estimates.
 */
export function rankProteinSourcesByCost(
  foods: FoodItem[]
): BudgetPlanResult['protein_value_ranking'] {
  return foods
    .filter((f) => f.protein_per_100g >= 6 && f.price_per_kg !== null && f.price_per_kg > 0)
    .map((f) => {
      const pricePerKg = f.price_per_kg as number;
      const gramsNeededFor30gProtein = (30 / f.protein_per_100g) * 100;
      const costPer30g = round2((gramsNeededFor30gProtein / 1000) * pricePerKg);
      return {
        food_id: f.id,
        name: f.name,
        name_fa: f.name_fa,
        protein_per_100g: f.protein_per_100g,
        price_per_kg: pricePerKg,
        cost_per_30g_protein: costPer30g,
        price_is_estimate: f.price_is_estimate,
      };
    })
    .sort((a, b) => a.cost_per_30g_protein - b.cost_per_30g_protein);
}

export interface BudgetOptimizationParams {
  calorieTarget: number;
  proteinTargetG: number;
  carbsTargetG: number;
  fatTargetG: number;
  monthlyBudget: number;
  currency: 'USD' | 'IRR_TOMAN';
  maxPrepMinutes: number;
  mealsPerDay: 3 | 4;
  excludedFoodIds?: number[];
  preferredOrigin?: 'all' | 'persian' | 'international';
}

/**
 * Deterministic Nutrition Budget Optimization Service.
 * Builds a nutritionally balanced, varied, ingredient-reusing daily meal plan strictly
 * from structured FoodItem database records, optimizing cost-per-gram-protein while
 * preserving micronutrient variety (dairy, eggs, lean poultry/fish, legumes, whole grains, produce).
 */
export function optimizeBudgetMealPlan(
  foods: FoodItem[],
  params: BudgetOptimizationParams
): BudgetPlanResult {
  const excluded = new Set(params.excludedFoodIds ?? []);
  const available = foods.filter((f) => !excluded.has(f.id));
  const proteinRanking = rankProteinSourcesByCost(available);

  const findBest = (
    predicate: (f: FoodItem) => boolean,
    fallbackPredicate?: (f: FoodItem) => boolean
  ): FoodItem | undefined => {
    const matches = available
      .filter(predicate)
      .sort((a, b) => (a.price_per_kg ?? 999999) - (b.price_per_kg ?? 999999));
    if (matches.length > 0) return matches[0];
    if (fallbackPredicate) {
      return available.find(fallbackPredicate);
    }
    return available[0];
  };

  // Select diverse, realistic ingredients that reuse staples across meals to reduce waste
  const eggs = findBest((f) => /egg/i.test(f.name) && f.state !== 'raw', (f) => /egg/i.test(f.name));
  const bread = findBest(
    (f) => /sangak|barbari|oat/i.test(f.name),
    (f) => f.category === 'grains'
  );
  const yogurt = findBest(
    (f) => /yogurt|mast/i.test(f.name),
    (f) => f.category === 'dairy'
  );
  const chickenOrLean = findBest(
    (f) => /chicken breast/i.test(f.name) && f.state === 'cooked',
    (f) => f.category === 'protein' && f.protein_per_100g >= 20
  );
  const rice = findBest(
    (f) => /rice/i.test(f.name) && f.state === 'cooked',
    (f) => f.category === 'grains'
  );
  const legumes = findBest(
    (f) => /lentil|bean|chickpea/i.test(f.name) && f.state === 'cooked',
    (f) => f.category === 'legumes'
  );
  const secondaryProtein = findBest(
    (f) =>
      f.id !== chickenOrLean?.id &&
      f.id !== eggs?.id &&
      (/tuna|beef|cottage|panir|whey/i.test(f.name) || f.protein_per_100g >= 18),
    (f) => f.category === 'protein'
  );
  const potatoOrCarb = findBest(
    (f) => /potato/i.test(f.name) && f.state === 'cooked',
    (f) => f.id === bread?.id || f.category === 'grains'
  );
  const healthyFat = findBest(
    (f) => /peanut|olive oil|almond|walnut/i.test(f.name),
    (f) => f.category === 'fats'
  );
  const fruitOrVeg = findBest(
    (f) => f.category === 'produce' || /banana|cucumber|tomato|salad/i.test(f.name),
    (f) => f.fiber_per_100g >= 2
  );

  const scaleFactor = Math.max(0.7, Math.min(1.5, params.calorieTarget / 2450));

  const buildIngredient = (food: FoodItem | undefined, baseGrams: number) => {
    if (!food) return null;
    const grams = Math.max(15, Math.round((baseGrams * scaleFactor) / 5) * 5);
    const macros = calculateIngredientMacros(food, grams);
    const cost = calculateIngredientCost(food.price_per_kg, grams);
    return {
      food_id: food.id,
      name: food.name,
      name_fa: food.name_fa,
      state: food.state,
      grams,
      calories: macros.calories,
      protein_g: macros.protein_g,
      carbs_g: macros.carbs_g,
      fat_g: macros.fat_g,
      cost,
      price_is_estimate: food.price_is_estimate || food.price_per_kg === null,
    };
  };

  type BuiltIngredient = NonNullable<ReturnType<typeof buildIngredient>>;

  const makeMeal = (
    slot: 'breakfast' | 'lunch' | 'dinner' | 'snack',
    title: string,
    title_fa: string,
    prep_minutes: number,
    rawItems: (BuiltIngredient | null)[]
  ) => {
    const ingredients = rawItems.filter((x): x is BuiltIngredient => x !== null);
    const calories = ingredients.reduce((s, i) => s + i.calories, 0);
    const protein_g = round1(ingredients.reduce((s, i) => s + i.protein_g, 0));
    const carbs_g = round1(ingredients.reduce((s, i) => s + i.carbs_g, 0));
    const fat_g = round1(ingredients.reduce((s, i) => s + i.fat_g, 0));
    const cost = round2(ingredients.reduce((s, i) => s + i.cost, 0));
    return {
      slot,
      title,
      title_fa,
      prep_minutes: Math.min(prep_minutes, params.maxPrepMinutes),
      calories,
      protein_g,
      carbs_g,
      fat_g,
      cost,
      ingredients,
    };
  };

  const meals = [
    makeMeal(
      'breakfast',
      'High-Protein Eggs & Sangak Breakfast',
      'صبحانه پُرپروتئین تخم‌مرغ و نان سنگک',
      12,
      [
        buildIngredient(eggs, 180),
        buildIngredient(bread, 90),
        buildIngredient(yogurt, 120),
      ]
    ),
    makeMeal(
      'lunch',
      'Grilled Chicken, Steamed Rice & Lentil Bowl',
      'بشقاب سینه مرغ گریل، برنج پخته و عدس',
      25,
      [
        buildIngredient(chickenOrLean, 210),
        buildIngredient(rice, 220),
        buildIngredient(legumes, 120),
        buildIngredient(fruitOrVeg, 120),
      ]
    ),
    makeMeal(
      'dinner',
      'Lean Recovery Plate & Boiled Potatoes',
      'شام ریکاوری پروتئینی با سیب‌زمینی آب‌پز',
      20,
      [
        buildIngredient(secondaryProtein ?? chickenOrLean, 175),
        buildIngredient(potatoOrCarb ?? rice, 220),
        buildIngredient(yogurt, 140),
        buildIngredient(fruitOrVeg, 100),
      ]
    ),
  ];

  if (params.mealsPerDay === 4) {
    meals.push(
      makeMeal(
        'snack',
        'Strained Yogurt, Peanuts & Banana',
        'میان‌وعده ماست چکیده، بادام‌زمینی و موز',
        5,
        [
          buildIngredient(yogurt, 180),
          buildIngredient(healthyFat, 30),
          buildIngredient(fruitOrVeg, 110),
        ]
      )
    );
  }

  // Fine-tune main protein portion if protein falls > 15g below target
  const currentProtein = meals.reduce((s, m) => s + m.protein_g, 0);
  if (currentProtein < params.proteinTargetG - 15 && chickenOrLean && meals[1]?.ingredients[0]) {
    const deficitProtein = params.proteinTargetG - currentProtein;
    const extraGrams = Math.min(
      140,
      Math.round(((deficitProtein / Math.max(10, chickenOrLean.protein_per_100g)) * 100) / 5) * 5
    );
    const updated = buildIngredient(chickenOrLean, (meals[1].ingredients[0].grams + extraGrams) / scaleFactor);
    if (updated) {
      meals[1].ingredients[0] = updated;
      meals[1].calories = meals[1].ingredients.reduce((s, i) => s + i.calories, 0);
      meals[1].protein_g = round1(meals[1].ingredients.reduce((s, i) => s + i.protein_g, 0));
      meals[1].carbs_g = round1(meals[1].ingredients.reduce((s, i) => s + i.carbs_g, 0));
      meals[1].fat_g = round1(meals[1].ingredients.reduce((s, i) => s + i.fat_g, 0));
      meals[1].cost = round2(meals[1].ingredients.reduce((s, i) => s + i.cost, 0));
    }
  }

  const daily_cost = round2(meals.reduce((s, m) => s + m.cost, 0));
  const weekly_cost = round2(daily_cost * 7);
  const monthly_projected_cost = round2(daily_cost * 30);

  // Consolidate weekly shopping list across all meals (waste-minimizing aggregation)
  const shoppingMap = new Map<
    number,
    {
      food_id: number;
      name: string;
      name_fa: string;
      weekly_grams: number;
      estimated_weekly_cost: number;
      price_is_estimate: boolean;
      supplier_name: string | null;
    }
  >();

  for (const meal of meals) {
    for (const ing of meal.ingredients) {
      const foodMeta = available.find((f) => f.id === ing.food_id);
      const existing = shoppingMap.get(ing.food_id);
      if (existing) {
        existing.weekly_grams += ing.grams * 7;
        existing.estimated_weekly_cost = round2(existing.estimated_weekly_cost + ing.cost * 7);
      } else {
        shoppingMap.set(ing.food_id, {
          food_id: ing.food_id,
          name: ing.name,
          name_fa: ing.name_fa,
          weekly_grams: ing.grams * 7,
          estimated_weekly_cost: round2(ing.cost * 7),
          price_is_estimate: ing.price_is_estimate,
          supplier_name: foodMeta?.supplier_name ?? null,
        });
      }
    }
  }

  const shopping_list = Array.from(shoppingMap.values()).sort(
    (a, b) => b.estimated_weekly_cost - a.estimated_weekly_cost
  );

  const has_estimated_prices = shopping_list.some((i) => i.price_is_estimate);

  return {
    currency: params.currency,
    daily_cost,
    weekly_cost,
    monthly_projected_cost,
    monthly_budget: params.monthlyBudget,
    within_budget: monthly_projected_cost <= params.monthlyBudget,
    has_estimated_prices,
    total_calories: Math.round(meals.reduce((s, m) => s + m.calories, 0)),
    total_protein_g: round1(meals.reduce((s, m) => s + m.protein_g, 0)),
    total_carbs_g: round1(meals.reduce((s, m) => s + m.carbs_g, 0)),
    total_fat_g: round1(meals.reduce((s, m) => s + m.fat_g, 0)),
    meals,
    shopping_list,
    protein_value_ranking: proteinRanking.slice(0, 10),
  };
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
