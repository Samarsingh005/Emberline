import type { Intensity } from '../types';

export interface ActivityDef {
  key: string;
  name: string;
  emoji: string;
  met: Record<Intensity, number>; // approximate values from the Compendium of Physical Activities
}

export const ACTIVITIES: ActivityDef[] = [
  { key: 'walking', name: 'Walking', emoji: '🚶', met: { low: 2.8, moderate: 3.5, high: 4.8 } },
  { key: 'running', name: 'Running', emoji: '🏃', met: { low: 8.0, moderate: 9.8, high: 11.8 } },
  { key: 'badminton', name: 'Badminton', emoji: '🏸', met: { low: 4.5, moderate: 5.5, high: 7.0 } },
  { key: 'pickleball', name: 'Pickleball', emoji: '🥒', met: { low: 3.5, moderate: 4.8, high: 6.0 } },
  { key: 'tabletennis', name: 'Table Tennis', emoji: '🏓', met: { low: 3.0, moderate: 4.0, high: 5.0 } },
  { key: 'cycling', name: 'Cycling', emoji: '🚴', met: { low: 4.0, moderate: 6.8, high: 10.0 } },
  { key: 'swimming', name: 'Swimming', emoji: '🏊', met: { low: 4.5, moderate: 6.0, high: 9.8 } },
  { key: 'football', name: 'Football', emoji: '⚽', met: { low: 7.0, moderate: 8.0, high: 10.0 } },
  { key: 'basketball', name: 'Basketball', emoji: '🏀', met: { low: 4.5, moderate: 6.5, high: 8.0 } },
  { key: 'tennis', name: 'Tennis', emoji: '🎾', met: { low: 5.0, moderate: 7.3, high: 8.0 } },
  { key: 'hiking', name: 'Hiking', emoji: '🥾', met: { low: 4.5, moderate: 6.0, high: 7.8 } },
  { key: 'yoga', name: 'Yoga', emoji: '🧘', met: { low: 2.0, moderate: 2.8, high: 4.0 } },
  { key: 'othersport', name: 'Other sport', emoji: '🏅', met: { low: 3.5, moderate: 5.0, high: 7.0 } },
];

export const SPORT_KEYS = new Set(ACTIVITIES.filter((a) => a.key !== 'walking' && a.key !== 'yoga').map((a) => a.key));

export function activityByKey(key: string): ActivityDef | undefined {
  return ACTIVITIES.find((a) => a.key === key);
}

/** calories/min = MET x 3.5 x kg / 200 ; returns null when weight is unknown (never guessed). */
export function estimateCalories(met: number, weightKg: number | null | undefined, minutes: number): number | null {
  if (weightKg == null || !(weightKg > 0) || !(minutes > 0) || !(met > 0)) return null;
  return ((met * 3.5 * weightKg) / 200) * minutes;
}

/** Stride length approx 0.415 x height; distance is an estimate. Null when height unknown. */
export function stepsToKm(steps: number, heightCm: number | null | undefined): number | null {
  if (!heightCm || !(heightCm > 0) || !(steps >= 0)) return null;
  return (steps * heightCm * 0.415) / 100_000;
}
