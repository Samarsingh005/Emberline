import type { FoodItem, FoodEntry, MealType } from '../../types';

export const MEALS: { v: MealType; l: string; emoji: string }[] = [
  { v: 'breakfast', l: 'Breakfast', emoji: '🌅' },
  { v: 'lunch', l: 'Lunch', emoji: '🍛' },
  { v: 'snack', l: 'Snack', emoji: '🥜' },
  { v: 'dinner', l: 'Dinner', emoji: '🌙' },
  { v: 'other', l: 'Other', emoji: '🍽️' },
];

export function mealForTime(t: string): MealType {
  const h = Number(t.slice(0, 2));
  if (h >= 4 && h < 11) return 'breakfast';
  if (h >= 11 && h < 16) return 'lunch';
  if (h >= 16 && h < 19) return 'snack';
  return 'dinner';
}

const PREP_LABEL: Record<string, string> = { raw: 'raw', cooked: 'cooked', dry: 'dry', prepared: 'prepared', packaged: 'packaged', ready: '' };

export function foodLabel(f: Pick<FoodItem, 'name' | 'variant'>): string {
  return f.variant ? `${f.name} (${f.variant})` : f.name;
}

export function prepLabel(p: string): string {
  return PREP_LABEL[p] ?? '';
}

export function unitLabel(u: string, qty = 2): string {
  if (u === 'piece') return qty === 1 ? 'piece' : 'pieces';
  if (u === 'portion') return qty === 1 ? 'portion' : 'portions';
  return u;
}

export function reliabilityText(f: Pick<FoodItem, 'reliability'>): { label: string; tone: 'warn' | 'blue' | 'ok' } {
  if (f.reliability === 'verified') return { label: 'Verified', tone: 'ok' };
  if (f.reliability === 'user') return { label: 'Your data', tone: 'blue' };
  return { label: 'Approximate', tone: 'warn' };
}

export function entryRefAmount(e: FoodEntry): string {
  return `${e.quantity} ${unitLabel(e.unit, e.quantity)}`;
}
