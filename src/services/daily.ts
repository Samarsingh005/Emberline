import { db } from '../database/db';
import { alive } from '../database/repo';
import type { ISODate, StreakType } from '../types';
import { configForDate, evaluateDay, type DayData, type DayEvaluation } from '../calculations/goals';
import { sumNutrients } from '../calculations/nutrition';
import { streakFromEvaluations, type StreakResult } from '../calculations/streaks';
import { addDays, dateRange } from '../utils/date';

const group = <T extends { date: string }>(rows: T[]) => {
  const m = new Map<string, T[]>();
  for (const r of rows) (m.get(r.date) ?? m.set(r.date, []).get(r.date)!).push(r);
  return m;
};

/** Evaluate every day in [from, to] from stored records. Pure derivation; nothing is stored (BR-019). */
export async function loadEvaluations(from: ISODate, to: ISODate, today: ISODate): Promise<Map<ISODate, DayEvaluation>> {
  const range = (t: { where: (k: string) => { between: (a: string, b: string, c: boolean, d: boolean) => { toArray: () => Promise<any[]> } } }) =>
    t.where('date').between(from, to, true, true).toArray().then((r: any[]) => alive(r));
  const [food, steps, water, workouts, acts, habits, habitEntries, marks, overrides, goals] = await Promise.all([
    range(db.foodEntries as never), range(db.steps as never), range(db.hydration as never), range(db.workouts as never),
    range(db.activities as never), db.habits.toArray().then(alive), range(db.habitEntries as never), range(db.dayMarks as never),
    range(db.overrides as never), db.goals.toArray().then(alive),
  ]);
  const activeHabits = new Set(habits.filter((h) => h.active).map((h) => h.id));
  const gFood = group(food), gSteps = group(steps), gWater = group(water), gWo = group(workouts), gAct = group(acts),
    gHab = group(habitEntries), gMark = group(marks), gOv = group(overrides);

  const out = new Map<ISODate, DayEvaluation>();
  for (const date of dateRange(from, to)) {
    const f = gFood.get(date) ?? [];
    const w = gWater.get(date) ?? [];
    const a = gAct.get(date) ?? [];
    const he = (gHab.get(date) ?? []).filter((h: any) => activeHabits.has(h.habitId));
    const data: DayData = {
      date, today, config: configForDate(goals, date),
      foodEntryCount: f.length, nutrition: sumNutrients(f),
      foodComplete: !!gMark.get(date)?.[0]?.foodComplete,
      steps: gSteps.get(date)?.[0]?.stepCount ?? null,
      hydrationMl: w.length ? w.reduce((s: number, x: any) => s + x.quantityMl, 0) : null,
      workoutsCompleted: (gWo.get(date) ?? []).filter((x: any) => x.status === 'completed').length,
      activityMinutes: a.reduce((s: number, x: any) => s + x.durationMin, 0), activityCount: a.length,
      habits: { total: activeHabits.size, done: he.filter((x: any) => x.done).length, notDone: he.filter((x: any) => !x.done).length },
      overrides: gOv.get(date) ?? [],
    };
    out.set(date, evaluateDay(data));
  }
  return out;
}

export async function earliestDataDate(today: ISODate): Promise<ISODate> {
  const firsts: string[] = [];
  for (const t of [db.foodEntries, db.steps, db.hydration, db.workouts, db.activities] as const) {
    const first = await (t as any).orderBy('date').filter((r: any) => !r.deletedAt).first();
    if (first) firsts.push(first.date);
  }
  const min = firsts.sort()[0] ?? today;
  const cap = addDays(today, -730);
  return min < cap ? cap : min;
}

export async function loadStreaks(today: ISODate): Promise<Record<StreakType, StreakResult>> {
  const from = await earliestDataDate(today);
  const evals = await loadEvaluations(from, today, today);
  const list = [...evals.values()];
  const goals = (await db.goals.toArray()).filter((g) => !g.deletedAt);
  const sched = (d: ISODate) => configForDate(goals, d)?.scheduledWorkoutDays;
  const types: StreakType[] = ['overall', 'workout', 'nutrition', 'steps', 'habits'];
  return Object.fromEntries(types.map((t) => [t, streakFromEvaluations(t, list, sched)])) as Record<StreakType, StreakResult>;
}
