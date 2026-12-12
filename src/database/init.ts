import { db } from './db';
import { buildSeedFoods, SEED_VERSION } from './seedFoods';
import type { GoalConfiguration, Habit, Profile, WorkoutTemplate } from '../types';
import { nowISO } from '../utils/format';

export const PROFILE_ID = 'profile';
/** Initial goals apply to all earlier dates too, so back-dated logs are still evaluated. */
export const INITIAL_GOALS_FROM = '2000-01-01';

export const DEFAULT_PROFILE = (): Profile => {
  const now = nowISO();
  return {
    id: PROFILE_ID, createdAt: now, updatedAt: now,
    weightUnit: 'kg', distanceUnit: 'km', dayStartHour: 4, restTimerDefaultSec: 90,
    hydrationQuickAddsMl: [150, 250, 500], backupReminderDays: 7,
    insightsEnabled: true, motivationEnabled: true,
  };
};

const TEMPLATES: Omit<WorkoutTemplate, 'createdAt' | 'updatedAt'>[] = [
  { id: 'tpl-push', name: 'Push', description: 'Chest, shoulders, triceps', muscleGroups: ['chest', 'shoulders', 'triceps'], exercises: [], builtin: true },
  { id: 'tpl-pull', name: 'Pull', description: 'Back, biceps, forearms', muscleGroups: ['back', 'biceps', 'forearms'], exercises: [], builtin: true },
  { id: 'tpl-legs', name: 'Legs', description: 'Quads, hamstrings, glutes, calves', muscleGroups: ['quads', 'hamstrings', 'glutes', 'calves'], exercises: [], builtin: true },
  { id: 'tpl-upper', name: 'Upper Body', description: 'Chest, back, shoulders, arms', muscleGroups: ['chest', 'back', 'shoulders', 'biceps', 'triceps'], exercises: [], builtin: true },
  { id: 'tpl-lower', name: 'Lower Body', description: 'Legs, glutes and core', muscleGroups: ['quads', 'hamstrings', 'glutes', 'calves', 'core'], exercises: [], builtin: true },
  { id: 'tpl-full', name: 'Full Body', description: 'Whole-body session', muscleGroups: ['fullbody'], exercises: [], builtin: true },
];

/** Idempotent first-run setup. Never overwrites user edits to seeded records. */
export async function initDatabase(): Promise<void> {
  const now = nowISO();
  await db.transaction('rw', [db.profile, db.goals, db.foods, db.templates, db.habits, db.kv], async () => {
    if (!(await db.profile.get(PROFILE_ID))) await db.profile.put(DEFAULT_PROFILE());

    if ((await db.goals.count()) === 0) {
      const g: GoalConfiguration = {
        id: 'goals-default', createdAt: now, updatedAt: now, effectiveFrom: INITIAL_GOALS_FROM,
        calorieMax: 2200, proteinMin: 90, stepsTarget: 8000, hydrationTargetMl: 3000,
        scheduledWorkoutDays: [1, 2, 3, 4, 5, 6],
        priorityGoals: ['calories', 'protein', 'steps', 'gym'],
      };
      await db.goals.put(g);
    }

    const seeded = await db.kv.get('seedVersion');
    if (!seeded || (seeded.value as number) < SEED_VERSION) {
      const seeds = buildSeedFoods(now);
      const existing = new Set((await db.foods.bulkGet(seeds.map((s) => s.id))).filter(Boolean).map((f) => f!.id));
      await db.foods.bulkPut(seeds.filter((s) => !existing.has(s.id)));
      for (const t of TEMPLATES) if (!(await db.templates.get(t.id))) await db.templates.put({ ...t, createdAt: now, updatedAt: now });
      if ((await db.habits.count()) === 0) {
        const h: Habit = { id: 'habit-no-junk-food', createdAt: now, updatedAt: now, name: 'No junk food', emoji: '🥗', active: true };
        await db.habits.put(h);
      }
      await db.kv.put({ id: 'seedVersion', value: SEED_VERSION, createdAt: now, updatedAt: now });
    }
  });
}
