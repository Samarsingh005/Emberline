import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../database/db';
import { alive, remove, save } from '../database/repo';
import type { Exercise, MuscleId, WorkoutExercise, WorkoutSession, WorkoutSet, WorkoutTemplate } from '../types';
import { equivalentIds, sessionVolume, summarisePerformance, type ExercisePerformance } from '../calculations/gym';

export interface SessionRow { we: WorkoutExercise; exercise: Exercise; sets: WorkoutSet[] }
export interface SessionDetail { session: WorkoutSession; rows: SessionRow[]; volume: number | null; setCount: number; doneSets: number }

/** Exercises INCLUDING deleted ones: old workouts must still show their exercise names. */
export async function allExercisesWithDeleted(): Promise<Exercise[]> {
  return db.exercises.toArray();
}

export async function loadSessionDetails(sessions: WorkoutSession[]): Promise<Map<string, SessionDetail>> {
  const ids = sessions.map((s) => s.id);
  const [wes, sets, exs] = await Promise.all([
    db.workoutExercises.where('sessionId').anyOf(ids).toArray().then(alive),
    db.workoutSets.where('sessionId').anyOf(ids).toArray().then(alive),
    allExercisesWithDeleted(),
  ]);
  const exMap = new Map(exs.map((e) => [e.id, e]));
  const out = new Map<string, SessionDetail>();
  for (const s of sessions) {
    const rows: SessionRow[] = wes.filter((w) => w.sessionId === s.id).sort((a, b) => a.order - b.order)
      .map((we) => ({
        we, exercise: exMap.get(we.exerciseId) ?? ({ id: we.exerciseId, name: 'Removed exercise', primaryMuscles: [], secondaryMuscles: [], equipment: '', trackingMethod: 'weighted' } as unknown as Exercise),
        sets: sets.filter((x) => x.workoutExerciseId === we.id).sort((a, b) => a.setNumber - b.setNumber),
      }));
    const all = rows.flatMap((r) => r.sets);
    out.set(s.id, { session: s, rows, volume: sessionVolume(rows), setCount: all.length, doneSets: all.filter((x) => x.status === 'done').length });
  }
  return out;
}

export function useSessionDetails(sessions: WorkoutSession[] | undefined) {
  const key = sessions?.map((s) => s.id + s.updatedAt).join('|') ?? '';
  return useLiveQuery(() => (sessions ? loadSessionDetails(sessions) : Promise.resolve(new Map<string, SessionDetail>())), [key]);
}

export interface ExerciseHistory {
  previous?: ExercisePerformance & { weId: string };
  earlierSets: WorkoutSet[];
  performances: ExercisePerformance[]; // ascending by date, all sessions (excluding `exclude`)
}

export async function loadExerciseHistory(exercise: Exercise, exclude?: { id: string; date: string }): Promise<ExerciseHistory> {
  const all = await allExercisesWithDeleted();
  const ids = equivalentIds(exercise, all);
  const wes = alive(await db.workoutExercises.where('exerciseId').anyOf(ids).toArray()).filter((w) => w.sessionId !== exclude?.id);
  if (wes.length === 0) return { earlierSets: [], performances: [] };
  const sessions = (await db.workouts.bulkGet([...new Set(wes.map((w) => w.sessionId))])).filter((s): s is WorkoutSession => !!s && !s.deletedAt);
  const sMap = new Map(sessions.map((s) => [s.id, s]));
  const sets = alive(await db.workoutSets.where('workoutExerciseId').anyOf(wes.map((w) => w.id)).toArray());
  const perfs: (ExercisePerformance & { sort: string; weId: string })[] = [];
  const earlierSets: WorkoutSet[] = [];
  for (const we of wes) {
    const s = sMap.get(we.sessionId);
    if (!s) continue;
    const mine = sets.filter((x) => x.workoutExerciseId === we.id);
    const ex = all.find((e) => e.id === we.exerciseId) ?? exercise;
    const perf = summarisePerformance(ex, s.date, s.id, mine);
    if (perf.doneSets > 0) perfs.push({ ...perf, weId: we.id, sort: `${s.date} ${s.startTime ?? ''} ${s.createdAt}` });
    if (!exclude || s.date <= exclude.date) earlierSets.push(...mine);
  }
  perfs.sort((a, b) => a.sort.localeCompare(b.sort));
  const before = exclude ? perfs.filter((p) => p.date <= exclude.date) : perfs;
  const previous = before[before.length - 1];
  return { previous, earlierSets, performances: perfs };
}

export function useExerciseHistory(exercise: Exercise | undefined, exclude?: { id: string; date: string }) {
  return useLiveQuery(() => (exercise ? loadExerciseHistory(exercise, exclude) : Promise.resolve(undefined)), [exercise?.id, exercise?.equivalenceKey, exclude?.id, exclude?.date]);
}

export async function addExerciseToSession(sessionId: string, exerciseId: string, order: number, sets = 3): Promise<WorkoutExercise> {
  const we = await save<WorkoutExercise>('workoutExercises', { sessionId, exerciseId, order });
  for (let i = 1; i <= sets; i++) await save<WorkoutSet>('workoutSets', { workoutExerciseId: we.id, sessionId, setNumber: i, status: 'pending' } as never);
  return we;
}

export async function createSession(opts: { title: string; date: string; muscleGroups: MuscleId[]; template?: WorkoutTemplate; startTime: string }): Promise<WorkoutSession> {
  const s = await save<WorkoutSession>('workouts', {
    title: opts.title, date: opts.date, startTime: opts.startTime, muscleGroups: opts.muscleGroups, templateId: opts.template?.id, status: 'in_progress',
  } as never);
  let order = 0;
  for (const t of opts.template?.exercises ?? []) {
    const ex = await db.exercises.get(t.exerciseId);
    if (ex && !ex.deletedAt) await addExerciseToSession(s.id, t.exerciseId, order++, t.sets);
  }
  return s;
}

/** Deleting a workout removes only its own records; exercises in the library are untouched. */
export async function deleteSession(id: string) {
  const wes = alive(await db.workoutExercises.where('sessionId').equals(id).toArray());
  const sets = alive(await db.workoutSets.where('sessionId').equals(id).toArray());
  for (const s of sets) await remove('workoutSets', s.id);
  for (const w of wes) await remove('workoutExercises', w.id);
  await remove('workouts', id);
}

export async function removeExerciseFromSession(weId: string) {
  const sets = alive(await db.workoutSets.where('workoutExerciseId').equals(weId).toArray());
  for (const s of sets) await remove('workoutSets', s.id);
  await remove('workoutExercises', weId);
}
