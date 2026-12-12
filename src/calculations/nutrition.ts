import type { FoodItem, FoodUnit, NutrientSet, Recipe } from '../types';

export const NUTRIENT_KEYS = ['calories', 'protein', 'carbs', 'fat', 'fibre', 'sugar'] as const;
export type NutrientKey = (typeof NUTRIENT_KEYS)[number];

export interface Totals {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fibre: number;
  sugar: number;
  /** number of entries where that nutrient is unknown (so the total is a lower bound) */
  unknown: Record<NutrientKey, number>;
}

export class UnitMismatchError extends Error {}

/** Units are only compatible when identical: g<->ml<->piece conversions are never guessed (BR-003). */
export function unitsCompatible(a: FoodUnit | string, b: FoodUnit | string): boolean {
  return a === b;
}

/**
 * nutrient consumed = reference value x consumed quantity / reference quantity.
 * Unknown (null/undefined) stays unknown; it is never treated as zero (BR-002).
 * Full precision retained; round only for display.
 */
export function scaleNutrients(
  food: Pick<FoodItem, 'refQuantity' | 'refUnit'> & NutrientSet,
  quantity: number,
  unit: FoodUnit,
): NutrientSet {
  if (!unitsCompatible(food.refUnit, unit)) {
    throw new UnitMismatchError(`Cannot convert ${unit} to ${food.refUnit}`);
  }
  if (!(food.refQuantity > 0)) throw new Error('Reference quantity must be positive');
  if (!(quantity >= 0) || !Number.isFinite(quantity)) throw new Error('Quantity must be a non-negative number');
  const f = quantity / food.refQuantity;
  const out: NutrientSet = {};
  for (const k of NUTRIENT_KEYS) {
    const v = food[k];
    out[k] = v === null || v === undefined ? null : v * f;
  }
  return out;
}

export function emptyTotals(): Totals {
  return {
    calories: 0, protein: 0, carbs: 0, fat: 0, fibre: 0, sugar: 0,
    unknown: { calories: 0, protein: 0, carbs: 0, fat: 0, fibre: 0, sugar: 0 },
  };
}

export function sumNutrients(items: NutrientSet[]): Totals {
  const t = emptyTotals();
  for (const it of items) {
    for (const k of NUTRIENT_KEYS) {
      const v = it[k];
      if (v === null || v === undefined) t.unknown[k]++;
      else t[k] += v;
    }
  }
  return t;
}

export interface RecipeNutrition {
  total: Totals;
  perPortion: NutrientSet;
}

export function recipeNutrition(
  recipe: Pick<Recipe, 'ingredients' | 'servings'>,
  foodsById: Map<string, FoodItem>,
): RecipeNutrition {
  const parts: NutrientSet[] = [];
  for (const ing of recipe.ingredients) {
    const food = foodsById.get(ing.foodItemId);
    if (!food) {
      parts.push({ calories: null, protein: null, carbs: null, fat: null, fibre: null, sugar: null });
      continue;
    }
    parts.push(scaleNutrients(food, ing.quantity, ing.unit));
  }
  const total = sumNutrients(parts);
  const servings = recipe.servings > 0 ? recipe.servings : 1;
  const per: NutrientSet = {};
  for (const k of NUTRIENT_KEYS) {
    // A nutrient is unknown per portion if any ingredient lacked it.
    per[k] = total.unknown[k] > 0 ? null : total[k] / servings;
  }
  return { total, perPortion: per };
}

export function validateQuantity(q: number | null | undefined): string | null {
  if (q === null || q === undefined || Number.isNaN(q)) return 'Enter a quantity';
  if (q <= 0) return 'Quantity must be greater than zero';
  if (q > 100000) return 'Quantity looks too large';
  return null;
}
