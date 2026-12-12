import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../database/db';
import { alive } from '../database/repo';
import type { ISODate, StreakType, GoalConfiguration } from '../types';
import { loadEvaluations, loadStreaks } from '../services/daily';
import { configForDate } from '../calculations/goals';
import { useApp } from '../app/AppContext';
import { sumNutrients } from '../calculations/nutrition';
import type { StreakResult } from '../calculations/streaks';

export function useGoalsFor(date: ISODate): GoalConfiguration | undefined {
  return useLiveQuery(async () => configForDate(alive(await db.goals.toArray()), date), [date]);
}

export function useEvaluation(date: ISODate) {
  const { today } = useApp();
  return useLiveQuery(async () => (await loadEvaluations(date, date, today)).get(date), [date, today]);
}

export function useEvaluations(from: ISODate, to: ISODate) {
  const { today } = useApp();
  return useLiveQuery(() => loadEvaluations(from, to, today), [from, to, today]);
}

export function useStreaks(): Record<StreakType, StreakResult> | undefined {
  const { today } = useApp();
  return useLiveQuery(() => loadStreaks(today), [today]);
}

export function useDayRecords(date: ISODate) {
  return useLiveQuery(async () => {
    const [food, water, steps, workouts, acts, marks, body] = await Promise.all([
      db.foodEntries.where('date').equals(date).toArray(), db.hydration.where('date').equals(date).toArray(),
      db.steps.where('date').equals(date).toArray(), db.workouts.where('date').equals(date).toArray(),
      db.activities.where('date').equals(date).toArray(), db.dayMarks.where('date').equals(date).toArray(),
      db.body.where('date').equals(date).toArray(),
    ]);
    const f = alive(food);
    return {
      food: f.sort((a, b) => a.time.localeCompare(b.time)),
      totals: sumNutrients(f),
      water: alive(water).sort((a, b) => a.time.localeCompare(b.time)),
      waterMl: alive(water).reduce((s, w) => s + w.quantityMl, 0),
      steps: alive(steps)[0],
      workouts: alive(workouts),
      activities: alive(acts),
      mark: alive(marks)[0],
      body: alive(body),
    };
  }, [date]);
}

export function useLatestWeightKg(): number | undefined | null {
  return useLiveQuery(async () => {
    const rows = alive(await db.body.where('type').equals('weight').toArray()).sort((a, b) => b.date.localeCompare(a.date) || b.updatedAt.localeCompare(a.updatedAt));
    return rows[0]?.value ?? null;
  }, []);
}
