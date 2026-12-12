import { useEffect, useState } from 'react';
import { Button, SelectInput, Sheet, TextArea, TextInput, Toggle, useUI } from '../../components/ui';
import { remove, save } from '../../database/repo';
import type { Exercise, MuscleId, TrackingMethod } from '../../types';
import { MUSCLES, MuscleIcon } from './muscles';

export const EQUIPMENT = ['Barbell', 'Dumbbell', 'Cable', 'Machine', 'Bodyweight', 'Kettlebell', 'Resistance band', 'Smith machine', 'Other'];
export const METHODS: { v: TrackingMethod; l: string; hint: string }[] = [
  { v: 'weighted', l: 'Weighted', hint: 'Reps and weight' },
  { v: 'bodyweight', l: 'Bodyweight', hint: 'Reps (extra weight optional)' },
  { v: 'assisted', l: 'Assisted', hint: 'Reps and assistance weight' },
  { v: 'timed', l: 'Timed', hint: 'Duration' },
  { v: 'distance', l: 'Distance', hint: 'Distance and optional time' },
];

export function MusclePicker({ label, value, onChange, exclude = [] }: { label: string; value: MuscleId[]; onChange: (v: MuscleId[]) => void; exclude?: MuscleId[] }) {
  return (
    <div className="mb-3">
      <span className="label">{label}</span>
      <div className="grid grid-cols-3 gap-2">
        {MUSCLES.filter((m) => !exclude.includes(m.id)).map((m) => {
          const on = value.includes(m.id);
          return (
            <button key={m.id} type="button" aria-pressed={on} onClick={() => onChange(on ? value.filter((x) => x !== m.id) : [...value, m.id])}
              className="flex min-h-[72px] flex-col items-center justify-center gap-1 rounded-2xl border-2 px-1 py-2 text-xs font-extrabold transition"
              style={{ borderColor: on ? m.color : 'transparent', background: on ? m.tint : '#f2f8fe', color: '#0b2a5b' }}>
              <MuscleIcon id={m.id} size={36} plain />
              {on && <span aria-hidden>✓ </span>}{m.name}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function ExerciseForm({ open, onClose, exercise, defaultMuscles, onSaved }: { open: boolean; onClose: () => void; exercise?: Exercise; defaultMuscles?: MuscleId[]; onSaved?: (e: Exercise) => void }) {
  const { toast, confirm } = useUI();
  const [name, setName] = useState('');
  const [primary, setPrimary] = useState<MuscleId[]>([]);
  const [secondary, setSecondary] = useState<MuscleId[]>([]);
  const [equipment, setEquipment] = useState('Barbell');
  const [method, setMethod] = useState<TrackingMethod>('weighted');
  const [uni, setUni] = useState(false);
  const [instr, setInstr] = useState('');
  const [group, setGroup] = useState('');
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setName(exercise?.name ?? ''); setPrimary(exercise?.primaryMuscles ?? defaultMuscles ?? []); setSecondary(exercise?.secondaryMuscles ?? []);
    setEquipment(exercise?.equipment || 'Barbell'); setMethod(exercise?.trackingMethod ?? 'weighted'); setUni(!!exercise?.unilateral);
    setInstr(exercise?.instructions ?? ''); setGroup(exercise?.equivalenceKey ?? ''); setErr(null);
  }, [open, exercise, defaultMuscles]);

  const submit = async () => {
    if (!name.trim()) return setErr('Enter an exercise name');
    if (primary.length === 0) return setErr('Choose at least one primary muscle group');
    const saved = await save<Exercise>('exercises', {
      ...(exercise ?? {}), name: name.trim(), primaryMuscles: primary, secondaryMuscles: secondary.filter((m) => !primary.includes(m)),
      equipment, trackingMethod: method, unilateral: uni || undefined, instructions: instr.trim() || undefined, equivalenceKey: group.trim().toLowerCase() || undefined,
    } as never);
    toast(exercise ? 'Exercise updated' : 'Exercise created');
    onSaved?.(saved);
    onClose();
  };

  return (
    <Sheet open={open} onClose={onClose} title={exercise ? 'Edit exercise' : 'New exercise'} tall footer={<Button block onClick={submit}>{exercise ? 'Save changes' : 'Save exercise'}</Button>}>
      <TextInput label="Name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Incline Dumbbell Press" />
      <MusclePicker label="Primary muscles" value={primary} onChange={setPrimary} />
      <MusclePicker label="Secondary muscles (optional)" value={secondary} onChange={setSecondary} exclude={primary} />
      <SelectInput label="Equipment" value={equipment} onChange={(e) => setEquipment(e.target.value)}>{EQUIPMENT.map((x) => <option key={x}>{x}</option>)}</SelectInput>
      <SelectInput label="Tracking method" value={method} onChange={(e) => setMethod(e.target.value as TrackingMethod)}>{METHODS.map((m) => <option key={m.v} value={m.v}>{m.l}: {m.hint}</option>)}</SelectInput>
      <Toggle label="One side at a time" hint="Unilateral: log each set per side" checked={uni} onChange={setUni} />
      <TextInput label="Comparison group (optional)" value={group} onChange={(e) => setGroup(e.target.value)} hint="Exercises sharing a group name are compared with each other. Leave blank to compare only this exercise with itself, e.g. barbell and dumbbell bench stay separate." />
      <TextArea label="Instructions (optional)" value={instr} onChange={(e) => setInstr(e.target.value)} />
      {err && <p className="err mb-2" role="alert">{err}</p>}
      {exercise && (
        <Button variant="danger" block icon="trash" onClick={async () => {
          if (await confirm({ title: `Delete "${exercise.name}"?`, message: 'It is removed from your library. Past workouts keep their records.', confirmLabel: 'Delete', danger: true })) { await remove('exercises', exercise.id); toast('Exercise deleted'); onClose(); }
        }}>Delete exercise</Button>
      )}
    </Sheet>
  );
}
