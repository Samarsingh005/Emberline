import type { DayOverride, DayStatus, GoalConfiguration, GoalStatus, GoalType, ISODate } from '../types';
import type { Totals } from './nutrition';
import { dayOfWeek } from '../utils/date';

/** The goal configuration in effect on a date: latest effectiveFrom <= date (BR-023). */
export function configForDate(configs: GoalConfiguration[], date: ISODate): GoalConfiguration | undefined {
  let best: GoalConfiguration | undefined;
  for (const c of configs) {
    if (c.deletedAt) continue;
    if (c.effectiveFrom <= date && (!best || c.effectiveFrom > best.effectiveFrom)) best = c;
  }
  return best;
}

export interface DayData {
  date: ISODate;
  today: ISODate;
  config?: GoalConfiguration;
  foodEntryCount: number;
  nutrition: Totals;
  foodComplete: boolean;
  steps?: number | null;
  hydrationMl?: number | null; // undefined/null = no hydration entries
  workoutsCompleted: number;
  activityMinutes: number;
  activityCount: number;
  habits: { total: number; done: number; notDone: number };
  overrides?: DayOverride[];
}

export interface GoalResult {
  type: GoalType;
  status: GoalStatus;
  actual?: number;
  target?: number;
  overridden?: boolean;
  note?: string;
}

export interface DayEvaluation {
  date: ISODate;
  goals: GoalResult[];
  status: DayStatus;
  priority: GoalType[];
}

type Dir = 'max' | 'min';

/**
 * Past days with no data are "not recorded", never "missed" (BR-014).
 * Today is "in progress" unless the outcome is already certain
 * (maximum exceeded = missed, minimum reached = achieved).
 */
function numeric(
  type: GoalType, dir: Dir, target: number | undefined, actual: number | null | undefined,
  d: Pick<DayData, 'date' | 'today' | 'foodComplete'>, opts: { hasData: boolean; unknown?: number; closed?: boolean },
): GoalResult {
  if (target === undefined || target === null) return { type, status: 'not_applicable' };
  const isToday = d.date === d.today;
  const isFuture = d.date > d.today;
  const base = { type, target, actual: actual ?? undefined };
  if (isFuture) return { ...base, status: 'not_recorded' };
  if (!opts.hasData || actual === null || actual === undefined) {
    return { ...base, status: isToday ? 'in_progress' : 'not_recorded' };
  }
  const unknown = opts.unknown ?? 0;
  if (dir === 'max') {
    if (actual > target) return { ...base, status: 'missed' }; // lower bound already exceeded
    if (unknown > 0) return { ...base, status: isToday ? 'in_progress' : 'not_recorded', note: 'Some values unknown' };
    if (isToday && !opts.closed) return { ...base, status: 'in_progress' };
    return { ...base, status: 'achieved' };
  }
  // min
  if (actual >= target) return { ...base, status: 'achieved' };
  if (unknown > 0) return { ...base, status: isToday ? 'in_progress' : 'not_recorded', note: 'Some values unknown' };
  if (isToday && !opts.closed) return { ...base, status: 'in_progress' };
  return { ...base, status: 'missed' };
}

export function evaluateDay(d: DayData): DayEvaluation {
  const c = d.config;
  const hasFood = d.foodEntryCount > 0;
  const isToday = d.date === d.today;
  const isFuture = d.date > d.today;
  const closed = d.foodComplete;
  const goals: GoalResult[] = [];

  const n = d.nutrition;
  goals.push(numeric('calories', 'max', c?.calorieMax, hasFood ? n.calories : null, d, { hasData: hasFood, unknown: n.unknown.calories, closed }));
  goals.push(numeric('protein', 'min', c?.proteinMin, hasFood ? n.protein : null, d, { hasData: hasFood, unknown: n.unknown.protein, closed }));
  goals.push(numeric('carbs', 'max', c?.carbMax, hasFood ? n.carbs : null, d, { hasData: hasFood, unknown: n.unknown.carbs, closed }));
  goals.push(numeric('fat', 'max', c?.fatMax, hasFood ? n.fat : null, d, { hasData: hasFood, unknown: n.unknown.fat, closed }));

  const hasSteps = d.steps !== undefined && d.steps !== null;
  goals.push(numeric('steps', 'min', c?.stepsTarget, d.steps ?? null, d, { hasData: hasSteps, closed: !isToday }));
  const hasWater = d.hydrationMl !== undefined && d.hydrationMl !== null;
  goals.push(numeric('hydration', 'min', c?.hydrationTargetMl, d.hydrationMl ?? null, d, { hasData: hasWater, closed: !isToday }));

  // Gym: only expected on scheduled workout days. Sunday (or any unscheduled day) is neutral (BR-015).
  const scheduled = !!c && c.scheduledWorkoutDays.includes(dayOfWeek(d.date));
  if (!c || !scheduled) goals.push({ type: 'gym', status: 'not_applicable' });
  else if (d.workoutsCompleted > 0) goals.push({ type: 'gym', status: 'achieved', actual: d.workoutsCompleted, target: 1 });
  else if (isFuture || isToday) goals.push({ type: 'gym', status: isFuture ? 'not_recorded' : 'in_progress', target: 1, actual: 0 });
  else goals.push({ type: 'gym', status: 'missed', target: 1, actual: 0 });

  // Optional activity minutes target.
  goals.push(numeric('activity', 'min', c?.activityMinutesTarget, d.activityCount > 0 ? d.activityMinutes : null, d, { hasData: d.activityCount > 0, closed: !isToday }));

  // Habits: all active habits done = achieved; any explicitly not done = missed.
  if (d.habits.total === 0) goals.push({ type: 'habits', status: 'not_applicable' });
  else if (d.habits.notDone > 0) goals.push({ type: 'habits', status: 'missed', actual: d.habits.done, target: d.habits.total });
  else if (d.habits.done === d.habits.total) goals.push({ type: 'habits', status: 'achieved', actual: d.habits.done, target: d.habits.total });
  else goals.push({ type: 'habits', status: isToday ? 'in_progress' : 'not_recorded', actual: d.habits.done, target: d.habits.total });

  // Manual overrides (OD-04) layer on top of computed status.
  const ov = d.overrides ?? [];
  for (const g of goals) {
    const o = ov.filter((x) => !x.deletedAt && x.goalType === g.type).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
    if (o) {
      g.status = o.status;
      g.overridden = true;
      g.note = o.reason;
    }
  }

  const applicable = goals.filter((g) => g.status !== 'not_applicable').map((g) => g.type);
  let priority = (c?.priorityGoals ?? []).filter((t) => applicable.includes(t));
  if (priority.length === 0) priority = applicable; // nothing flagged: all configured goals matter equally
  const status = dayStatus(goals, priority, ov);
  return { date: d.date, goals, status, priority };
}

export function dayStatus(goals: GoalResult[], priority: GoalType[], overrides: DayOverride[] = []): DayStatus {
  const dayOv = overrides.filter((o) => !o.deletedAt && o.goalType === 'day').sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
  if (dayOv) {
    if (dayOv.status === 'achieved') return 'excellent';
    if (dayOv.status === 'missed') return 'needs_attention';
  }
  const pri = goals.filter((g) => priority.includes(g.type));
  const other = goals.filter((g) => !priority.includes(g.type) && g.status !== 'not_applicable');
  if (pri.length === 0) return 'not_evaluated';
  if (pri.some((g) => g.status === 'missed')) return 'needs_attention';
  if (pri.some((g) => g.status === 'in_progress')) return 'in_progress';
  if (pri.some((g) => g.status === 'not_recorded')) return 'not_evaluated';
  // every priority goal achieved
  if (other.some((g) => g.status === 'missed')) return 'mixed';
  return 'excellent';
}
