import Dexie, { type Table } from 'dexie';
import type {
  Profile, GoalConfiguration, FoodItem, FoodEntry, Recipe, HydrationEntry, Exercise,
  WorkoutSession, WorkoutExercise, WorkoutSet, WorkoutTemplate, CustomActivityType,
  ActivityEntry, DailySteps, BodyMeasurement, Habit, HabitEntry, DayMark, DayOverride,
  MilestoneAck, Attachment, KV,
} from '../types';

export const SCHEMA_VERSION = 1; // backup-file schema version (bumped only when stored record shapes change)

/** Local-only change queue for cloud sync. Never exported and never synced itself. */
export interface OutboxItem { key: string; table: TableName; id: string; ts: number }

export class EmberlineDB extends Dexie {
  profile!: Table<Profile, string>;
  goals!: Table<GoalConfiguration, string>;
  foods!: Table<FoodItem, string>;
  foodEntries!: Table<FoodEntry, string>;
  recipes!: Table<Recipe, string>;
  hydration!: Table<HydrationEntry, string>;
  exercises!: Table<Exercise, string>;
  workouts!: Table<WorkoutSession, string>;
  workoutExercises!: Table<WorkoutExercise, string>;
  workoutSets!: Table<WorkoutSet, string>;
  templates!: Table<WorkoutTemplate, string>;
  activityTypes!: Table<CustomActivityType, string>;
  activities!: Table<ActivityEntry, string>;
  steps!: Table<DailySteps, string>;
  body!: Table<BodyMeasurement, string>;
  habits!: Table<Habit, string>;
  habitEntries!: Table<HabitEntry, string>;
  dayMarks!: Table<DayMark, string>;
  overrides!: Table<DayOverride, string>;
  milestones!: Table<MilestoneAck, string>;
  attachments!: Table<Attachment, string>;
  kv!: Table<KV, string>;
  outbox!: Table<OutboxItem, string>;

  constructor() {
    super('emberline');
    // Add new versions (never edit old ones) with .upgrade() when the schema changes.
    this.version(1).stores({
      profile: 'id',
      goals: 'id, effectiveFrom',
      foods: 'id, name, category, updatedAt',
      foodEntries: 'id, date, foodItemId, updatedAt',
      recipes: 'id, name',
      hydration: 'id, date',
      exercises: 'id, name',
      workouts: 'id, date',
      workoutExercises: 'id, sessionId, exerciseId',
      workoutSets: 'id, workoutExerciseId, sessionId',
      templates: 'id, name',
      activityTypes: 'id, name',
      activities: 'id, date',
      steps: 'id, date',
      body: 'id, date, type',
      habits: 'id',
      habitEntries: 'id, date, habitId',
      dayMarks: 'id, date',
      overrides: 'id, date',
      milestones: 'id',
      attachments: 'id',
      kv: 'id',
    });
    // v2: local outbox for cloud sync (does not change any record shape).
    this.version(2).stores({ outbox: 'key' });
  }
}

export const db = new EmberlineDB();

// Every syncable table, by name. Used by backup/restore and the sync layer.
export const TABLE_NAMES = [
  'profile', 'goals', 'foods', 'foodEntries', 'recipes', 'hydration', 'exercises', 'workouts',
  'workoutExercises', 'workoutSets', 'templates', 'activityTypes', 'activities', 'steps', 'body',
  'habits', 'habitEntries', 'dayMarks', 'overrides', 'milestones', 'attachments', 'kv',
] as const;
export type TableName = (typeof TABLE_NAMES)[number];
