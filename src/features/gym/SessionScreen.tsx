import { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Button, Card, Chip, NumberInput, Sheet, TextArea, TextInput, useUI } from '../../components/ui';
import { Icon } from '../../components/Icon';
import { useApp } from '../../app/AppContext';
import { db } from '../../database/db';
import { alive, remove, save } from '../../database/repo';
import type { Exercise, MuscleId, WorkoutSession, WorkoutSet, WorkoutTemplate } from '../../types';
import { compareProgress, isWeightPR, summarisePerformance } from '../../calculations/gym';
import { addExerciseToSession, deleteSession, loadSessionDetails, removeExerciseFromSession, useExerciseHistory, type SessionRow } from '../../services/gymData';
import { distFromDisplay, distToDisplay, fmt, fmtWeight, round, weightFromDisplay, weightToDisplay } from '../../utils/format';
import { formatDateShort, isValidDate, nowTime } from '../../utils/date';
import { MUSCLES, MuscleIcon, MuscleStack, muscleTitle } from './muscles';
import { ExerciseForm, MusclePicker } from './ExerciseForm';
import { RestTimer, type RestTimerHandle } from './RestTimer';

/* ---------- Exercise picker ---------- */
export function ExercisePicker({ open, onClose, onPick, muscles }: { open: boolean; onClose: () => void; onPick: (e: Exercise) => void; muscles?: MuscleId[] }) {
  const exs = useLiveQuery(async () => alive(await db.exercises.toArray()).sort((a, b) => a.name.localeCompare(b.name)), []);
  const [q, setQ] = useState('');
  const [onlyMuscles, setOnly] = useState(true);
  const [creating, setCreating] = useState(false);
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (exs ?? []).filter((e) => (!onlyMuscles || !muscles?.length || muscles.includes('fullbody') || [...e.primaryMuscles, ...e.secondaryMuscles].some((m) => muscles.includes(m)))
      && (!s || `${e.name} ${e.equipment}`.toLowerCase().includes(s)));
  }, [exs, q, onlyMuscles, muscles]);
  return (
    <>
      <Sheet open={open} onClose={onClose} title="Add exercise" tall footer={<Button block variant="ghost" icon="plus" onClick={() => setCreating(true)}>Create a new exercise</Button>}>
        <input className="input mb-2" type="search" placeholder="Search exercises" aria-label="Search exercises" value={q} onChange={(e) => setQ(e.target.value)} />
        {!!muscles?.length && !muscles.includes('fullbody') && (
          <button type="button" onClick={() => setOnly(!onlyMuscles)} aria-pressed={onlyMuscles} className="mb-2 rounded-full bg-ocean-100 px-3 py-2 text-xs font-extrabold text-navy-800">
            {onlyMuscles ? `✓ Showing: ${muscleTitle(muscles)}` : 'Showing all muscle groups'}
          </button>
        )}
        {list.length === 0 ? (
          <p className="py-8 text-center text-sm text-navy-900/60">{exs?.length ? 'No matching exercises.' : 'Your exercise library is empty. Create your first exercise below.'}</p>
        ) : (
          <ul className="divide-y divide-ocean-100">
            {list.map((e) => (
              <li key={e.id}>
                <button type="button" className="flex min-h-[60px] w-full items-center gap-3 py-2 text-left" onClick={() => onPick(e)}>
                  <MuscleIcon id={e.primaryMuscles[0] ?? 'fullbody'} size={40} />
                  <span className="min-w-0 flex-1"><span className="block truncate font-bold">{e.name}</span><span className="text-xs text-navy-900/60">{e.equipment} · {e.primaryMuscles.map((m) => MUSCLES.find((x) => x.id === m)?.name).join(', ')}</span></span>
                  <Icon name="plus" size={18} className="text-ember-600" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </Sheet>
      <ExerciseForm open={creating} onClose={() => setCreating(false)} defaultMuscles={muscles?.filter((m) => m !== 'fullbody')} onSaved={(e) => { setCreating(false); onPick(e); }} />
    </>
  );
}

/* ---------- Set row ---------- */
function SetRow({ set, exercise, unit, distUnit, prev, isPR, onDone }: {
  set: WorkoutSet; exercise: Exercise; unit: 'kg' | 'lb'; distUnit: 'km' | 'mi'; prev?: WorkoutSet; isPR: boolean; onDone: () => void;
}) {
  const { toast } = useUI();
  const m = exercise.trackingMethod;
  const showReps = m !== 'timed' && m !== 'distance';
  const showWeight = m === 'weighted' || m === 'bodyweight' || m === 'assisted';
  const showDur = m === 'timed' || m === 'distance';
  const showDist = m === 'distance';
  const [reps, setReps] = useState<number | null>(set.reps ?? null);
  const [w, setW] = useState<number | null>(set.weightKg == null ? null : round(weightToDisplay(set.weightKg, unit), 2));
  const [dur, setDur] = useState<number | null>(set.durationSec ?? null);
  const [dist, setDist] = useState<number | null>(set.distanceM == null ? null : round(distToDisplay(set.distanceM / 1000, distUnit), 3));
  const rowRef = useRef<HTMLDivElement>(null);
  const sig = (v: { reps?: number | null; weightKg?: number | null; durationSec?: number | null; distanceM?: number | null }) => JSON.stringify([v.reps ?? null, v.weightKg ?? null, v.durationSec ?? null, v.distanceM ?? null]);
  const committed = useRef(sig(set));
  // Re-sync from the database only for outside changes, and never while this row is being edited
  // (otherwise the echo of an earlier save could overwrite what is being typed).
  useEffect(() => {
    const incoming = sig(set);
    if (incoming === committed.current) return;
    if (rowRef.current?.contains(document.activeElement)) return;
    committed.current = incoming;
    setReps(set.reps ?? null); setW(set.weightKg == null ? null : round(weightToDisplay(set.weightKg, unit), 2)); setDur(set.durationSec ?? null);
    setDist(set.distanceM == null ? null : round(distToDisplay(set.distanceM / 1000, distUnit), 3));
  }, [set.reps, set.weightKg, set.durationSec, set.distanceM, unit, distUnit]); // eslint-disable-line react-hooks/exhaustive-deps

  const values = () => ({
    reps: reps, weightKg: w == null ? null : round(weightFromDisplay(w, unit), 3), durationSec: dur, distanceM: dist == null ? null : Math.round(distFromDisplay(dist, distUnit) * 1000),
  });
  const commit = () => { const v = values(); committed.current = sig(v); return save<WorkoutSet>('workoutSets', { ...set, ...v } as never); };

  const toggleDone = async () => {
    if (set.status === 'done') { committed.current = sig(values()); return save<WorkoutSet>('workoutSets', { ...set, ...values(), status: 'pending' } as never); }
    const v = values();
    const ok = (showReps && (v.reps ?? 0) > 0) || (showDur && (v.durationSec ?? 0) > 0) || (showDist && (v.distanceM ?? 0) > 0);
    if (!ok) return toast(showReps ? 'Enter the reps first' : 'Enter the time or distance first', { tone: 'bad' });
    if ((v.weightKg ?? 0) < 0 || (v.reps ?? 0) < 0) return toast('Values cannot be negative', { tone: 'bad' });
    committed.current = sig(v);
    await save<WorkoutSet>('workoutSets', { ...set, ...v, status: 'done' } as never);
    onDone();
  };
  const skip = () => { committed.current = sig(values()); return save<WorkoutSet>('workoutSets', { ...set, ...values(), status: set.status === 'skipped' ? 'pending' : 'skipped' } as never); };
  const inp = 'input !min-h-[44px] !rounded-xl !px-2 !py-1 text-center font-bold';
  const done = set.status === 'done';
  const prevText = prev ? [prev.weightKg != null ? `${fmt(weightToDisplay(prev.weightKg, unit), 1)}${unit}` : '', prev.reps ? `×${prev.reps}` : '', prev.durationSec ? `${prev.durationSec}s` : ''].join('') : '';

  return (
    <div ref={rowRef} className={`grid items-center gap-2 rounded-2xl p-2 ${done ? 'bg-ok-100' : set.status === 'skipped' ? 'bg-gray-100 opacity-70' : 'bg-ocean-50'}`}
      style={{ gridTemplateColumns: `28px repeat(${[showWeight, showReps, showDur, showDist].filter(Boolean).length}, minmax(0,1fr)) auto auto` }}>
      <span className="text-center text-sm font-extrabold text-navy-900/60">{set.setNumber}</span>
      {showWeight && <input aria-label={`Set ${set.setNumber} weight (${unit})`} className={inp} type="number" inputMode="decimal" step="0.5" min={0} placeholder={prev?.weightKg != null ? String(round(weightToDisplay(prev.weightKg, unit), 1)) : unit} value={w ?? ''} onChange={(e) => setW(e.target.value === '' ? null : Number(e.target.value))} onBlur={commit} />}
      {showReps && <input aria-label={`Set ${set.setNumber} reps`} className={inp} type="number" inputMode="numeric" step="1" min={0} placeholder={prev?.reps ? String(prev.reps) : 'reps'} value={reps ?? ''} onChange={(e) => setReps(e.target.value === '' ? null : Number(e.target.value))} onBlur={commit} />}
      {showDur && <input aria-label={`Set ${set.setNumber} seconds`} className={inp} type="number" inputMode="numeric" min={0} placeholder="sec" value={dur ?? ''} onChange={(e) => setDur(e.target.value === '' ? null : Number(e.target.value))} onBlur={commit} />}
      {showDist && <input aria-label={`Set ${set.setNumber} distance (${distUnit})`} className={inp} type="number" inputMode="decimal" min={0} placeholder={distUnit} value={dist ?? ''} onChange={(e) => setDist(e.target.value === '' ? null : Number(e.target.value))} onBlur={commit} />}
      <button type="button" onClick={toggleDone} aria-pressed={done} aria-label={done ? `Set ${set.setNumber} done, tap to undo` : `Mark set ${set.setNumber} done`}
        className={`flex h-11 w-11 items-center justify-center rounded-xl font-bold ${done ? 'bg-ok-500 text-white' : 'bg-white text-navy-800 ring-2 ring-ocean-200'}`}><Icon name="check" size={20} strokeWidth={3} /></button>
      <button type="button" onClick={skip} aria-label={set.status === 'skipped' ? 'Unskip set' : 'Skip set'} className={`flex h-11 w-11 items-center justify-center rounded-xl text-xs font-extrabold ${set.status === 'skipped' ? 'bg-gray-500 text-white' : 'bg-white text-navy-800/70 ring-2 ring-ocean-200'}`}>Skip</button>
      {(prevText || isPR || set.status !== 'pending') && (
        <div className="col-span-full -mt-1 flex flex-wrap items-center gap-2 pl-8 text-xs">
          {prevText && <span className="font-semibold text-navy-900/50">Last: {prevText}</span>}
          {isPR && <Chip tone="ember"><Icon name="trophy" size={13} />New PR</Chip>}
          {set.status === 'skipped' && <Chip tone="gray">Skipped</Chip>}
        </div>
      )}
    </div>
  );
}

/* ---------- Exercise block ---------- */
function ExerciseBlock({ row, session, unit, distUnit, onSetDone }: { row: SessionRow; session: WorkoutSession; unit: 'kg' | 'lb'; distUnit: 'km' | 'mi'; onSetDone: () => void }) {
  const { confirm } = useUI();
  const hist = useExerciseHistory(row.exercise, { id: session.id, date: session.date });
  const [notes, setNotes] = useState(row.we.notes ?? '');
  const perf = useMemo(() => summarisePerformance(row.exercise, session.date, session.id, row.sets), [row, session]);
  const prog = perf.doneSets > 0 ? compareProgress(perf, hist?.previous) : null;
  const prevSession = hist?.previous;
  const prevList = useLiveQuery(async () => (prevSession ? alive(await db.workoutSets.where('workoutExerciseId').equals(prevSession.weId).toArray()).sort((x, y) => x.setNumber - y.setNumber) : []), [prevSession?.weId]);
  const prevMap = prevList ?? [];

  const addSet = async () => {
    const last = row.sets[row.sets.length - 1];
    await save<WorkoutSet>('workoutSets', { workoutExerciseId: row.we.id, sessionId: session.id, setNumber: row.sets.length + 1, status: 'pending', reps: last?.reps ?? null, weightKg: last?.weightKg ?? null, durationSec: last?.durationSec ?? null } as never);
  };
  const removeLast = async () => {
    const last = row.sets[row.sets.length - 1];
    if (last) await remove('workoutSets', last.id);
  };

  return (
    <Card className="!p-3">
      <div className="mb-2 flex items-start gap-3">
        <MuscleIcon id={row.exercise.primaryMuscles[0] ?? 'fullbody'} size={46} />
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-lg font-extrabold">{row.exercise.name}</h3>
          <p className="text-xs text-navy-900/60">{row.exercise.equipment}{row.exercise.unilateral ? ' · per side' : ''}</p>
        </div>
        <button type="button" aria-label={`Remove ${row.exercise.name} from this workout`} className="p-2 text-bad-600" onClick={async () => {
          if (await confirm({ title: `Remove ${row.exercise.name}?`, message: 'Removes it from this workout only. It stays in your exercise library.', confirmLabel: 'Remove', danger: true })) await removeExerciseFromSession(row.we.id);
        }}><Icon name="trash" size={20} /></button>
      </div>

      <div className="mb-2 rounded-xl bg-ocean-50 px-3 py-2 text-sm">
        {hist?.previous ? (
          <p><span className="font-bold">Previous ({formatDateShort(hist.previous.date)}):</span>{' '}
            {hist.previous.topWeightKg != null ? `${fmtWeight(hist.previous.topWeightKg, unit)} × ${hist.previous.topReps ?? '–'}` : `${hist.previous.topReps ?? '–'} reps`} · {hist.previous.doneSets} {hist.previous.doneSets === 1 ? 'set' : 'sets'}
            {hist.previous.volume != null && ` · ${fmt(weightToDisplay(hist.previous.volume, unit))} ${unit} volume`}</p>
        ) : <p className="text-navy-900/60">First time logging this exercise.</p>}
        {prog && prog.trend !== 'new' && (
          <div className="mt-1 flex flex-wrap gap-1.5">
            {prog.weightDeltaKg != null && prog.weightDeltaKg !== 0 && <Chip tone={prog.weightDeltaKg > 0 ? 'ok' : 'warn'}>{prog.weightDeltaKg > 0 ? '+' : ''}{fmt(weightToDisplay(prog.weightDeltaKg, unit), 1)} {unit}</Chip>}
            {prog.repsDelta != null && prog.repsDelta !== 0 && <Chip tone={prog.repsDelta > 0 ? 'ok' : 'warn'}>{prog.repsDelta > 0 ? '+' : ''}{prog.repsDelta} reps</Chip>}
            {prog.setsDelta !== 0 && <Chip tone="blue">{prog.setsDelta > 0 ? '+' : ''}{prog.setsDelta} sets</Chip>}
            {prog.volumeDelta != null && prog.volumeDelta !== 0 && <Chip tone={prog.volumeDelta > 0 ? 'ok' : 'warn'}>{prog.volumeDelta > 0 ? '+' : ''}{fmt(weightToDisplay(prog.volumeDelta, unit))} {unit} volume</Chip>}
            {prog.trend === 'same' && <Chip tone="gray">Same as last time</Chip>}
          </div>
        )}
      </div>

      <div className="space-y-2">
        {row.sets.map((s, i) => (
          <SetRow key={s.id} set={s} exercise={row.exercise} unit={unit} distUnit={distUnit} prev={prevMap[i]} isPR={isWeightPR(s, hist?.earlierSets ?? [])} onDone={onSetDone} />
        ))}
      </div>
      <div className="mt-2 flex gap-2">
        <Button size="sm" variant="ghost" icon="plus" onClick={addSet}>Add set</Button>
        {row.sets.length > 0 && <Button size="sm" variant="ghost" icon="minus" onClick={removeLast} aria-label="Remove last set">Last set</Button>}
      </div>
      <input className="input mt-2 !min-h-[40px] !py-2 text-sm" placeholder="Notes for this exercise" aria-label="Exercise notes" value={notes} onChange={(e) => setNotes(e.target.value)} onBlur={() => notes !== (row.we.notes ?? '') && save('workoutExercises', { ...row.we, notes: notes || undefined } as never)} />
    </Card>
  );
}

/* ---------- Session screen ---------- */
export function SessionScreen({ sessionId, onExit }: { sessionId: string; onExit: () => void }) {
  const { profile } = useApp();
  const { toast, confirm } = useUI();
  const session = useLiveQuery(() => db.workouts.get(sessionId), [sessionId]);
  const detail = useLiveQuery(async () => (session && !session.deletedAt ? (await loadSessionDetails([session])).get(session.id) : undefined), [session?.updatedAt, session?.id]);
  const rowsKey = useLiveQuery(async () => {
    const wes = await db.workoutExercises.where('sessionId').equals(sessionId).toArray();
    const sets = await db.workoutSets.where('sessionId').equals(sessionId).toArray();
    return [...wes, ...sets].map((r) => r.id + r.updatedAt + (r.deletedAt ?? '')).join('|');
  }, [sessionId]);
  const rows = useLiveQuery(async () => (session ? (await loadSessionDetails([session])).get(session.id)?.rows : undefined), [session?.id, rowsKey]);
  void detail;

  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState(false);
  const [tplOpen, setTplOpen] = useState(false);
  const [elapsed, setElapsed] = useState('');
  const timer = useRef<RestTimerHandle>(null);
  const [auto, setAuto] = useState(() => { try { return localStorage.getItem('emberline.restAuto') !== '0'; } catch { return true; } });
  const setAutoPersist = (v: boolean) => { setAuto(v); try { localStorage.setItem('emberline.restAuto', v ? '1' : '0'); } catch { /* optional */ } };

  useEffect(() => {
    if (!session || session.status !== 'in_progress') return;
    const upd = () => setElapsed(`${Math.max(0, Math.round((Date.now() - new Date(session.createdAt).getTime()) / 60000))} min`);
    upd();
    const t = setInterval(upd, 30_000);
    return () => clearInterval(t);
  }, [session]);

  useEffect(() => {
    let lock: { release: () => Promise<void> } | undefined;
    const nav = navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } };
    if (session?.status === 'in_progress') nav.wakeLock?.request('screen').then((l) => { lock = l; }).catch(() => undefined);
    return () => { lock?.release().catch(() => undefined); };
  }, [session?.status]);

  if (session === undefined || rows === undefined) return <div className="py-10 text-center text-white/70">Loading…</div>;
  if (!session || session.deletedAt) return <Card><p>This workout no longer exists.</p><Button className="mt-3" onClick={onExit}>Back</Button></Card>;

  const finish = async () => {
    const done = rows.flatMap((r) => r.sets).filter((s) => s.status === 'done').length;
    if (done === 0 && !(await confirm({ title: 'No sets completed', message: 'Save this workout anyway?', confirmLabel: 'Save anyway' }))) return;
    await save<WorkoutSession>('workouts', { ...session, status: 'completed', endTime: nowTime() });
    toast('Workout saved');
    onExit();
  };

  const addExercise = async (e: Exercise) => {
    await addExerciseToSession(session.id, e.id, rows.length, 3);
    setAdding(false);
  };

  return (
    <div className="pb-44">
      <div className="mb-3 flex items-center gap-2">
        <Button variant="light" aria-label="Back to workouts" onClick={onExit}><Icon name="chevronleft" /></Button>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-xl font-extrabold">{session.title}</h1>
          <p className="text-xs text-white/75">{formatDateShort(session.date)}{session.status === 'in_progress' && elapsed ? ` · ${elapsed}` : ''} · {session.status === 'in_progress' ? 'In progress' : 'Completed'}</p>
        </div>
        <Button variant="light" aria-label="Workout details" onClick={() => setEditing(true)}><Icon name="settings" size={20} /></Button>
        {session.status === 'in_progress' ? <Button onClick={finish}>Finish</Button> : <Button variant="secondary" onClick={onExit}>Done</Button>}
      </div>
      <div className="mb-3"><MuscleStack ids={session.muscleGroups} size={40} max={6} /></div>

      {session.status === 'completed' && <p className="mb-3 rounded-2xl bg-white/15 p-3 text-sm">This workout is saved. You can still edit sets, add exercises or change details.</p>}

      <div className="space-y-3">
        {rows.map((r) => <ExerciseBlock key={r.we.id} row={r} session={session} unit={profile.weightUnit} distUnit={profile.distanceUnit} onSetDone={() => auto && timer.current?.start(profile.restTimerDefaultSec)} />)}
      </div>
      <Button block className="mt-3" icon="plus" onClick={() => setAdding(true)}>Add exercise</Button>
      {rows.length === 0 && <p className="mt-3 text-center text-sm text-white/75">Add exercises to start logging sets.</p>}

      <RestTimer ref={timer} defaultSec={profile.restTimerDefaultSec} autoStart={auto} onAutoChange={setAutoPersist} />

      <ExercisePicker open={adding} onClose={() => setAdding(false)} onPick={addExercise} muscles={session.muscleGroups} />
      <SessionDetails open={editing} onClose={() => setEditing(false)} session={session} onSaveTemplate={() => { setEditing(false); setTplOpen(true); }} onDeleted={onExit} />
      <SaveTemplate open={tplOpen} onClose={() => setTplOpen(false)} session={session} rows={rows} />
    </div>
  );
}

function SessionDetails({ open, onClose, session, onSaveTemplate, onDeleted }: { open: boolean; onClose: () => void; session: WorkoutSession; onSaveTemplate: () => void; onDeleted: () => void }) {
  const { today } = useApp();
  const { toast, confirm } = useUI();
  const [title, setTitle] = useState(session.title);
  const [date, setDate] = useState(session.date);
  const [start, setStart] = useState(session.startTime ?? '');
  const [end, setEnd] = useState(session.endTime ?? '');
  const [notes, setNotes] = useState(session.notes ?? '');
  const [groups, setGroups] = useState<MuscleId[]>(session.muscleGroups);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { if (open) { setTitle(session.title); setDate(session.date); setStart(session.startTime ?? ''); setEnd(session.endTime ?? ''); setNotes(session.notes ?? ''); setGroups(session.muscleGroups); setErr(null); } }, [open, session]);
  const submit = async () => {
    if (!title.trim()) return setErr('Enter a title');
    if (!isValidDate(date) || date > today) return setErr('Choose a valid date that is not in the future');
    if (groups.length === 0) return setErr('Choose at least one muscle group');
    await save<WorkoutSession>('workouts', { ...session, title: title.trim(), date, startTime: start || undefined, endTime: end || undefined, notes: notes.trim() || undefined, muscleGroups: groups });
    toast('Workout updated');
    onClose();
  };
  return (
    <Sheet open={open} onClose={onClose} title="Workout details" tall footer={<Button block onClick={submit}>Save details</Button>}>
      <TextInput label="Title" value={title} onChange={(e) => setTitle(e.target.value)} />
      <MusclePicker label="Muscle groups" value={groups} onChange={setGroups} />
      <TextInput label="Date" type="date" max={today} value={date} onChange={(e) => setDate(e.target.value)} />
      <div className="grid grid-cols-2 gap-3">
        <TextInput label="Start" type="time" value={start} onChange={(e) => setStart(e.target.value)} />
        <TextInput label="End" type="time" value={end} onChange={(e) => setEnd(e.target.value)} />
      </div>
      <TextArea label="Notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
      {err && <p className="err mb-2" role="alert">{err}</p>}
      <div className="grid gap-2">
        <Button variant="ghost" icon="copy" onClick={onSaveTemplate}>Save as template</Button>
        <Button variant="danger" icon="trash" onClick={async () => {
          if (await confirm({ title: 'Delete this workout?', message: 'Its sets are removed from history and analytics. Your exercise library is not affected.', confirmLabel: 'Delete', danger: true })) { await deleteSession(session.id); toast('Workout deleted'); onClose(); onDeleted(); }
        }}>Delete workout</Button>
      </div>
    </Sheet>
  );
}

function SaveTemplate({ open, onClose, session, rows }: { open: boolean; onClose: () => void; session: WorkoutSession; rows: SessionRow[] }) {
  const { toast } = useUI();
  const [name, setName] = useState(session.title);
  useEffect(() => { if (open) setName(session.title); }, [open, session.title]);
  return (
    <Sheet open={open} onClose={onClose} title="Save as template" footer={<Button block onClick={async () => {
      if (!name.trim()) return;
      await save<WorkoutTemplate>('templates', { name: name.trim(), muscleGroups: session.muscleGroups, exercises: rows.map((r) => ({ exerciseId: r.exercise.id, sets: Math.max(1, r.sets.length) })) } as never);
      toast('Template saved (exercises and set counts only, no weights or reps)'); onClose();
    }}>Save template</Button>}>
      <TextInput label="Template name" value={name} onChange={(e) => setName(e.target.value)} />
      <p className="hint">Templates keep your exercises and number of sets. They never force weights or reps.</p>
    </Sheet>
  );
}

void NumberInput;
