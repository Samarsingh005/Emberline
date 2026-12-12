import type { GoalStatus, GoalType, ISODate, StreakType } from '../types';
import type { DayEvaluation } from './goals';
import { addDays, dateRange, dayOfWeek } from '../utils/date';

export const MILESTONES = [3, 7, 14, 30, 60] as const;

/**
 * qualify: counts +1 | break: resets to 0 | neutral: leaves the streak untouched (e.g. Sunday)
 * pending: today is still in progress, stop processing without counting or breaking.
 */
export type DayClass = 'qualify' | 'break' | 'neutral' | 'pending';

export interface StreakResult {
  type: StreakType;
  current: number;
  longest: number;
  lastQualifiedDate?: ISODate;
  currentStart?: ISODate; // first qualifying date of the current run
  reached: number[]; // milestones reached by the current run
}

const STREAK_GOALS: Record<Exclude<StreakType, 'overall' | 'workout'>, GoalType[]> = {
  nutrition: ['calories', 'protein', 'carbs', 'fat'],
  steps: ['steps'],
  habits: ['habits'],
};

function classFromStatuses(statuses: GoalStatus[]): DayClass {
  const s = statuses.filter((x) => x !== 'not_applicable');
  if (s.length === 0) return 'neutral'; // goal not configured: nothing to evaluate
  if (s.some((x) => x === 'missed')) return 'break';
  if (s.some((x) => x === 'in_progress')) return 'pending';
  if (s.some((x) => x === 'not_recorded')) return 'break'; // cannot verify the day, streak cannot continue
  return 'qualify';
}

export function classifyDay(type: StreakType, ev: DayEvaluation, scheduledDays: number[] | undefined): DayClass {
  const get = (t: GoalType) => ev.goals.find((g) => g.type === t)?.status ?? 'not_applicable';
  switch (type) {
    case 'overall': {
      switch (ev.status) {
        case 'excellent':
        case 'mixed': return 'qualify';
        case 'needs_attention': return 'break';
        case 'in_progress': return 'pending';
        default: {
          // nothing configured to evaluate = neutral; unverifiable = break
          const any = ev.goals.some((g) => g.status !== 'not_applicable');
          return any ? 'break' : 'neutral';
        }
      }
    }
    case 'workout': {
      // Only scheduled days count; Sunday/rest days are neutral bridges (BR-015, BR-016).
      const sched = scheduledDays ?? [1, 2, 3, 4, 5, 6];
      if (!sched.includes(dayOfWeek(ev.date))) return 'neutral';
      const st = get('gym');
      if (st === 'achieved') return 'qualify';
      if (st === 'in_progress') return 'pending';
      return 'break';
    }
    default:
      return classFromStatuses(STREAK_GOALS[type].map(get));
  }
}

/** Pure streak calculation over a chronological list of day classes. */
export function computeStreak(
  type: StreakType,
  days: { date: ISODate; cls: DayClass }[],
): StreakResult {
  let current = 0;
  let longest = 0;
  let last: ISODate | undefined;
  let start: ISODate | undefined;
  for (const d of days) {
    if (d.cls === 'pending') break;
    if (d.cls === 'neutral') continue;
    if (d.cls === 'break') {
      current = 0;
      start = undefined;
      continue;
    }
    if (current === 0) start = d.date;
    current++;
    last = d.date;
    if (current > longest) longest = current;
  }
  return {
    type, current, longest, lastQualifiedDate: last, currentStart: current > 0 ? start : undefined,
    reached: MILESTONES.filter((m) => current >= m),
  };
}

export function streakFromEvaluations(
  type: StreakType,
  evaluations: DayEvaluation[], // chronological, contiguous
  scheduledDaysFor: (date: ISODate) => number[] | undefined,
): StreakResult {
  return computeStreak(type, evaluations.map((e) => ({ date: e.date, cls: classifyDay(type, e, scheduledDaysFor(e.date)) })));
}

export function milestoneId(type: StreakType, streakStart: ISODate, milestone: number): string {
  return `${type}:${streakStart}:${milestone}`;
}

export { addDays, dateRange };
