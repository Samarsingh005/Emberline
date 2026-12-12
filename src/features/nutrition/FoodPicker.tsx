import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Button, Chip, Sheet } from '../../components/ui';
import { Icon } from '../../components/Icon';
import { db } from '../../database/db';
import { alive } from '../../database/repo';
import type { FoodItem } from '../../types';
import { fmt, cx } from '../../utils/format';
import { foodLabel, prepLabel, reliabilityText } from './helpers';
import { FOOD_CATEGORIES } from '../../database/seedFoods';
import { FoodForm } from './FoodForm';

export function useFoods(): FoodItem[] | undefined {
  return useLiveQuery(async () => alive(await db.foods.toArray()), []);
}

/** Frequently used foods first, then favourites, then alphabetical. */
function useRecentIds(): Map<string, number> | undefined {
  return useLiveQuery(async () => {
    const recent = await db.foodEntries.orderBy('updatedAt').reverse().filter((e) => !e.deletedAt).limit(120).toArray();
    const m = new Map<string, number>();
    for (const e of recent) if (e.foodItemId) m.set(e.foodItemId, (m.get(e.foodItemId) ?? 0) + 1);
    return m;
  }, []);
}

export function FoodList({ foods, onPick, onEdit, query }: { foods: FoodItem[]; onPick?: (f: FoodItem) => void; onEdit?: (f: FoodItem) => void; query: string }) {
  if (foods.length === 0) return <p className="py-6 text-center text-sm text-navy-900/60">{query ? `No foods match "${query}".` : 'No foods yet.'}</p>;
  return (
    <ul className="divide-y divide-ocean-100">
      {foods.map((f) => {
        const r = reliabilityText(f);
        return (
          <li key={f.id}>
            <button type="button" onClick={() => (onPick ?? onEdit)?.(f)} className="flex min-h-[60px] w-full items-center gap-3 py-2 text-left">
              <span className="min-w-0 flex-1">
                <span className="block truncate font-bold">{foodLabel(f)}{prepLabel(f.prep) && <span className="font-semibold text-navy-900/50"> · {prepLabel(f.prep)}</span>}</span>
                <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-navy-900/60">
                  <span>{f.calories != null ? `${fmt(f.calories)} kcal` : 'kcal unknown'} · {f.protein != null ? `${fmt(f.protein, 1)} g protein` : 'protein unknown'} per {f.refQuantity === 1 ? '1' : f.refQuantity} {f.refUnit === 'piece' ? (f.refQuantity === 1 ? 'piece' : 'pieces') : f.refUnit}</span>
                  <Chip tone={r.tone} className="!px-2 !py-0.5 !text-[10px]">{r.label}</Chip>
                </span>
              </span>
              <Icon name="chevron" size={18} className="text-navy-900/30" />
            </button>
          </li>
        );
      })}
    </ul>
  );
}

export function useFilteredFoods(query: string, category: string) {
  const foods = useFoods();
  const recent = useRecentIds();
  return useMemo(() => {
    if (!foods) return [];
    const q = query.trim().toLowerCase();
    const terms = q.split(/\s+/).filter(Boolean);
    return foods
      .filter((f) => (category === 'All' || f.category === category) && terms.every((t) => `${f.name} ${f.variant ?? ''} ${f.category} ${f.brand ?? ''} ${f.prep}`.toLowerCase().includes(t)))
      .sort((a, b) => {
        const ra = recent?.get(a.id) ?? 0, rb = recent?.get(b.id) ?? 0;
        if (!q && ra !== rb) return rb - ra;
        if (!q && !!a.favourite !== !!b.favourite) return a.favourite ? -1 : 1;
        const sa = q && a.name.toLowerCase().startsWith(q) ? 0 : 1, sb = q && b.name.toLowerCase().startsWith(q) ? 0 : 1;
        return sa - sb || a.name.localeCompare(b.name) || (a.variant ?? '').localeCompare(b.variant ?? '');
      });
  }, [foods, recent, query, category]);
}

export function SearchBox({ value, onChange, placeholder = 'Search foods' }: { value: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <div className="relative mb-2">
      <Icon name="search" size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-navy-900/40" />
      <input className="input !pl-11" type="search" aria-label={placeholder} placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

export function CategoryChips({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="-mx-5 mb-2 flex gap-2 overflow-x-auto px-5 no-scrollbar">
      {['All', ...FOOD_CATEGORIES].map((c) => (
        <button key={c} type="button" aria-pressed={value === c} onClick={() => onChange(c)}
          className={cx('min-h-[36px] shrink-0 rounded-full px-3 text-xs font-extrabold', value === c ? 'bg-ocean-600 text-white' : 'bg-ocean-100 text-navy-800')}>{c}</button>
      ))}
    </div>
  );
}

export function FoodPicker({ open, onClose, onPick }: { open: boolean; onClose: () => void; onPick: (f: FoodItem) => void }) {
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('All');
  const [creating, setCreating] = useState(false);
  const list = useFilteredFoods(q, cat);
  return (
    <>
      <Sheet open={open} onClose={onClose} title="Choose a food" tall footer={<Button block variant="ghost" icon="plus" onClick={() => setCreating(true)}>Create a custom food</Button>}>
        <SearchBox value={q} onChange={setQ} />
        <CategoryChips value={cat} onChange={setCat} />
        <FoodList foods={list.slice(0, 80)} query={q} onPick={(f) => { onPick(f); setQ(''); }} />
        {list.length > 80 && <p className="py-2 text-center text-xs text-navy-900/50">Showing 80 of {list.length}. Type to narrow the list.</p>}
      </Sheet>
      <FoodForm open={creating} onClose={() => setCreating(false)} onSaved={(f) => { setCreating(false); onPick(f); }} />
    </>
  );
}
