import { Type } from '@google/genai';
import crypto from 'crypto';
import { db } from '../db/database';
import { getAIProvider } from './aiProvider';
import { calculateIngredientMacros } from './nutritionMath';
import type { FoodItem, RecognizedFoodDraft } from '../../src/types/fitness';

interface AIRecognizedRawResponse {
  meal_summary: string;
  overall_confidence: number;
  items: {
    detected_name: string;
    detected_name_fa: string;
    cooking_method: string;
    state: 'raw' | 'cooked' | 'prepared';
    estimated_grams: number;
    household_label: string;
    estimated_calories: number;
    estimated_protein_g: number;
    estimated_carbs_g: number;
    estimated_fat_g: number;
    estimated_fiber_g: number;
    confidence: number;
    uncertainty_note: string;
  }[];
}

function getAllDatabaseFoods(): FoodItem[] {
  const rows = db
    .prepare(`
      SELECT f.*, p.price_per_kg, p.currency as price_currency, p.supplier_name, p.is_estimate as price_is_estimate
      FROM food_items f
      LEFT JOIN food_prices p ON p.food_item_id = f.id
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

function findBestFoodMatch(detectedName: string, state: string, dbFoods: FoodItem[]): FoodItem | null {
  const q = detectedName.toLowerCase();
  const tokens = q.split(/[^a-z0-9\u0600-\u06FF]+/).filter((t) => t.length >= 3);

  let best: FoodItem | null = null;
  let bestScore = 0;

  for (const f of dbFoods) {
    const target = `${f.name} ${f.name_fa}`.toLowerCase();
    let score = 0;
    for (const tok of tokens) {
      if (target.includes(tok)) score += 2;
    }
    if (f.state === state) score += 1;
    // Specific Persian & staple boosts
    if (/joojeh|saffron chicken|chicken kebab|جوجه/i.test(q) && /joojeh/i.test(f.name)) score += 6;
    if (/chicken/i.test(q) && /chicken breast/i.test(f.name) && f.state === state) score += 4;
    if (/zereshk|barberry/i.test(q) && /zereshk/i.test(f.name)) score += 6;
    if (/rice|polo|kateh|برنج/i.test(q) && /rice/i.test(f.name) && f.state === 'cooked') score += 4;
    if (/sangak|سنگک/i.test(q) && /sangak/i.test(f.name)) score += 6;
    if (/barbari|بربری/i.test(q) && /barbari/i.test(f.name)) score += 6;
    if (/yogurt|mast|ماست/i.test(q) && /yogurt/i.test(f.name)) score += 4;
    if (/ghormeh|قورمه/i.test(q) && /ghormeh/i.test(f.name)) score += 6;
    if (/gheymeh|قیمه/i.test(q) && /gheymeh/i.test(f.name)) score += 6;
    if (/koobideh|کوبیده/i.test(q) && /koobideh/i.test(f.name)) score += 6;
    if (/egg|تخم/i.test(q) && /whole eggs/i.test(f.name)) score += 4;
    if (/salad|herb|shirazi|سبزی|سالاد/i.test(q) && /shirazi/i.test(f.name)) score += 5;

    if (score > bestScore && score >= 4) {
      bestScore = score;
      best = f;
    }
  }

  return best;
}

/**
 * MODULE 1: FoodRecognitionService & NutritionEstimationService
 * Uses multimodal AI to identify multiple dishes (including Iranian meals),
 * then grounds nutritional calculations in verified database records wherever matched.
 * Returns editable drafts with confidence & uncertainty — NEVER silently logs!
 */
export async function analyzeFoodPhoto(params: {
  base64Data: string;
  mimeType: string;
  userHint?: string;
}): Promise<{
  meal_summary: string;
  overall_confidence: number;
  disclaimer: string;
  items: RecognizedFoodDraft[];
}> {
  const provider = getAIProvider();
  const dbFoods = getAllDatabaseFoods();

  const prompt = [
    'Analyze this meal photograph for a bodybuilding and sports nutrition tracker.',
    'Identify every distinct food item visible on the plate/table (including Persian/Iranian dishes such as Ghormeh Sabzi, Gheymeh, Zereshk Polo, Joojeh Kabab, Koobideh, Sangak, Barbari, Mast-o-Khiar, Shirazi Salad, Kateh rice, grilled chicken, eggs, lentils, etc.).',
    'For each item: estimate cooked/prepared gram weight conservatively, specify cooking method, household serving label (e.g. "1 medium plate", "1 skewer", "2 palms"), confidence from 0.0 to 1.0, and an honest uncertainty note (e.g. hidden cooking oil or exact thickness cannot be verified visually).',
    params.userHint ? `Additional user note about this meal: ${params.userHint}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const responseSchema = {
    type: Type.OBJECT,
    properties: {
      meal_summary: { type: Type.STRING },
      overall_confidence: { type: Type.NUMBER },
      items: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            detected_name: { type: Type.STRING },
            detected_name_fa: { type: Type.STRING },
            cooking_method: { type: Type.STRING },
            state: { type: Type.STRING, enum: ['raw', 'cooked', 'prepared'] },
            estimated_grams: { type: Type.NUMBER },
            household_label: { type: Type.STRING },
            estimated_calories: { type: Type.NUMBER },
            estimated_protein_g: { type: Type.NUMBER },
            estimated_carbs_g: { type: Type.NUMBER },
            estimated_fat_g: { type: Type.NUMBER },
            estimated_fiber_g: { type: Type.NUMBER },
            confidence: { type: Type.NUMBER },
            uncertainty_note: { type: Type.STRING },
          },
          required: [
            'detected_name',
            'detected_name_fa',
            'cooking_method',
            'state',
            'estimated_grams',
            'household_label',
            'estimated_calories',
            'estimated_protein_g',
            'estimated_carbs_g',
            'estimated_fat_g',
            'estimated_fiber_g',
            'confidence',
            'uncertainty_note',
          ],
        },
      },
    },
    required: ['meal_summary', 'overall_confidence', 'items'],
  };

  const { data } = await provider.generateJson<AIRecognizedRawResponse>({
    prompt,
    systemInstruction:
      'You are a sports nutrition vision analyst. Be realistic with gram weights and oil estimates. Never claim 100% precision from photos.',
    responseSchema,
    taskType: 'food_photo_recognition',
    images: [{ mimeType: params.mimeType, base64Data: params.base64Data }],
  });

  const drafts: RecognizedFoodDraft[] = (data.items ?? []).map((item) => {
    const grams = Math.max(5, Math.round(item.estimated_grams));
    const matched = findBestFoodMatch(item.detected_name, item.state, dbFoods);

    if (matched) {
      const dbMacros = calculateIngredientMacros(matched, grams);
      return {
        temp_id: crypto.randomUUID(),
        detected_name: item.detected_name,
        detected_name_fa: item.detected_name_fa || matched.name_fa,
        matched_food_id: matched.id,
        matched_food_name: matched.name,
        state: matched.state,
        cooking_method: item.cooking_method,
        estimated_grams: grams,
        household_label: item.household_label,
        calories: dbMacros.calories,
        protein_g: dbMacros.protein_g,
        carbs_g: dbMacros.carbs_g,
        fat_g: dbMacros.fat_g,
        fiber_g: dbMacros.fiber_g,
        confidence: Math.min(0.95, Math.max(0.2, Number(item.confidence) || 0.7)),
        uncertainty_note:
          item.uncertainty_note ||
          'Macros calculated from verified food database using visually estimated portion weight.',
        uses_verified_db: true,
      };
    }

    return {
      temp_id: crypto.randomUUID(),
      detected_name: item.detected_name,
      detected_name_fa: item.detected_name_fa || item.detected_name,
      matched_food_id: null,
      matched_food_name: null,
      state: item.state || 'cooked',
      cooking_method: item.cooking_method,
      estimated_grams: grams,
      household_label: item.household_label,
      calories: Math.max(0, Math.round(item.estimated_calories)),
      protein_g: Math.max(0, Math.round(item.estimated_protein_g * 10) / 10),
      carbs_g: Math.max(0, Math.round(item.estimated_carbs_g * 10) / 10),
      fat_g: Math.max(0, Math.round(item.estimated_fat_g * 10) / 10),
      fiber_g: Math.max(0, Math.round(item.estimated_fiber_g * 10) / 10),
      confidence: Math.min(0.85, Math.max(0.2, Number(item.confidence) || 0.6)),
      uncertainty_note:
        item.uncertainty_note ||
        'Visual estimate only — adjust gram weights or swap for a verified database entry before saving.',
      uses_verified_db: false,
    };
  });

  return {
    meal_summary: data.meal_summary || 'Detected meal items ready for confirmation',
    overall_confidence: Math.min(0.92, Math.max(0.25, Number(data.overall_confidence) || 0.72)),
    disclaimer:
      'Visual estimates are approximate (±15–25% variance, especially for cooking oils and dense sauces). Review and confirm portions before saving to your nutrition log.',
    items: drafts,
  };
}
