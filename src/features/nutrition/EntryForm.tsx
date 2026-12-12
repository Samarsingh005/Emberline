import { useEffect, useState } from 'react';
import { Button, Chip, NumberInput, SelectInput, Segmented, Sheet, TextArea, TextInput, useUI } from '../../components/ui';
import { Icon } from '../../components/Icon';
import { ImagePicker } from '../../components/ImagePicker';
import { save } from '../../database/repo';
import type { FoodEntry, FoodItem, ISODate, MealType, NutrientSet, Rating, Recipe } from '../../types';
import { NUTRIENT_KEYS, scaleNutrients, validateQuantity } from '../../calculations/nutrition';
import { isValidDate, nowTime } from '../../utils/date';
import { fmt } from '../../utils/format';
import { deleteImages } from '../../services/images';
import { MEALS, foodLabel, mealForTime, unitLabel } from './helpers';
import { FoodPicker } from './FoodPicker';

export type EntrySource =
  | { kind: 'food'; food: FoodItem }
  | { kind: 'recipe'; recipe: Recipe; perPortion: NutrientSet };

const RATINGS: { v: Rating | ''; l: string; icon?: 'check' | 'minus' | 'x' }[] = [
  { v: '', l: 'None' }, { v: 'good', l: 'Good', icon: 'check' }, { v: 'okay', l: 'Okay', icon: 'minus' }, { v: 'bad', l: 'Bad', icon: 'x' },
];

function Preview({ n }: { n: NutrientSet }) {
  const rows: [string, number | null | undefined, string, number][] = [
    ['Calories', n.calories, 'kcal', 0], ['Protein', n.protein, 'g', 1], ['Carbs', n.carbs, 'g', 1], ['Fat', n.fat, 'g', 1],
  ];
  return (
    <div className="mb-3 grid grid-cols-4 gap-2 rounded-2xl bg-ocean-50 p-3 text-center" aria-live="polite">
      {rows.map(([l, v, u, dp]) => (
        <div key={l}>
          <p className="text-[11px] font-semibold text-navy-900/60">{l}</p>
          <p className="font-extrabold">{v == null ? <span className="text-sm text-navy-900/40">unknown</span> : <>{fmt(v, dp)}<span className="text-xs font-semibold text-navy-900/50"> {u}</span></>}</p>
        </div>
      ))}
    </div>
  );
}

export function EntryForm({ open, onClose, date, entry, source: initialSource }: { open: boolean; onClose: () => void; date: ISODate; entry?: FoodEntry; source?: EntrySource }) {
  const { toast } = useUI();
  const [source, setSource] = useState<EntrySource | undefined>(initialSource);
  const [picker, setPicker] = useState(false);
  const [qty, setQty] = useState<number | null>(null);
  const [time, setTime] = useState(nowTime());
  const [day, setDay] = useState(date);
  const [meal, setMeal] = useState<MealType>('lunch');
  const [rating, setRating] = useState<Rating | ''>('');
  const [worth, setWorth] = useState<'' | 'yes' | 'no'>('');
  const [notes, setNotes] = useState('');
  const [images, setImages] = useState<string[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [original, setOriginal] = useState<string[]>([]);

  useEffect(() => {
    if (!open) return;
    setErr(null);
    setSource(initialSource);
    setDay(entry?.date ?? date);
    if (entry) {
      setQty(entry.quantity); setTime(entry.time); setMeal(entry.mealType); setRating(entry.rating ?? '');
      setWorth(entry.worthIt === undefined ? '' : entry.worthIt ? 'yes' : 'no'); setNotes(entry.notes ?? ''); setImages(entry.imageIds ?? []); setOriginal(entry.imageIds ?? []);
    } else {
      const t = nowTime();
      setTime(t); setMeal(mealForTime(t)); setRating(''); setWorth(''); setNotes(''); setImages([]); setOriginal([]);
      setQty(initialSource?.kind === 'food' ? initialSource.food.refQuantity : initialSource?.kind === 'recipe' ? 1 : null);
      if (!initialSource) setPicker(true); // straight to food search for a new entry
    }
  }, [open, entry, initialSource, date]);

  const unit = entry ? entry.unit : source?.kind === 'food' ? source.food.refUnit : 'portion';
  const name = entry ? entry.name : source?.kind === 'food' ? foodLabel(source.food) : source?.kind === 'recipe' ? source.recipe.name : '';

  // Live nutrition preview, calculated from the reference data (new) or scaled from the saved snapshot (edit).
  let nutrients: NutrientSet = {};
  const valid = !validateQuantity(qty);
  if (valid && qty) {
    try {
      if (entry) {
        const k = qty / entry.quantity;
        for (const key of NUTRIENT_KEYS) nutrients[key] = entry[key] == null ? null : (entry[key] as number) * k;
      } else if (source?.kind === 'food') nutrients = scaleNutrients(source.food, qty, source.food.refUnit);
      else if (source?.kind === 'recipe') for (const key of NUTRIENT_KEYS) { const v = source.perPortion[key]; nutrients[key] = v == null ? null : v * qty; }
    } catch { nutrients = {}; }
  }

  const close = async () => {
    const added = images.filter((i) => !original.includes(i));
    if (added.length) await deleteImages(added);
    onClose();
  };

  const submit = async () => {
    const qe = validateQuantity(qty);
    if (qe) return setErr(qe);
    if (!name) return setErr('Choose a food first');
    if (!isValidDate(day)) return setErr('Choose a valid date');
    if (!/^\d{2}:\d{2}$/.test(time)) return setErr('Choose a valid time');
    const removed = original.filter((i) => !images.includes(i));
    await save<FoodEntry>('foodEntries', {
      ...(entry ?? {}),
      foodItemId: entry?.foodItemId ?? (source?.kind === 'food' ? source.food.id : undefined),
      recipeId: entry?.recipeId ?? (source?.kind === 'recipe' ? source.recipe.id : undefined),
      name, date: day, time, mealType: meal, quantity: qty!, unit: unit as FoodEntry['unit'],
      ...nutrients,
      rating: rating || undefined, worthIt: worth === '' ? undefined : worth === 'yes', notes: notes.trim() || undefined,
      imageIds: images.length ? images : undefined,
    } as never);
    if (removed.length) await deleteImages(removed);
    toast(entry ? 'Entry updated' : 'Food logged');
    onClose();
  };

  return (
    <>
      <Sheet open={open && !picker} onClose={close} title={entry ? 'Edit food entry' : 'Log food'} tall
        footer={<Button block onClick={submit} disabled={!name}>{entry ? 'Save changes' : 'Save entry'}</Button>}>
        <div className="mb-3 flex items-center justify-between gap-3 rounded-2xl bg-ocean-50 p-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-navy-900/60">Food</p>
            <p className="truncate font-extrabold">{name || 'Nothing selected'}</p>
          </div>
          {!entry && <Button size="sm" variant="secondary" icon="search" onClick={() => setPicker(true)}>{name ? 'Change' : 'Choose'}</Button>}
        </div>
        {(name) && (
          <>
            <NumberInput label={`Quantity (${unitLabel(unit, 2)})`} unit={unit === 'portion' ? 'portions' : unit === 'piece' ? 'pcs' : unit} value={qty} onChange={setQty} error={err && !valid ? err : null} step={unit === 'g' || unit === 'ml' ? '5' : '0.5'} min={0} />
            <Preview n={nutrients} />
          </>
        )}
        <SelectInput label="Meal" value={meal} onChange={(e) => setMeal(e.target.value as MealType)}>
          {MEALS.map((m) => <option key={m.v} value={m.v}>{m.l}</option>)}
        </SelectInput>
        <div className="grid grid-cols-2 gap-3">
          <TextInput label="Date" type="date" value={day} onChange={(e) => setDay(e.target.value)} />
          <TextInput label="Time" type="time" value={time} onChange={(e) => { setTime(e.target.value); if (!entry) setMeal(mealForTime(e.target.value)); }} />
        </div>
        <span className="label">How was it? (optional)</span>
        <div className="mb-3 flex gap-1 rounded-2xl bg-ocean-100 p-1" role="radiogroup" aria-label="Rating">
          {RATINGS.map((r) => (
            <button key={r.v} type="button" role="radio" aria-checked={rating === r.v} onClick={() => setRating(r.v)}
              className={`flex min-h-[40px] flex-1 items-center justify-center gap-1 rounded-xl text-sm font-bold ${rating === r.v ? 'bg-white shadow-soft' : 'text-navy-800/70'}`}>
              {r.icon && <Icon name={r.icon} size={14} strokeWidth={3} />}{r.l}
            </button>
          ))}
        </div>
        <div className="mb-3"><span className="label">Worth it?</span>
          <Segmented label="Worth it" value={worth} onChange={setWorth} options={[{ value: '', label: 'Not set' }, { value: 'yes', label: 'Worth it' }, { value: 'no', label: 'Not worth it' }]} /></div>
        <TextArea label="Notes (optional)" value={notes} onChange={(e) => setNotes(e.target.value)} />
        <ImagePicker ids={images} onChange={setImages} />
        <p className="hint"><Chip tone="gray">Note</Chip> Photos are only for reference and never change nutrition values.</p>
        {err && valid && <p className="err mt-2" role="alert">{err}</p>}
      </Sheet>
      <FoodPicker open={picker} onClose={() => { setPicker(false); if (!source && !entry) onClose(); }} onPick={(f) => { setSource({ kind: 'food', food: f }); setQty(f.refQuantity); setPicker(false); }} />
    </>
  );
}
