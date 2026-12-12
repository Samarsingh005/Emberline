import { describe, it, expect } from 'vitest';
import {
  scaleNutrients, sumNutrients, recipeNutrition, UnitMismatchError,
  setVolume, exerciseVolume, summarisePerformance, compareProgress, isWeightPR,
  estimateCalories, stepsToKm,
  evaluateDay, configForDate, computeStreak, classifyDay, MILESTONES,
} from './index';
import type { FoodItem, GoalConfiguration, WorkoutSet } from '../types';
import { emptyTotals } from './nutrition';
import { logicalToday } from '../utils/date';

const food = (o: Partial<FoodItem> = {}): FoodItem => ({
  id: 'f', createdAt: '', updatedAt: '', name: 'x', category: 'c', prep: 'raw', refQuantity: 100, refUnit: 'g',
  calories: 100, protein: 10, carbs: 20, fat: 2, source: 'custom', reliability: 'user', ...o,
});

describe('nutrition', () => {
  it('scales per-100g values (10g protein/100g x 150g = 15g)', () => {
    const r = scaleNutrients(food({ protein: 10 }), 150, 'g');
    expect(r.protein).toBeCloseTo(15);
    expect(r.calories).toBeCloseTo(150);
  });
  it('supports other reference sizes', () => {
    const r = scaleNutrients(food({ refQuantity: 1, refUnit: 'piece', calories: 80 }), 3, 'piece');
    expect(r.calories).toBe(240);
  });
  it('refuses incompatible units', () => {
    expect(() => scaleNutrients(food(), 100, 'ml')).toThrow(UnitMismatchError);
  });
  it('keeps unknown values unknown, not zero', () => {
    const r = scaleNutrients(food({ fibre: null }), 100, 'g');
    expect(r.fibre).toBeNull();
    const t = sumNutrients([r, scaleNutrients(food({ fibre: 2 }), 100, 'g')]);
    expect(t.fibre).toBe(2);
    expect(t.unknown.fibre).toBe(1);
  });
  it('rejects negative quantity', () => {
    expect(() => scaleNutrients(food(), -5, 'g')).toThrow();
  });
  it('computes recipe totals and per portion', () => {
    const foods = new Map([['a', food({ id: 'a', calories: 200 })], ['b', food({ id: 'b', calories: 100 })]]);
    const r = recipeNutrition({ servings: 2, ingredients: [
      { foodItemId: 'a', quantity: 100, unit: 'g' }, { foodItemId: 'b', quantity: 200, unit: 'g' }] }, foods);
    expect(r.total.calories).toBe(400);
    expect(r.perPortion.calories).toBe(200);
  });
  it('recipe nutrient unknown if any ingredient lacks it', () => {
    const foods = new Map([['a', food({ id: 'a', fibre: null })]]);
    const r = recipeNutrition({ servings: 1, ingredients: [{ foodItemId: 'a', quantity: 100, unit: 'g' }] }, foods);
    expect(r.perPortion.fibre).toBeNull();
  });
});

const set = (o: Partial<WorkoutSet>): WorkoutSet => ({
  id: 's', createdAt: '', updatedAt: '', workoutExerciseId: 'we', sessionId: 'ss', setNumber: 1,
  reps: 10, weightKg: 40, status: 'done', ...o,
});

describe('gym', () => {
  it('volume = sets x reps x weight', () => {
    const sets = [set({}), set({}), set({})];
    expect(exerciseVolume({ trackingMethod: 'weighted' }, sets)).toBe(1200);
  });
  it('no tonnage for bodyweight or when inputs missing', () => {
    expect(exerciseVolume({ trackingMethod: 'bodyweight' }, [set({})])).toBeNull();
    expect(setVolume(set({ weightKg: null }))).toBeNull();
    expect(setVolume(set({ status: 'skipped' }))).toBeNull();
  });
  it('compares progression 40kg -> 45kg', () => {
    const ex = { trackingMethod: 'weighted' as const };
    const prev = summarisePerformance(ex, '2026-01-01', 'a', [set({}), set({}), set({})]);
    const cur = summarisePerformance(ex, '2026-01-08', 'b', [set({ weightKg: 45 }), set({ weightKg: 45 }), set({ weightKg: 45 })]);
    const p = compareProgress(cur, prev);
    expect(p.weightDeltaKg).toBe(5);
    expect(p.trend).toBe('up');
    expect(compareProgress(cur, undefined).trend).toBe('new');
  });
  it('PR only against earlier history', () => {
    expect(isWeightPR(set({ weightKg: 50 }), [])).toBe(false);
    expect(isWeightPR(set({ weightKg: 50 }), [set({ weightKg: 45 })])).toBe(true);
    expect(isWeightPR(set({ weightKg: 45 }), [set({ weightKg: 45 })])).toBe(false);
  });
});

describe('activity', () => {
  it('MET calories', () => {
    // 5.5 MET, 70kg, 60min => 5.5*3.5*70/200*60 = 404.25
    expect(estimateCalories(5.5, 70, 60)).toBeCloseTo(404.25);
  });
  it('null without weight', () => {
    expect(estimateCalories(5.5, null, 60)).toBeNull();
  });
  it('steps to km needs height', () => {
    expect(stepsToKm(10000, null)).toBeNull();
    expect(stepsToKm(10000, 170)).toBeCloseTo(7.055, 2);
  });
});

const cfg = (o: Partial<GoalConfiguration> = {}): GoalConfiguration => ({
  id: 'g', createdAt: '', updatedAt: '', effectiveFrom: '2026-01-01',
  calorieMax: 2000, proteinMin: 100, stepsTarget: 8000, scheduledWorkoutDays: [1, 2, 3, 4, 5, 6], priorityGoals: ['calories', 'protein', 'steps', 'gym'], ...o,
});
const tot = (o: Partial<ReturnType<typeof emptyTotals>> = {}) => ({ ...emptyTotals(), ...o });
const base = (o: object) => ({
  date: '2026-03-02', today: '2026-03-10', config: cfg(), foodEntryCount: 3, nutrition: tot({ calories: 1800, protein: 110 }),
  foodComplete: false, steps: 9000, hydrationMl: null, workoutsCompleted: 1, activityMinutes: 0, activityCount: 0,
  habits: { total: 0, done: 0, notDone: 0 }, ...o,
}) as Parameters<typeof evaluateDay>[0];

describe('goal evaluation', () => {
  it('excellent when all priority goals achieved', () => {
    expect(evaluateDay(base({})).status).toBe('excellent');
  });
  it('empty food log is not recorded, not failure', () => {
    const ev = evaluateDay(base({ foodEntryCount: 0, nutrition: tot() }));
    expect(ev.goals.find((g) => g.type === 'calories')!.status).toBe('not_recorded');
    expect(ev.status).toBe('not_evaluated');
  });
  it('calorie overage is missed -> needs attention', () => {
    const ev = evaluateDay(base({ nutrition: tot({ calories: 2300, protein: 110 }) }));
    expect(ev.status).toBe('needs_attention');
  });
  it('protein below minimum on past day is missed', () => {
    expect(evaluateDay(base({ nutrition: tot({ calories: 1800, protein: 60 }) })).status).toBe('needs_attention');
  });
  it('unknown nutrient values prevent a false verdict', () => {
    const n = tot({ calories: 1800, protein: 60 });
    n.unknown.protein = 1;
    const g = evaluateDay(base({ nutrition: n })).goals.find((x) => x.type === 'protein')!;
    expect(g.status).toBe('not_recorded');
  });
  it('today stays in progress until certain', () => {
    const today = base({ date: '2026-03-10', nutrition: tot({ calories: 900, protein: 40 }), steps: 3000, workoutsCompleted: 0 });
    expect(evaluateDay(today).status).toBe('in_progress');
    const over = base({ date: '2026-03-10', nutrition: tot({ calories: 2100, protein: 40 }) });
    expect(evaluateDay(over).status).toBe('needs_attention');
  });
  it('Sunday gym is not applicable', () => {
    const sunday = base({ date: '2026-03-08', workoutsCompleted: 0 });
    expect(evaluateDay(sunday).goals.find((g) => g.type === 'gym')!.status).toBe('not_applicable');
    expect(evaluateDay(sunday).status).toBe('excellent');
  });
  it('missed scheduled gym on past day', () => {
    expect(evaluateDay(base({ workoutsCompleted: 0 })).status).toBe('needs_attention');
  });
  it('mixed when only non-priority goal missed', () => {
    const c = cfg({ priorityGoals: ['calories'], hydrationTargetMl: 3000 });
    const ev = evaluateDay(base({ config: c, hydrationMl: 1000 }));
    expect(ev.status).toBe('mixed');
  });
  it('manual override changes goal status', () => {
    const ov = [{ id: 'o', createdAt: '', updatedAt: '2026', date: '2026-03-02', goalType: 'protein' as const, status: 'achieved' as const }];
    const ev = evaluateDay(base({ nutrition: tot({ calories: 1800, protein: 60 }), overrides: ov }));
    expect(ev.status).toBe('excellent');
    expect(ev.goals.find((g) => g.type === 'protein')!.overridden).toBe(true);
  });
  it('goal changes do not rewrite history', () => {
    const old = cfg({ id: 'old', effectiveFrom: '2026-01-01', calorieMax: 2000 });
    const next = cfg({ id: 'new', effectiveFrom: '2026-03-01', calorieMax: 1500 });
    expect(configForDate([old, next], '2026-02-20')!.calorieMax).toBe(2000);
    expect(configForDate([old, next], '2026-03-05')!.calorieMax).toBe(1500);
    expect(configForDate([next], '2025-12-01')).toBeUndefined();
  });
});

describe('streaks', () => {
  const d = (date: string, cls: 'qualify' | 'break' | 'neutral' | 'pending') => ({ date, cls });
  it('counts qualifying days and resets on break', () => {
    const r = computeStreak('workout', [d('1', 'qualify'), d('2', 'qualify'), d('3', 'break'), d('4', 'qualify')]);
    expect(r.current).toBe(1);
    expect(r.longest).toBe(2);
  });
  it('Sunday is a neutral bridge: Sat qualify, Sun neutral, Mon qualify => 2', () => {
    const r = computeStreak('workout', [d('sat', 'qualify'), d('sun', 'neutral'), d('mon', 'qualify')]);
    expect(r.current).toBe(2);
  });
  it('Sunday does not rescue a broken streak', () => {
    const r = computeStreak('workout', [d('fri', 'qualify'), d('sat', 'break'), d('sun', 'neutral'), d('mon', 'qualify')]);
    expect(r.current).toBe(1);
  });
  it('pending today stops without breaking', () => {
    const r = computeStreak('workout', [d('1', 'qualify'), d('2', 'qualify'), d('3', 'pending')]);
    expect(r.current).toBe(2);
  });
  it('reports milestones reached', () => {
    const days = Array.from({ length: 8 }, (_, i) => d(String(i), 'qualify'));
    expect(computeStreak('overall', days).reached).toEqual([3, 7]);
    expect(MILESTONES).toContain(60);
  });
  it('workout classification uses scheduled days only', () => {
    const ev = evaluateDay(base({ date: '2026-03-08', workoutsCompleted: 0 })); // Sunday
    expect(classifyDay('workout', ev, [1, 2, 3, 4, 5, 6])).toBe('neutral');
    const sat = evaluateDay(base({ date: '2026-03-07', workoutsCompleted: 1 }));
    expect(classifyDay('workout', sat, [1, 2, 3, 4, 5, 6])).toBe('qualify');
  });
});

describe('dates', () => {
  it('late-night belongs to previous logical day', () => {
    expect(logicalToday(new Date(2026, 2, 10, 1, 30), 4)).toBe('2026-03-09');
    expect(logicalToday(new Date(2026, 2, 10, 5, 0), 4)).toBe('2026-03-10');
  });
});
