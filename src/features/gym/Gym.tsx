import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useSearchParams } from 'react-router-dom';
import { Button, Card, Chip, EmptyState, KeyValue, PageHeader, RecordCard, SectionTitle, Segmented, Sheet, TextArea, TextInput, useUI } from '../../components/ui';
import { Icon } from '../../components/Icon';
import { LineTrend } from '../../components/Charts';
import { useApp } from '../../app/AppContext';
import { db } from '../../database/db';
import { alive, remove, save } from '../../database/repo';
import type { Exercise, MuscleId, WorkoutSession, WorkoutTemplate } from '../../types';
import { createSession, deleteSession, loadExerciseHistory, loadSessionDetails, useExerciseHistory, useSessionDetails, type SessionDetail } from '../../services/gymData';
import { isWeightPR } from '../../calculations/gym';
import { addDays, formatDateLong, formatDateShort, nowTime, startOfMonth, startOfWeek } from '../../utils/date';
import { fmt, fmtWeight, round, weightToDisplay } from '../../utils/format';
import { MUSCLES, MUSCLE_BY_ID, MuscleIcon, MuscleStack, muscleTitle } from './muscles';
import { ExerciseForm, MusclePicker, METHODS } from './ExerciseForm';
import { ExercisePicker, SessionScreen } from './SessionScreen';

type Tab = 'workouts' | 'exercises' | 'templates';

/* ---------- New workout ---------- */
function NewWorkout({ open, onClose, onStarted, initialTemplate }: { open: boolean; onClose: () => void; onStarted: (id: string) => void; initialTemplate?: WorkoutTemplate }) {
  const { today } = useApp();
  const templates = useLiveQuery(async () => alive(await db.templates.toArray()).sort((a, b) => (a.builtin === b.builtin ? a.name.localeCompare(b.name) : a.builtin ? -1 : 1)), []);
  const [groups, setGroups] = useState<MuscleId[]>([]);
  const [tpl, setTpl] = useState<WorkoutTemplate | undefined>();
  const [title, setTitle] = useState('');
  const [touched, setTouched] = useState(false);
  const [date, setDate] = useState(today);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setTpl(initialTemplate); setGroups(initialTemplate?.muscleGroups ?? []); setTitle(initialTemplate?.name ?? ''); setTouched(!!initialTemplate); setDate(today); setErr(null);
  }, [open, initialTemplate, today]);

  const pickTemplate = (t?: WorkoutTemplate) => { setTpl(t); if (t) { setGroups(t.muscleGroups); setTitle(t.name); setTouched(true); } };
  const auto = muscleTitle(groups);

  const start = async () => {
    if (groups.length === 0) return setErr('Choose at least one muscle group');
    const s = await createSession({ title: (touched && title.trim()) || auto, date, muscleGroups: groups, template: tpl, startTime: nowTime() });
    onStarted(s.id);
  };

  return (
    <Sheet open={open} onClose={onClose} title="Start a workout" tall footer={<Button block size="lg" icon="play" onClick={start}>Start workout</Button>}>
      <MusclePicker label="1. Muscle groups for this session" value={groups} onChange={(g) => { setGroups(g); setTpl(undefined); }} />
      <span className="label">2. Template (optional)</span>
      <div className="mb-3 flex flex-wrap gap-2">
        <button type="button" aria-pressed={!tpl} onClick={() => pickTemplate(undefined)} className={`min-h-[40px] rounded-full px-4 text-sm font-extrabold ${!tpl ? 'bg-ocean-600 text-white' : 'bg-ocean-100 text-navy-800'}`}>From scratch</button>
        {templates?.map((t) => (
          <button key={t.id} type="button" aria-pressed={tpl?.id === t.id} onClick={() => pickTemplate(t)} className={`min-h-[40px] rounded-full px-4 text-sm font-extrabold ${tpl?.id === t.id ? 'bg-ocean-600 text-white' : 'bg-ocean-100 text-navy-800'}`}>{t.name}</button>
        ))}
      </div>
      <TextInput label="Title" value={touched ? title : auto === 'Workout' ? '' : auto} placeholder="Workout" onChange={(e) => { setTitle(e.target.value); setTouched(true); }} />
      <TextInput label="Date" type="date" max={today} value={date} onChange={(e) => setDate(e.target.value)} hint="Pick an earlier date to log a workout you forgot." />
      {err && <p className="err" role="alert">{err}</p>}
    </Sheet>
  );
}

/* ---------- Weekly / monthly coverage ---------- */
function Coverage({ sessions, details, today }: { sessions: WorkoutSession[]; details: Map<string, SessionDetail>; today: string }) {
  const [range, setRange] = useState<'week' | 'month'>('week');
  const from = range === 'week' ? startOfWeek(today) : startOfMonth(today);
  const data = useMemo(() => {
    const stats = new Map<MuscleId, { sessions: number; primary: number; secondary: number }>();
    for (const s of sessions) {
      if (s.status !== 'completed' || s.date < from || s.date > today) continue;
      const d = details.get(s.id);
      const seen = new Set<MuscleId>();
      for (const r of d?.rows ?? []) {
        const done = r.sets.filter((x) => x.status === 'done').length;
        if (!done) continue;
        for (const m of r.exercise.primaryMuscles) { const x = stats.get(m) ?? { sessions: 0, primary: 0, secondary: 0 }; x.primary += done; stats.set(m, x); seen.add(m); }
        for (const m of r.exercise.secondaryMuscles) { const x = stats.get(m) ?? { sessions: 0, primary: 0, secondary: 0 }; x.secondary += done; stats.set(m, x); seen.add(m); }
      }
      for (const m of s.muscleGroups) { const x = stats.get(m) ?? { sessions: 0, primary: 0, secondary: 0 }; if (!seen.has(m)) seen.add(m); x.sessions += 1; stats.set(m, x); }
    }
    return stats;
  }, [sessions, details, from, today]);
  const trained = MUSCLES.filter((m) => m.id !== 'fullbody' && data.has(m.id));
  return (
    <Card>
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 className="text-lg font-extrabold">Muscle coverage</h2>
        <div className="w-40"><Segmented<'week' | 'month'> label="Range" value={range} onChange={setRange} options={[{ value: 'week', label: 'Week' }, { value: 'month', label: 'Month' }]} /></div>
      </div>
      <div className="grid grid-cols-4 gap-2">
        {MUSCLES.filter((m) => m.id !== 'fullbody').map((m) => {
          const s = data.get(m.id);
          return (
            <div key={m.id} className={`flex flex-col items-center rounded-2xl p-2 text-center ${s ? '' : 'opacity-40'}`} style={{ background: s ? m.tint : '#f2f8fe' }}>
              <MuscleIcon id={m.id} size={34} plain />
              <p className="text-[11px] font-extrabold leading-tight">{m.name.split(' ')[0]}</p>
              <p className="text-[11px] font-semibold text-navy-900/70">{s ? `${s.sessions}× · ${s.primary + s.secondary} sets` : 'none'}</p>
            </div>
          );
        })}
      </div>
      <p className="mt-2 text-xs text-navy-900/60">
        {trained.length ? `Trained this ${range}: ${trained.map((m) => m.name.split(' ')[0]).join(', ')}.` : `No completed workouts this ${range} yet.`} These are observations, not recommendations.
      </p>
    </Card>
  );
}

/* ---------- Workout card ---------- */
function SessionBack({ detail, unit }: { detail: SessionDetail; unit: 'kg' | 'lb' }) {
  const hists = useLiveQuery(async () => {
    const out = new Map<string, Awaited<ReturnType<typeof loadExerciseHistory>>>();
    for (const r of detail.rows) out.set(r.we.id, await loadExerciseHistory(r.exercise, { id: detail.session.id, date: detail.session.date }));
    return out;
  }, [detail.session.id, detail.session.updatedAt]);
  return (
    <div>
      <h3 className="text-lg font-extrabold">{detail.session.title}</h3>
      <p className="mb-3 text-sm text-navy-900/60">{formatDateLong(detail.session.date)}{detail.session.startTime && ` · ${detail.session.startTime}${detail.session.endTime ? `–${detail.session.endTime}` : ''}`}</p>
      {detail.rows.length === 0 && <p className="text-sm text-navy-900/60">No exercises recorded.</p>}
      <div className="space-y-3">
        {detail.rows.map((r) => {
          const h = hists?.get(r.we.id);
          const pr = r.sets.some((s) => isWeightPR(s, h?.earlierSets ?? []));
          return (
            <div key={r.we.id} className="rounded-2xl bg-ocean-50 p-3">
              <div className="flex items-center gap-2"><MuscleIcon id={r.exercise.primaryMuscles[0] ?? 'fullbody'} size={30} /><p className="flex-1 font-extrabold">{r.exercise.name}</p>{pr && <Chip tone="ember"><Icon name="trophy" size={13} />PR</Chip>}</div>
              <ul className="mt-2 flex flex-wrap gap-1.5 text-sm">
                {r.sets.map((s) => (
                  <li key={s.id} className={`rounded-lg px-2 py-1 font-bold ${s.status === 'done' ? 'bg-white' : 'bg-gray-100 text-gray-500 line-through'}`}>
                    {s.weightKg != null ? `${fmt(weightToDisplay(s.weightKg, unit), 1)}${unit}` : ''}{s.reps != null ? ` × ${s.reps}` : ''}{s.durationSec ? ` ${s.durationSec}s` : ''}{s.distanceM ? ` ${fmt(s.distanceM / 1000, 2)}km` : ''}
                  </li>
                ))}
              </ul>
              {h?.previous && <p className="mt-1 text-xs text-navy-900/60">Previous ({formatDateShort(h.previous.date)}): {h.previous.topWeightKg != null ? `${fmtWeight(h.previous.topWeightKg, unit)} × ${h.previous.topReps ?? '–'}` : `${h.previous.topReps ?? '–'} reps`}</p>}
              {r.we.notes && <p className="mt-1 text-xs italic">{r.we.notes}</p>}
            </div>
          );
        })}
      </div>
      {detail.session.notes && <p className="mt-3 rounded-xl bg-ocean-50 p-3 text-sm">{detail.session.notes}</p>}
    </div>
  );
}

function WorkoutsTab({ onOpen, onNew }: { onOpen: (id: string) => void; onNew: () => void }) {
  const { today, profile } = useApp();
  const [limit, setLimit] = useState(15);
  const sessions = useLiveQuery(async () => alive(await db.workouts.toArray()).sort((a, b) => (b.date + (b.startTime ?? '') + b.createdAt).localeCompare(a.date + (a.startTime ?? '') + a.createdAt)), []);
  const details = useSessionDetails(sessions);
  if (!sessions || !details) return null;
  const active = sessions.filter((s) => s.status === 'in_progress');
  const shown = sessions.slice(0, limit);
  return (
    <div className="space-y-3">
      {active.map((s) => (
        <button key={s.id} type="button" onClick={() => onOpen(s.id)} className="flex w-full items-center gap-3 rounded-3xl bg-ember-500 p-4 text-left text-navy-950 shadow-card">
          <Icon name="play" size={26} /><span className="flex-1"><span className="block font-extrabold">Resume: {s.title}</span><span className="text-sm font-semibold">{formatDateShort(s.date)} · in progress</span></span><Icon name="chevron" />
        </button>
      ))}
      <Button block size="lg" icon="plus" onClick={onNew}>Start workout</Button>
      <Coverage sessions={sessions} details={details} today={today} />
      <SectionTitle>History</SectionTitle>
      {sessions.length === 0 && <EmptyState icon="gym" title="No workouts yet" hint="Start a workout, pick muscle groups and log your sets." />}
      <div className="space-y-2">
        {shown.map((s) => {
          const d = details.get(s.id);
          if (!d) return null;
          return (
            <RecordCard key={s.id} label={s.title} accent={MUSCLE_BY_ID[s.muscleGroups[0]]?.color ?? '#1769c9'} onEdit={() => onOpen(s.id)} onDelete={() => deleteSession(s.id)}
              front={(z) => (
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <MuscleStack ids={s.muscleGroups} size={z ? 52 : 38} />
                    <p className="text-sm font-bold text-navy-900/60">{formatDateShort(s.date)}</p>
                  </div>
                  <p className={`mt-2 font-extrabold ${z ? 'text-2xl' : 'text-lg'}`}>{s.title}</p>
                  <p className="text-sm text-navy-900/70">
                    {d.rows.length} exercises · {d.doneSets}/{d.setCount} sets{d.volume != null ? ` · ${fmt(weightToDisplay(d.volume, profile.weightUnit))} ${profile.weightUnit} volume` : ''}
                    {s.status === 'in_progress' && ' · in progress'}
                  </p>
                </div>
              )}
              back={<SessionBack detail={d} unit={profile.weightUnit} />} />
          );
        })}
      </div>
      {sessions.length > limit && <Button block variant="light" onClick={() => setLimit(limit + 15)}>Show more</Button>}
    </div>
  );
}

/* ---------- Exercises tab ---------- */
function ExerciseBack({ ex, unit }: { ex: Exercise; unit: 'kg' | 'lb' }) {
  const h = useExerciseHistory(ex);
  const pts = (h?.performances ?? []).filter((p) => p.topWeightKg != null).map((p) => ({ label: formatDateShort(p.date), value: round(weightToDisplay(p.topWeightKg!, unit), 1) }));
  const maxW = h?.earlierSets.filter((s) => s.status === 'done' && s.weightKg != null).reduce((m, s) => Math.max(m, s.weightKg!), 0);
  return (
    <div>
      <h3 className="mb-3 text-lg font-extrabold">{ex.name}</h3>
      <KeyValue rows={[
        ['Primary', ex.primaryMuscles.map((m) => MUSCLE_BY_ID[m].name).join(', ')],
        ['Secondary', ex.secondaryMuscles.map((m) => MUSCLE_BY_ID[m].name).join(', ') || '—'],
        ['Equipment', ex.equipment], ['Tracking', METHODS.find((m) => m.v === ex.trackingMethod)?.l ?? ex.trackingMethod],
        ['Heaviest weight', maxW ? fmtWeight(maxW, unit) : '—'], ['Sessions logged', String(h?.performances.length ?? 0)],
      ]} />
      {ex.instructions && <p className="mt-3 rounded-xl bg-ocean-50 p-3 text-sm">{ex.instructions}</p>}
      {pts.length >= 2 && <div className="mt-3"><p className="mb-1 text-sm font-bold">Top weight over time ({unit})</p><LineTrend data={pts} unit={unit} height={150} /></div>}
    </div>
  );
}

function ExercisesTab() {
  const { profile } = useApp();
  const exs = useLiveQuery(async () => alive(await db.exercises.toArray()).sort((a, b) => a.name.localeCompare(b.name)), []);
  const [q, setQ] = useState('');
  const [m, setM] = useState<MuscleId | 'all'>('all');
  const [editing, setEditing] = useState<Exercise | 'new' | null>(null);
  const list = (exs ?? []).filter((e) => (m === 'all' || e.primaryMuscles.includes(m) || e.secondaryMuscles.includes(m)) && (!q || `${e.name} ${e.equipment}`.toLowerCase().includes(q.toLowerCase())));
  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <input className="input" type="search" placeholder="Search exercises" aria-label="Search exercises" value={q} onChange={(e) => setQ(e.target.value)} />
        <Button icon="plus" onClick={() => setEditing('new')} aria-label="New exercise">New</Button>
      </div>
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 no-scrollbar">
        <button type="button" aria-pressed={m === 'all'} onClick={() => setM('all')} className={`min-h-[40px] shrink-0 rounded-full px-4 text-sm font-extrabold ${m === 'all' ? 'bg-ember-500 text-navy-950' : 'bg-white/15'}`}>All</button>
        {MUSCLES.map((x) => <button key={x.id} type="button" aria-pressed={m === x.id} onClick={() => setM(x.id)} className={`flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-full pl-1 pr-3 text-sm font-extrabold ${m === x.id ? 'bg-ember-500 text-navy-950' : 'bg-white/15'}`}><MuscleIcon id={x.id} size={30} />{x.name.split(' ')[0]}</button>)}
      </div>
      {exs?.length === 0 && <EmptyState icon="gym" title="Your exercise library is empty" hint="Create the exercises you use. They can be added to workouts and templates in one tap." action={<Button icon="plus" onClick={() => setEditing('new')}>Create exercise</Button>} />}
      {list.map((e) => (
        <RecordCard key={e.id} label={e.name} accent={MUSCLE_BY_ID[e.primaryMuscles[0]]?.color} onEdit={() => setEditing(e)}
          front={(z) => <div className="flex items-center gap-3"><MuscleIcon id={e.primaryMuscles[0] ?? 'fullbody'} size={z ? 64 : 46} /><div className="min-w-0"><p className={`truncate font-extrabold ${z ? 'text-xl' : ''}`}>{e.name}</p><p className="text-sm text-navy-900/60">{e.equipment} · {e.primaryMuscles.map((x) => MUSCLE_BY_ID[x].name.split(' ')[0]).join(', ')}</p></div></div>}
          back={<ExerciseBack ex={e} unit={profile.weightUnit} />} />
      ))}
      <ExerciseForm open={!!editing} onClose={() => setEditing(null)} exercise={editing && editing !== 'new' ? editing : undefined} />
    </div>
  );
}

/* ---------- Templates tab ---------- */
function TemplateForm({ open, onClose, tpl }: { open: boolean; onClose: () => void; tpl?: WorkoutTemplate }) {
  const { toast } = useUI();
  const exs = useLiveQuery(async () => alive(await db.exercises.toArray()), []);
  const map = new Map((exs ?? []).map((e) => [e.id, e]));
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const [groups, setGroups] = useState<MuscleId[]>([]);
  const [items, setItems] = useState<{ exerciseId: string; sets: number }[]>([]);
  const [picker, setPicker] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { if (open) { setName(tpl?.name ?? ''); setDesc(tpl?.description ?? ''); setGroups(tpl?.muscleGroups ?? []); setItems(tpl?.exercises ?? []); setErr(null); } }, [open, tpl]);
  const submit = async () => {
    if (!name.trim()) return setErr('Enter a template name');
    if (groups.length === 0) return setErr('Choose at least one muscle group');
    await save<WorkoutTemplate>('templates', { ...(tpl ?? {}), name: name.trim(), description: desc.trim() || undefined, muscleGroups: groups, exercises: items } as never);
    toast('Template saved'); onClose();
  };
  return (
    <>
      <Sheet open={open && !picker} onClose={onClose} title={tpl ? 'Edit template' : 'New template'} tall footer={<Button block onClick={submit}>Save template</Button>}>
        <TextInput label="Name" value={name} onChange={(e) => setName(e.target.value)} />
        <TextInput label="Description (optional)" value={desc} onChange={(e) => setDesc(e.target.value)} />
        <MusclePicker label="Muscle groups" value={groups} onChange={setGroups} />
        <p className="label">Exercises</p>
        <p className="hint mb-2">Templates store only the exercises and how many sets. No weights or reps are forced.</p>
        <ul className="mb-2 space-y-2">
          {items.map((it, i) => (
            <li key={i} className="flex items-center gap-2 rounded-2xl bg-ocean-50 p-2 pl-3">
              <span className="min-w-0 flex-1 truncate font-bold">{map.get(it.exerciseId)?.name ?? 'Removed exercise'}</span>
              <button type="button" className="h-9 w-9 rounded-lg bg-white font-extrabold" aria-label="Fewer sets" onClick={() => setItems(items.map((x, j) => (j === i ? { ...x, sets: Math.max(1, x.sets - 1) } : x)))}>−</button>
              <span className="w-12 text-center text-sm font-bold">{it.sets} sets</span>
              <button type="button" className="h-9 w-9 rounded-lg bg-white font-extrabold" aria-label="More sets" onClick={() => setItems(items.map((x, j) => (j === i ? { ...x, sets: Math.min(12, x.sets + 1) } : x)))}>+</button>
              <button type="button" aria-label="Remove exercise" className="p-2 text-bad-600" onClick={() => setItems(items.filter((_, j) => j !== i))}><Icon name="trash" size={18} /></button>
            </li>
          ))}
        </ul>
        <Button size="sm" variant="ghost" icon="plus" onClick={() => setPicker(true)}>Add exercise</Button>
        {err && <p className="err mt-2" role="alert">{err}</p>}
      </Sheet>
      <ExercisePicker open={picker} onClose={() => setPicker(false)} muscles={groups} onPick={(e) => { setItems((x) => [...x, { exerciseId: e.id, sets: 3 }]); setPicker(false); }} />
    </>
  );
}

function TemplatesTab({ onStart }: { onStart: (t: WorkoutTemplate) => void }) {
  const { toast, confirm } = useUI();
  const tpls = useLiveQuery(async () => alive(await db.templates.toArray()).sort((a, b) => (a.builtin === b.builtin ? a.name.localeCompare(b.name) : a.builtin ? -1 : 1)), []);
  const exs = useLiveQuery(async () => alive(await db.exercises.toArray()), []);
  const map = new Map((exs ?? []).map((e) => [e.id, e]));
  const [editing, setEditing] = useState<WorkoutTemplate | 'new' | null>(null);
  return (
    <div className="space-y-2">
      <div className="flex justify-end"><Button size="sm" icon="plus" onClick={() => setEditing('new')}>New template</Button></div>
      {tpls?.map((t) => (
        <Card key={t.id}>
          <div className="flex items-center justify-between gap-2">
            <MuscleStack ids={t.muscleGroups} size={36} />
            {t.builtin && <Chip tone="gray">Starter</Chip>}
          </div>
          <h3 className="mt-2 text-lg font-extrabold">{t.name}</h3>
          <p className="text-sm text-navy-900/60">{t.description ?? muscleTitle(t.muscleGroups)}</p>
          {t.exercises.length > 0 && <p className="mt-1 text-sm">{t.exercises.map((e) => `${map.get(e.exerciseId)?.name ?? 'Removed'} (${e.sets})`).join(' · ')}</p>}
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" icon="play" onClick={() => onStart(t)}>Start</Button>
            <Button size="sm" variant="ghost" icon="edit" onClick={() => setEditing(t)}>Edit</Button>
            <Button size="sm" variant="ghost" icon="copy" onClick={async () => { const { id: _i, createdAt: _c, updatedAt: _u, deletedAt: _d, builtin: _b, ...rest } = t; // eslint-disable-line @typescript-eslint/no-unused-vars
              await save<WorkoutTemplate>('templates', { ...rest, name: `${t.name} (copy)` } as never); toast('Template duplicated'); }}>Duplicate</Button>
            <Button size="sm" variant="ghost" icon="trash" aria-label={`Delete ${t.name}`} onClick={async () => { if (await confirm({ title: `Delete "${t.name}"?`, confirmLabel: 'Delete', danger: true })) await remove('templates', t.id); }} />
          </div>
        </Card>
      ))}
      <TemplateForm open={!!editing} onClose={() => setEditing(null)} tpl={editing && editing !== 'new' ? editing : undefined} />
    </div>
  );
}

/* ---------- Page ---------- */
export default function Gym() {
  const [params, setParams] = useSearchParams();
  const sessionId = params.get('session');
  const [tab, setTab] = useState<Tab>('workouts');
  const [newOpen, setNewOpen] = useState(false);
  const [tplStart, setTplStart] = useState<WorkoutTemplate | undefined>();

  useEffect(() => { if (params.get('add')) { setNewOpen(true); const p = new URLSearchParams(params); p.delete('add'); setParams(p, { replace: true }); } }, [params, setParams]);

  const open = (id: string) => setParams({ session: id });
  const exit = () => setParams({}, { replace: false });

  if (sessionId) return <SessionScreen sessionId={sessionId} onExit={exit} />;

  return (
    <div>
      <PageHeader title="Gym" />
      <div className="mb-3"><Segmented<Tab> label="Gym sections" value={tab} onChange={setTab} options={[{ value: 'workouts', label: 'Workouts' }, { value: 'exercises', label: 'Exercises' }, { value: 'templates', label: 'Templates' }]} /></div>
      {tab === 'workouts' && <WorkoutsTab onOpen={open} onNew={() => { setTplStart(undefined); setNewOpen(true); }} />}
      {tab === 'exercises' && <ExercisesTab />}
      {tab === 'templates' && <TemplatesTab onStart={(t) => { setTplStart(t); setNewOpen(true); }} />}
      <NewWorkout open={newOpen} onClose={() => setNewOpen(false)} initialTemplate={tplStart} onStarted={(id) => { setNewOpen(false); open(id); }} />
    </div>
  );
}

void TextArea; void addDays; void loadSessionDetails;
