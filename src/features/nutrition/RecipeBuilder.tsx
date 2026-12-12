import { useEffect, useMemo, useState } from 'react';
import { Button, Card, NumberInput, Sheet, TextArea, TextInput, useUI } from '../../components/ui';
import { Icon } from '../../components/Icon';
import { save } from '../../database/repo';
import type { FoodItem, Recipe, RecipeIngredient } from '../../types';
import { recipeNutrition } from '../../calculations/nutrition';
import { fmt } from '../../utils/format';
import { FoodPicker, useFoods } from './FoodPicker';
import { foodLabel, unitLabel } from './helpers';

export function RecipeSummary({ recipe, foods }: { recipe: Pick<Recipe, 'ingredients' | 'servings'>; foods: Map<string, FoodItem> }) {
  const r = useMemo(() => recipeNutrition(recipe, foods), [recipe, foods]);
  const cell = (label: string, v: number | null | undefined, u: string) => (
    <div className="rounded-xl bg-ocean-50 p-2 text-center">
      <p className="text-[11px] font-semibold text-navy-900/60">{label}</p>
      <p className="font-extrabold">{v == null ? <span className="text-xs text-navy-900/40">unknown</span> : `${fmt(v, label === 'kcal' ? 0 : 1)}${u}`}</p>
    </div>
  );
  return (
    <div>
      <p className="mb-1 text-sm font-bold">Per portion ({recipe.servings} {recipe.servings === 1 ? 'portion' : 'portions'} in total)</p>
      <div className="grid grid-cols-4 gap-2">
        {cell('kcal', r.perPortion.calories, '')}{cell('Protein', r.perPortion.protein, ' g')}{cell('Carbs', r.perPortion.carbs, ' g')}{cell('Fat', r.perPortion.fat, ' g')}
      </div>
      <p className="mb-1 mt-3 text-sm font-bold">Whole recipe</p>
      <div className="grid grid-cols-4 gap-2">
        {cell('kcal', r.total.unknown.calories ? null : r.total.calories, '')}{cell('Protein', r.total.unknown.protein ? null : r.total.protein, ' g')}
        {cell('Carbs', r.total.unknown.carbs ? null : r.total.carbs, ' g')}{cell('Fat', r.total.unknown.fat ? null : r.total.fat, ' g')}
      </div>
    </div>
  );
}

export function RecipeForm({ open, onClose, recipe }: { open: boolean; onClose: () => void; recipe?: Recipe }) {
  const { toast } = useUI();
  const foods = useFoods();
  const map = useMemo(() => new Map((foods ?? []).map((f) => [f.id, f])), [foods]);
  const [name, setName] = useState('');
  const [servings, setServings] = useState<number | null>(1);
  const [ings, setIngs] = useState<RecipeIngredient[]>([]);
  const [notes, setNotes] = useState('');
  const [picker, setPicker] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setName(recipe?.name ?? ''); setServings(recipe?.servings ?? 1); setIngs(recipe?.ingredients ?? []); setNotes(recipe?.notes ?? ''); setErr(null);
  }, [open, recipe]);

  const submit = async () => {
    if (!name.trim()) return setErr('Give the recipe a name');
    if (!servings || servings <= 0) return setErr('Number of portions must be above 0');
    if (ings.length === 0) return setErr('Add at least one ingredient');
    if (ings.some((i) => !(i.quantity > 0))) return setErr('Every ingredient needs a quantity above 0');
    await save<Recipe>('recipes', { ...(recipe ?? {}), name: name.trim(), servings, ingredients: ings, notes: notes.trim() || undefined } as never);
    toast('Recipe saved');
    onClose();
  };

  return (
    <>
      <Sheet open={open && !picker} onClose={onClose} title={recipe ? 'Edit recipe' : 'New recipe'} tall footer={<Button block onClick={submit}>Save recipe</Button>}>
        <TextInput label="Recipe name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Paneer bhurji wrap" />
        <NumberInput label="Number of portions" value={servings} onChange={setServings} step="1" min={0} />
        <p className="label">Ingredients</p>
        <ul className="mb-2 space-y-2">
          {ings.map((ing, i) => {
            const f = map.get(ing.foodItemId);
            return (
              <li key={i} className="flex items-center gap-2 rounded-2xl bg-ocean-50 p-2">
                <span className="min-w-0 flex-1 truncate pl-1 text-sm font-bold">{f ? foodLabel(f) : 'Removed food'}</span>
                <input aria-label={`Quantity of ${f?.name ?? 'ingredient'}`} className="input !min-h-[40px] !w-24 !px-3 !py-1" type="number" inputMode="decimal" min={0} value={ing.quantity || ''}
                  onChange={(e) => setIngs(ings.map((x, j) => (j === i ? { ...x, quantity: Number(e.target.value) } : x)))} />
                <span className="w-10 text-xs font-semibold text-navy-900/60">{unitLabel(ing.unit, ing.quantity)}</span>
                <button type="button" aria-label="Remove ingredient" className="p-2 text-bad-600" onClick={() => setIngs(ings.filter((_, j) => j !== i))}><Icon name="trash" size={18} /></button>
              </li>
            );
          })}
        </ul>
        <Button variant="ghost" icon="plus" size="sm" onClick={() => setPicker(true)}>Add ingredient</Button>
        {ings.length > 0 && <Card className="mt-4 !bg-white !p-3 border-2 border-ocean-100 !shadow-none"><RecipeSummary recipe={{ ingredients: ings, servings: servings ?? 1 }} foods={map} /></Card>}
        <div className="mt-3"><TextArea label="Notes (optional)" value={notes} onChange={(e) => setNotes(e.target.value)} /></div>
        {err && <p className="err" role="alert">{err}</p>}
      </Sheet>
      <FoodPicker open={picker} onClose={() => setPicker(false)} onPick={(f) => { setIngs((x) => [...x, { foodItemId: f.id, quantity: f.refQuantity, unit: f.refUnit }]); setPicker(false); }} />
    </>
  );
}
