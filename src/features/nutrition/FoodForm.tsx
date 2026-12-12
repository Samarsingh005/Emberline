import { useEffect, useState } from 'react';
import { Button, NumberInput, SelectInput, Sheet, TextArea, TextInput, Toggle, useUI } from '../../components/ui';
import { remove, save } from '../../database/repo';
import type { FoodItem, FoodUnit, PrepState } from '../../types';
import { FOOD_CATEGORIES } from '../../database/seedFoods';

type Draft = {
  name: string; category: string; prep: PrepState; variant: string; refQuantity: number | null; refUnit: FoodUnit;
  calories: number | null; protein: number | null; carbs: number | null; fat: number | null; fibre: number | null; sugar: number | null;
  brand: string; description: string;
};

const blank = (): Draft => ({
  name: '', category: 'Custom', prep: 'ready', variant: '', refQuantity: 100, refUnit: 'g',
  calories: null, protein: null, carbs: null, fat: null, fibre: null, sugar: null, brand: '', description: '',
});

const fromFood = (f: FoodItem): Draft => ({
  name: f.name, category: f.category, prep: f.prep, variant: f.variant ?? '', refQuantity: f.refQuantity, refUnit: f.refUnit,
  calories: f.calories ?? null, protein: f.protein ?? null, carbs: f.carbs ?? null, fat: f.fat ?? null, fibre: f.fibre ?? null, sugar: f.sugar ?? null,
  brand: f.brand ?? '', description: f.description ?? '',
});

/** Create or edit a food. Editing changes FUTURE entries only; past entries keep their saved values. */
export function FoodForm({ open, onClose, food, onSaved }: { open: boolean; onClose: () => void; food?: FoodItem; onSaved?: (f: FoodItem) => void }) {
  const { toast, confirm } = useUI();
  const [fav, setFav] = useState(false);
  const [d, setD] = useState<Draft>(blank());
  const [err, setErr] = useState<Record<string, string>>({});
  useEffect(() => { if (open) { setD(food ? fromFood(food) : blank()); setFav(!!food?.favourite); setErr({}); } }, [open, food]);
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((x) => ({ ...x, [k]: v }));

  const submit = async () => {
    const e: Record<string, string> = {};
    if (!d.name.trim()) e.name = 'Enter a name';
    if (d.refQuantity === null || !(d.refQuantity > 0)) e.ref = 'Reference amount must be above 0';
    for (const k of ['calories', 'protein', 'carbs', 'fat', 'fibre', 'sugar'] as const) {
      const v = d[k];
      if (v !== null && (v < 0 || v > 10000)) e[k] = 'Must be between 0 and 10,000';
    }
    // Macro sanity check: grams of macros cannot exceed the reference mass for g/ml foods.
    if (d.refUnit !== 'piece' && d.refQuantity && ((d.protein ?? 0) + (d.carbs ?? 0) + (d.fat ?? 0)) > d.refQuantity * 1.02) e.macro = 'Protein + carbs + fat exceeds the reference amount. Please check the numbers.';
    setErr(e);
    if (Object.keys(e).length) return;
    const wasBuiltin = food?.source === 'builtin';
    const saved = await save<FoodItem>('foods', {
      ...(food ?? {}),
      name: d.name.trim(), category: d.category, prep: d.prep, variant: d.variant.trim() || undefined,
      refQuantity: d.refQuantity!, refUnit: d.refUnit,
      calories: d.calories, protein: d.protein, carbs: d.carbs, fat: d.fat, fibre: d.fibre, sugar: d.sugar,
      brand: d.brand.trim() || undefined, description: d.description.trim() || undefined, favourite: fav,
      source: food?.source ?? 'custom',
      reliability: food ? (wasBuiltin || food.reliability === 'approximate' ? 'user' : food.reliability) : 'user',
    } as never);
    toast(food ? 'Food updated. Past entries are unchanged.' : 'Food saved');
    onSaved?.(saved);
    onClose();
  };

  const refUnitLabel = d.refUnit === 'piece' ? 'piece(s)' : d.refUnit;
  return (
    <Sheet open={open} onClose={onClose} title={food ? 'Edit food' : 'New food'} tall footer={<Button block onClick={submit}>{food ? 'Save changes' : 'Save food'}</Button>}>
      <TextInput label="Name" value={d.name} error={err.name} onChange={(e) => set('name', e.target.value)} placeholder="e.g. Paneer" />
      <TextInput label="Variant (optional)" value={d.variant} onChange={(e) => set('variant', e.target.value)} placeholder="e.g. low fat" hint="Use variants for differences like full fat vs low fat." />
      <div className="grid grid-cols-2 gap-3">
        <SelectInput label="Category" value={d.category} onChange={(e) => set('category', e.target.value)}>
          {[...new Set([...FOOD_CATEGORIES, d.category])].map((c) => <option key={c}>{c}</option>)}
        </SelectInput>
        <SelectInput label="State" value={d.prep} onChange={(e) => set('prep', e.target.value as PrepState)}>
          {(['ready', 'raw', 'cooked', 'dry', 'prepared', 'packaged'] as PrepState[]).map((p) => <option key={p} value={p}>{p === 'ready' ? 'ready to eat' : p}</option>)}
        </SelectInput>
      </div>
      <p className="hint -mt-2 mb-3">Raw and cooked versions have different nutrition, so keep them as separate foods.</p>
      <div className="grid grid-cols-2 gap-3">
        <NumberInput label="Values given per" value={d.refQuantity} error={err.ref} onChange={(v) => set('refQuantity', v)} />
        <SelectInput label="Unit" value={d.refUnit} onChange={(e) => set('refUnit', e.target.value as FoodUnit)}>
          <option value="g">grams (g)</option><option value="ml">millilitres (ml)</option><option value="piece">piece</option>
        </SelectInput>
      </div>
      <p className="mb-2 text-sm font-bold text-navy-800">Nutrition per {d.refQuantity ?? '…'} {refUnitLabel}</p>
      <p className="hint mb-2">Leave a field blank if you don't know it. Unknown stays unknown and is never counted as zero.</p>
      <div className="grid grid-cols-2 gap-x-3">
        <NumberInput label="Calories" unit="kcal" value={d.calories} error={err.calories} onChange={(v) => set('calories', v)} />
        <NumberInput label="Protein" unit="g" value={d.protein} error={err.protein} onChange={(v) => set('protein', v)} />
        <NumberInput label="Carbs" unit="g" value={d.carbs} error={err.carbs} onChange={(v) => set('carbs', v)} />
        <NumberInput label="Fat" unit="g" value={d.fat} error={err.fat} onChange={(v) => set('fat', v)} />
        <NumberInput label="Fibre" unit="g" value={d.fibre} onChange={(v) => set('fibre', v)} />
        <NumberInput label="Sugar" unit="g" value={d.sugar} onChange={(v) => set('sugar', v)} />
      </div>
      {err.macro && <p className="err mb-2" role="alert">{err.macro}</p>}
      <TextInput label="Brand (optional)" value={d.brand} onChange={(e) => set('brand', e.target.value)} />
      <TextArea label="Description (optional)" value={d.description} onChange={(e) => set('description', e.target.value)} />
      <Toggle label="Favourite" hint="Favourites appear first in search" checked={fav} onChange={setFav} />
      {food && (
        <Button variant="danger" block icon="trash" onClick={async () => {
          if (await confirm({ title: `Delete "${food.name}"?`, message: 'It is removed from your food list. Past entries that used it keep their saved values.', confirmLabel: 'Delete', danger: true })) {
            await remove('foods', food.id); toast('Food deleted'); onClose();
          }
        }}>Delete food</Button>
      )}
    </Sheet>
  );
}
