import type { Exercise, WorkoutSet } from '../types';

/** Conventional volume (kg) = reps x weight for one done set; null when it does not apply (BR-012). */
export function setVolume(set: Pick<WorkoutSet, 'reps' | 'weightKg' | 'status'>): number | null {
  if (set.status !== 'done') return null;
  if (set.reps == null || set.weightKg == null) return null;
  if (!(set.reps > 0) || !(set.weightKg > 0)) return null;
  return set.reps * set.weightKg;
}

/** Only weighted exercises have conventional tonnage. */
export function exerciseVolume(exercise: Pick<Exercise, 'trackingMethod'>, sets: WorkoutSet[]): number | null {
  if (exercise.trackingMethod !== 'weighted') return null;
  let total = 0;
  let any = false;
  for (const s of sets) {
    const v = setVolume(s);
    if (v !== null) {
      total += v;
      any = true;
    }
  }
  return any ? total : null;
}

export function sessionVolume(rows: { exercise: Pick<Exercise, 'trackingMethod'>; sets: WorkoutSet[] }[]): number | null {
  let total = 0;
  let any = false;
  for (const r of rows) {
    const v = exerciseVolume(r.exercise, r.sets);
    if (v !== null) {
      total += v;
      any = true;
    }
  }
  return any ? total : null;
}

export interface ExercisePerformance {
  date: string;
  sessionId: string;
  doneSets: number;
  topWeightKg: number | null;
  topReps: number | null; // reps at the top weight
  volume: number | null;
  bestSet?: { weightKg: number | null; reps: number | null; durationSec?: number | null; distanceM?: number | null };
}

export function summarisePerformance(
  exercise: Pick<Exercise, 'trackingMethod'>,
  date: string,
  sessionId: string,
  sets: WorkoutSet[],
): ExercisePerformance {
  const done = sets.filter((s) => s.status === 'done');
  let top: WorkoutSet | undefined;
  for (const s of done) {
    if (s.weightKg == null) continue;
    if (!top || s.weightKg > (top.weightKg ?? 0) || (s.weightKg === top.weightKg && (s.reps ?? 0) > (top.reps ?? 0))) top = s;
  }
  if (!top) {
    // reps-only or timed/distance: pick best by reps, then duration, then distance
    for (const s of done) {
      const score = (s.reps ?? 0) * 1e6 + (s.durationSec ?? 0) * 1e3 + (s.distanceM ?? 0);
      const tScore = top ? (top.reps ?? 0) * 1e6 + (top.durationSec ?? 0) * 1e3 + (top.distanceM ?? 0) : -1;
      if (score > tScore) top = s;
    }
  }
  return {
    date, sessionId, doneSets: done.length,
    topWeightKg: top?.weightKg ?? null,
    topReps: top?.reps ?? null,
    volume: exerciseVolume(exercise, sets),
    bestSet: top ? { weightKg: top.weightKg ?? null, reps: top.reps ?? null, durationSec: top.durationSec, distanceM: top.distanceM } : undefined,
  };
}

export interface Progression {
  weightDeltaKg: number | null;
  repsDelta: number | null;
  setsDelta: number;
  volumeDelta: number | null;
  trend: 'up' | 'down' | 'same' | 'new';
}

/** Compare a performance with the previous one for the equivalent exercise. */
export function compareProgress(current: ExercisePerformance, previous: ExercisePerformance | undefined): Progression {
  if (!previous) return { weightDeltaKg: null, repsDelta: null, setsDelta: 0, volumeDelta: null, trend: 'new' };
  const weightDelta = current.topWeightKg != null && previous.topWeightKg != null ? current.topWeightKg - previous.topWeightKg : null;
  const repsDelta = current.topReps != null && previous.topReps != null ? current.topReps - previous.topReps : null;
  const volumeDelta = current.volume != null && previous.volume != null ? current.volume - previous.volume : null;
  let trend: Progression['trend'] = 'same';
  const key = volumeDelta ?? weightDelta ?? repsDelta ?? 0;
  if (weightDelta && weightDelta !== 0) trend = weightDelta > 0 ? 'up' : 'down';
  else if (key > 0) trend = 'up';
  else if (key < 0) trend = 'down';
  return { weightDeltaKg: weightDelta, repsDelta, setsDelta: current.doneSets - previous.doneSets, volumeDelta, trend };
}

export interface PersonalRecords {
  maxWeightKg: number | null;
  maxRepsAtWeight: Map<number, number>;
  maxVolumeSession: number | null;
}

export function personalRecords(history: ExercisePerformance[], sets: WorkoutSet[]): PersonalRecords {
  let maxWeight: number | null = null;
  const repsAt = new Map<number, number>();
  for (const s of sets) {
    if (s.status !== 'done' || s.weightKg == null || s.reps == null) continue;
    if (maxWeight === null || s.weightKg > maxWeight) maxWeight = s.weightKg;
    repsAt.set(s.weightKg, Math.max(repsAt.get(s.weightKg) ?? 0, s.reps));
  }
  let maxVol: number | null = null;
  for (const h of history) if (h.volume != null && (maxVol === null || h.volume > maxVol)) maxVol = h.volume;
  return { maxWeightKg: maxWeight, maxRepsAtWeight: repsAt, maxVolumeSession: maxVol };
}

/** Is this set a PR relative to all earlier done sets of the exercise? */
export function isWeightPR(set: WorkoutSet, earlierSets: WorkoutSet[]): boolean {
  if (set.status !== 'done' || set.weightKg == null || !(set.weightKg > 0)) return false;
  const prev = earlierSets.filter((s) => s.status === 'done' && s.weightKg != null);
  if (prev.length === 0) return false; // first time ever is a baseline, not a PR
  const maxPrev = Math.max(...prev.map((s) => s.weightKg as number));
  return set.weightKg > maxPrev;
}

/** Equivalent exercises share an equivalenceKey, otherwise only the same exercise id. */
export function equivalentIds(target: Exercise, all: Exercise[]): string[] {
  if (!target.equivalenceKey) return [target.id];
  return all.filter((e) => e.equivalenceKey && e.equivalenceKey === target.equivalenceKey).map((e) => e.id);
}
