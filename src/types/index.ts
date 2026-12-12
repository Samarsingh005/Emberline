// Core domain types. Dates are local calendar dates "YYYY-MM-DD", times are "HH:mm".
// All records carry id (uuid), createdAt, updatedAt and optional deletedAt (soft delete),
// which keeps them ready for cloud sync (Supabase) and gives reliable deletes.

export type ISODate = string; // YYYY-MM-DD
export type HHmm = string;

export interface BaseRecord {
  id: string;
  createdAt: string; // ISO timestamp
  updatedAt: string; // ISO timestamp
  deletedAt?: string | null;
}

export type WeightUnit = 'kg' | 'lb';
export type DistanceUnit = 'km' | 'mi';

export interface Profile extends BaseRecord {
  name?: string;
  dateOfBirth?: ISODate;
  heightCm?: number;
  weightUnit: WeightUnit;
  distanceUnit: DistanceUnit;
  dayStartHour: number; // logical day starts at this hour (default 4)
  restTimerDefaultSec: number;
  hydrationQuickAddsMl: number[];
  backupReminderDays: number; // 0 = off
  lastBackupAt?: string;
  insightsEnabled: boolean;
  motivationEnabled: boolean;
  weeklyWorkoutStreakTarget?: number;
}

export type GoalType =
  | 'calories'
  | 'protein'
  | 'carbs'
  | 'fat'
  | 'steps'
  | 'hydration'
  | 'gym'
  | 'activity'
  | 'habits';

export interface GoalConfiguration extends BaseRecord {
  effectiveFrom: ISODate;
  calorieMax?: number;
  proteinMin?: number;
  carbMax?: number;
  fatMax?: number;
  stepsTarget?: number;
  hydrationTargetMl?: number;
  activityMinutesTarget?: number;
  scheduledWorkoutDays: number[]; // 0=Sunday .. 6=Saturday
  priorityGoals: GoalType[];
}

export type FoodUnit = 'g' | 'ml' | 'piece';
export type PrepState = 'raw' | 'cooked' | 'dry' | 'prepared' | 'packaged' | 'ready';
export type FoodSource = 'builtin' | 'custom';
export type Reliability = 'approximate' | 'user' | 'verified';

export interface FoodItem extends BaseRecord {
  name: string;
  category: string;
  prep: PrepState;
  variant?: string; // e.g. "full fat", "low fat"
  refQuantity: number; // reference amount the values below apply to
  refUnit: FoodUnit;
  calories?: number | null; // null/undefined = unknown (never zero by default)
  protein?: number | null;
  carbs?: number | null;
  fat?: number | null;
  fibre?: number | null;
  sugar?: number | null;
  source: FoodSource;
  reliability: Reliability;
  brand?: string;
  description?: string;
  favourite?: boolean;
}

export type MealType = 'breakfast' | 'lunch' | 'dinner' | 'snack' | 'other';
export type Rating = 'good' | 'okay' | 'bad';

export interface NutrientSet {
  calories?: number | null;
  protein?: number | null;
  carbs?: number | null;
  fat?: number | null;
  fibre?: number | null;
  sugar?: number | null;
}

// Nutrition is snapshotted at log time: editing a food later only affects future entries.
export interface FoodEntry extends BaseRecord, NutrientSet {
  foodItemId?: string;
  recipeId?: string;
  name: string;
  date: ISODate;
  time: HHmm;
  mealType: MealType;
  quantity: number;
  unit: FoodUnit | 'portion';
  rating?: Rating;
  worthIt?: boolean;
  notes?: string;
  imageIds?: string[];
}

export interface RecipeIngredient {
  foodItemId: string;
  quantity: number;
  unit: FoodUnit;
}

export interface Recipe extends BaseRecord {
  name: string;
  ingredients: RecipeIngredient[];
  servings: number;
  notes?: string;
}

export interface HydrationEntry extends BaseRecord {
  date: ISODate;
  time: HHmm;
  quantityMl: number;
  notes?: string;
}

export type MuscleId =
  | 'chest'
  | 'back'
  | 'shoulders'
  | 'biceps'
  | 'triceps'
  | 'forearms'
  | 'core'
  | 'quads'
  | 'hamstrings'
  | 'glutes'
  | 'calves'
  | 'fullbody';

export type TrackingMethod = 'weighted' | 'bodyweight' | 'assisted' | 'timed' | 'distance';

export interface Exercise extends BaseRecord {
  name: string;
  primaryMuscles: MuscleId[];
  secondaryMuscles: MuscleId[];
  equipment: string;
  trackingMethod: TrackingMethod;
  unilateral?: boolean;
  instructions?: string;
  equivalenceKey?: string; // exercises sharing a key are compared with each other
}

export type SessionStatus = 'in_progress' | 'completed';

export interface WorkoutSession extends BaseRecord {
  date: ISODate;
  startTime?: HHmm;
  endTime?: HHmm;
  title: string;
  muscleGroups: MuscleId[];
  templateId?: string;
  notes?: string;
  status: SessionStatus;
}

export interface WorkoutExercise extends BaseRecord {
  sessionId: string;
  exerciseId: string;
  order: number;
  notes?: string;
}

export type SetStatus = 'pending' | 'done' | 'skipped';

export interface WorkoutSet extends BaseRecord {
  workoutExerciseId: string;
  sessionId: string;
  setNumber: number;
  reps?: number | null;
  weightKg?: number | null; // canonical storage in kg
  durationSec?: number | null;
  distanceM?: number | null;
  status: SetStatus;
  notes?: string;
}

export interface WorkoutTemplate extends BaseRecord {
  name: string;
  description?: string;
  muscleGroups: MuscleId[];
  exercises: { exerciseId: string; sets: number }[];
  builtin?: boolean;
}

export type Intensity = 'low' | 'moderate' | 'high';

export interface CustomActivityType extends BaseRecord {
  name: string;
  emoji: string;
  met: { low: number; moderate: number; high: number };
}

export interface ActivityEntry extends BaseRecord {
  activityKey: string; // built-in key or custom type id
  name: string;
  emoji: string;
  date: ISODate;
  startTime?: HHmm;
  endTime?: HHmm;
  durationMin: number;
  distanceKm?: number | null;
  intensity: Intensity;
  estimatedCalories?: number | null; // always an estimate
  notes?: string;
  imageIds?: string[];
}

export interface DailySteps extends BaseRecord {
  date: ISODate; // id === date
  stepCount: number;
}

export type MeasurementType = 'weight' | 'waist' | 'chest' | 'arms' | 'thighs' | 'hips' | 'custom';

export interface BodyMeasurement extends BaseRecord {
  date: ISODate;
  type: MeasurementType;
  label?: string; // for custom type
  value: number; // weight stored in kg; lengths in cm
  notes?: string;
}

export interface Habit extends BaseRecord {
  name: string;
  emoji: string;
  active: boolean;
}

export interface HabitEntry extends BaseRecord {
  habitId: string;
  date: ISODate;
  done: boolean; // absence of an entry = not recorded
}

// "I'm finished logging food for this day" marker, used to evaluate today fairly.
export interface DayMark extends BaseRecord {
  date: ISODate; // id === date
  foodComplete: boolean;
}

export type GoalStatus = 'achieved' | 'missed' | 'not_recorded' | 'not_applicable' | 'in_progress';
export type DayStatus = 'excellent' | 'mixed' | 'needs_attention' | 'not_evaluated' | 'in_progress';

// Manual correction layered on top of computed evaluation (never overwrites records).
export interface DayOverride extends BaseRecord {
  date: ISODate;
  goalType: GoalType | 'day';
  status: GoalStatus;
  reason?: string;
}

export interface MilestoneAck extends BaseRecord {
  // id = `${streakType}:${startDate}:${milestone}`
  streakType: StreakType;
  milestone: number;
  streakStart: ISODate;
  shownAt: string;
}

export type StreakType = 'overall' | 'workout' | 'nutrition' | 'steps' | 'habits';

export interface Attachment extends BaseRecord {
  mimeType: string;
  size: number;
  blob: Blob;
  thumb?: Blob;
}

export interface KV extends BaseRecord {
  value: unknown;
}
