import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useSearchParams } from 'react-router-dom';
import { Button, Card, EmptyState, KeyValue, PageHeader, ProgressBar, RecordCard, Segmented, SectionTitle, Chip } from '../../components/ui';
import { Icon } from '../../components/Icon';
import { Thumb, FullImage } from '../../components/ImagePicker';
import { useApp } from '../../app/AppContext';
import { useDayRecords, useGoalsFor } from '../../hooks/useData';
import { db } from '../../database/db';
import { alive, remove, save } from '../../database/repo';
import type { FoodEntry, FoodItem, HydrationEntry, ISODate, Recipe } from '../../types';
import { addDays, formatDateLong, formatTime12, formatDateShort, nowTime } from '../../utils/date';
import { fmt, fmtMl } from '../../utils/format';
import { deleteImages } from '../../services/images';
import { recipeNutrition } from '../../calculations/nutrition';
import { MEALS, entryRefAmount, unitLabel } from './helpers';
import { EntryForm, type EntrySource } from './EntryForm';
import { CategoryChips, FoodList, SearchBox, useFilteredFoods, useFoods } from './FoodPicker';
import { FoodForm } from './FoodForm';
import { RecipeForm, RecipeSummary } from './RecipeBuilder';
import { WaterSheet } from '../dashboard/quickSheets';

type Tab = 'log' | 'foods' | 'recipes';

const ratingText = { good: 'Good', okay: 'Okay', bad: 'Bad' } as const;

function EntryCard({ e, onEdit, onDuplicate }: { e: FoodEntry; onEdit: () => void; onDuplicate: () => void }) {
  const img = e.imageIds?.[0];
  return (
    <RecordCard label={e.name} accent="#f26a14" onEdit={onEdit}
      onDelete={async () => { await remove('foodEntries', e.id); await deleteImages(e.imageIds); }}
      actions={(close) => <Button size="sm" variant="ghost" icon="copy" onClick={() => { close(); onDuplicate(); }}>Duplicate to today</Button>}
      front={(z) => (
        <div className="flex items-center gap-3">
          {img && <Thumb id={img} size={z ? 88 : 52} />}
          <div className="min-w-0 flex-1">
            <p className={`truncate font-extrabold ${z ? 'text-xl' : ''}`}>{e.name}</p>
            <p className="text-sm text-navy-900/60">{entryRefAmount(e)} · {formatTime12(e.time)}</p>
            {z && <Chip tone="blue" className="mt-2">{MEALS.find((m) => m.v === e.mealType)?.l}</Chip>}
          </div>
          <div className="text-right">
            <p className={`font-extrabold ${z ? 'text-3xl' : 'text-lg'}`}>{e.calories == null ? '—' : fmt(e.calories)}</p>
            <p className="text-xs font-semibold text-navy-900/60">kcal</p>
          </div>
        </div>
      )}
      back={(
        <div>
          <h3 className="mb-3 text-lg font-extrabold">{e.name}</h3>
          {e.imageIds?.length ? <div className="mb-3 space-y-2">{e.imageIds.map((i) => <FullImage key={i} id={i} />)}</div> : null}
          <KeyValue rows={[
            ['Quantity', entryRefAmount(e)], ['Calories', e.calories == null ? 'unknown' : `${fmt(e.calories)} kcal`],
            ['Protein', e.protein == null ? 'unknown' : `${fmt(e.protein, 1)} g`], ['Carbohydrates', e.carbs == null ? 'unknown' : `${fmt(e.carbs, 1)} g`],
            ['Fat', e.fat == null ? 'unknown' : `${fmt(e.fat, 1)} g`],
            ...(e.fibre != null ? [['Fibre', `${fmt(e.fibre, 1)} g`] as [string, string]] : []),
            ...(e.sugar != null ? [['Sugar', `${fmt(e.sugar, 1)} g`] as [string, string]] : []),
            ['Meal', `${MEALS.find((m) => m.v === e.mealType)?.l} · ${formatTime12(e.time)}`],
            ['Rating', e.rating ? ratingText[e.rating] : 'Not rated'],
            ...(e.worthIt !== undefined ? [['Worth it?', e.worthIt ? 'Yes' : 'No'] as [string, string]] : []),
          ]} />
          {e.notes && <p className="mt-3 rounded-xl bg-ocean-50 p-3 text-sm">{e.notes}</p>}
        </div>
      )} />
  );
}

function DayNav({ date, today, setDate }: { date: ISODate; today: ISODate; setDate: (d: ISODate) => void }) {
  return (
    <div className="mb-3 flex items-center gap-2">
      <Button variant="light" aria-label="Previous day" onClick={() => setDate(addDays(date, -1))}><Icon name="chevronleft" /></Button>
      <label className="relative flex-1">
        <span className="sr-only">Choose date</span>
        <input type="date" value={date} max={today} onChange={(e) => e.target.value && setDate(e.target.value)} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
        <span className="flex min-h-[48px] items-center justify-center rounded-2xl bg-white/15 px-3 text-center font-extrabold">{date === today ? 'Today · ' : ''}{formatDateLong(date)}</span>
      </label>
      <Button variant="light" aria-label="Next day" disabled={date >= today} onClick={() => setDate(addDays(date, 1))}><Icon name="chevron" /></Button>
    </div>
  );
}

function LogTab({ date, today, setDate }: { date: ISODate; today: ISODate; setDate: (d: ISODate) => void }) {
  const rec = useDayRecords(date);
  const goals = useGoalsFor(date);
  const [params, setParams] = useSearchParams();
  const [form, setForm] = useState<{ entry?: FoodEntry; source?: EntrySource } | null>(null);
  const [waterOpen, setWaterOpen] = useState(false);
  const [waterEdit, setWaterEdit] = useState<HydrationEntry | undefined>();
  const [q, setQ] = useState('');
  const results = useLiveQuery(async () => {
    const s = q.trim().toLowerCase();
    if (s.length < 2) return null;
    return alive(await db.foodEntries.toArray()).filter((e) => e.name.toLowerCase().includes(s)).sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time)).slice(0, 40);
  }, [q]);

  useEffect(() => {
    if (params.get('add')) { setForm({}); setParams({}, { replace: true }); }
  }, [params, setParams]);

  const duplicate = async (e: FoodEntry) => {
    const { id: _i, createdAt: _c, updatedAt: _u, deletedAt: _d, imageIds: _im, ...rest } = e; // eslint-disable-line @typescript-eslint/no-unused-vars
    await save<FoodEntry>('foodEntries', { ...rest, date: today, time: nowTime() } as never);
    setDate(today);
  };

  if (!rec) return null;
  const t = rec.totals;
  const hyd = goals?.hydrationTargetMl;
  const grouped = MEALS.map((m) => ({ m, items: rec.food.filter((f) => f.mealType === m.v) })).filter((g) => g.items.length);
  const card = (e: FoodEntry) => <EntryCard key={e.id} e={e} onEdit={() => setForm({ entry: e })} onDuplicate={() => duplicate(e)} />;

  return (
    <div className="space-y-3">
      <DayNav date={date} today={today} setDate={setDate} />
      <Card>
        <div className="flex items-end justify-between">
          <div>
            <p className="text-3xl font-extrabold">{fmt(t.calories)}{t.unknown.calories > 0 && '+'}<span className="text-base font-bold text-navy-900/50"> kcal</span></p>
            {goals?.calorieMax !== undefined && <p className="text-xs font-semibold text-navy-900/60">max {fmt(goals.calorieMax)} kcal</p>}
          </div>
          <Button icon="plus" onClick={() => setForm({})}>Add food</Button>
        </div>
        {goals?.calorieMax !== undefined && <div className="mt-2"><ProgressBar label="Calories" value={t.calories} max={goals.calorieMax} over={t.calories > goals.calorieMax} tone="ember" /></div>}
        <div className="mt-3 grid grid-cols-3 gap-2 text-center text-sm">
          {([['Protein', t.protein, t.unknown.protein, goals?.proteinMin, 'min'], ['Carbs', t.carbs, t.unknown.carbs, goals?.carbMax, 'max'], ['Fat', t.fat, t.unknown.fat, goals?.fatMax, 'max']] as const).map(([l, v, u, tg, d]) => (
            <div key={l} className="rounded-xl bg-ocean-50 p-2">
              <p className="text-[11px] font-semibold text-navy-900/60">{l}</p>
              <p className="font-extrabold">{fmt(v, 1)}{u > 0 && '+'} g</p>
              {tg !== undefined && <p className="text-[11px] text-navy-900/50">{d} {fmt(tg)} g</p>}
            </div>
          ))}
        </div>
        {(t.unknown.calories > 0 || t.unknown.protein > 0) && <p className="mt-2 text-xs text-navy-900/60">"+" means at least this much: some foods have unknown values.</p>}
      </Card>

      <SearchBox value={q} onChange={setQ} placeholder="Search past entries" />
      {results ? (
        results.length ? <div className="space-y-2">{results.map((e) => <div key={e.id}><p className="mb-1 px-1 text-xs font-bold text-white/70">{formatDateShort(e.date)}</p>{card(e)}</div>)}</div>
          : <EmptyState title="No past entries match" />
      ) : (
        <>
          {grouped.length === 0 ? <EmptyState icon="food" title="Nothing logged for this day" hint="Add what you ate. An empty log means 'not recorded', not zero." action={<Button icon="plus" onClick={() => setForm({})}>Log food</Button>} /> : (
            grouped.map(({ m, items }) => (
              <section key={m.v}>
                <SectionTitle>{m.emoji} {m.l} <span className="text-sm font-semibold text-white/60">· {fmt(items.reduce((s, i) => s + (i.calories ?? 0), 0))} kcal</span></SectionTitle>
                <div className="space-y-2">{items.map(card)}</div>
              </section>
            ))
          )}

          <section>
            <SectionTitle action={<Button size="sm" variant="light" icon="plus" onClick={() => { setWaterEdit(undefined); setWaterOpen(true); }}>Water</Button>}>💧 Hydration</SectionTitle>
            <Card>
              <p className="text-2xl font-extrabold">{fmtMl(rec.waterMl)}{hyd !== undefined && <span className="text-base font-bold text-navy-900/50"> / {fmtMl(hyd)}</span>}</p>
              {hyd !== undefined && <div className="mt-2"><ProgressBar label="Hydration" value={rec.waterMl} max={hyd} /></div>}
              {hyd !== undefined && <p className="mt-1 text-sm font-bold text-navy-900/70">{rec.waterMl >= hyd ? 'Target reached' : `${fmtMl(hyd - rec.waterMl)} remaining`}</p>}
            </Card>
            <div className="mt-2 space-y-2">
              {rec.water.map((w) => (
                <RecordCard key={w.id} label={`Water ${fmtMl(w.quantityMl)}`} accent="#4aa3f0" onEdit={() => { setWaterEdit(w); setWaterOpen(true); }} onDelete={() => remove('hydration', w.id)}
                  front={(z) => <div className="flex items-center justify-between"><p className={`font-extrabold ${z ? 'text-3xl' : ''}`}>{fmtMl(w.quantityMl)}</p><p className="text-sm font-semibold text-navy-900/60">{formatTime12(w.time)}</p></div>}
                  back={<KeyValue rows={[['Amount', fmtMl(w.quantityMl)], ['Time', formatTime12(w.time)], ['Date', w.date], ['Note', w.notes || '—']]} />} />
              ))}
            </div>
          </section>
        </>
      )}

      {form && <EntryForm open onClose={() => setForm(null)} date={date} entry={form.entry} source={form.source} />}
      <WaterSheet open={waterOpen} onClose={() => setWaterOpen(false)} date={date} entry={waterEdit} />
    </div>
  );
}

function FoodsTab() {
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('All');
  const [editing, setEditing] = useState<FoodItem | 'new' | null>(null);
  const list = useFilteredFoods(q, cat);
  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <p className="text-sm text-white/75">Edit any food. Changes apply to <b>future</b> entries only.</p>
        <Button size="sm" icon="plus" onClick={() => setEditing('new')}>New</Button>
      </div>
      <Card>
        <SearchBox value={q} onChange={setQ} />
        <CategoryChips value={cat} onChange={setCat} />
        <FoodList foods={list.slice(0, 120)} query={q} onEdit={(f) => setEditing(f)} />
        {list.length > 120 && <p className="py-2 text-center text-xs text-navy-900/50">Showing 120 of {list.length}. Search to narrow.</p>}
      </Card>
      <FoodForm open={!!editing} onClose={() => setEditing(null)} food={editing && editing !== 'new' ? editing : undefined} />
    </div>
  );
}

function RecipesTab({ onLog }: { onLog: (r: Recipe, per: ReturnType<typeof recipeNutrition>['perPortion']) => void }) {
  const recipes = useLiveQuery(async () => alive(await db.recipes.toArray()).sort((a, b) => a.name.localeCompare(b.name)), []);
  const foods = useFoods();
  const map = useMemo(() => new Map((foods ?? []).map((f) => [f.id, f])), [foods]);
  const [editing, setEditing] = useState<Recipe | 'new' | null>(null);
  return (
    <div className="space-y-2">
      <div className="flex justify-end"><Button size="sm" icon="plus" onClick={() => setEditing('new')}>New recipe</Button></div>
      {recipes?.length === 0 && <EmptyState icon="list" title="No recipes yet" hint="Combine ingredients to get nutrition per portion, then log a portion in one tap." />}
      {recipes?.map((r) => {
        const n = recipeNutrition(r, map).perPortion;
        return (
          <RecordCard key={r.id} label={r.name} accent="#f26a14" onEdit={() => setEditing(r)} onDelete={() => remove('recipes', r.id)}
            actions={(close) => <Button size="sm" icon="plus" onClick={() => { close(); onLog(r, n); }}>Log a portion</Button>}
            front={(z) => <div className="flex items-center justify-between"><div><p className={`font-extrabold ${z ? 'text-xl' : ''}`}>{r.name}</p><p className="text-sm text-navy-900/60">{r.ingredients.length} ingredients · {r.servings} {unitLabel('portion', r.servings)}</p></div>
              <div className="text-right"><p className={`font-extrabold ${z ? 'text-3xl' : 'text-lg'}`}>{n.calories == null ? '—' : fmt(n.calories)}</p><p className="text-xs text-navy-900/60">kcal / portion</p></div></div>}
            back={<div><RecipeSummary recipe={r} foods={map} />
              <ul className="mt-3 space-y-1 text-sm">{r.ingredients.map((i, k) => <li key={k} className="flex justify-between rounded-lg bg-ocean-50 px-3 py-1.5"><span>{map.get(i.foodItemId)?.name ?? 'Removed food'}</span><b>{i.quantity} {i.unit === 'piece' ? 'pcs' : i.unit}</b></li>)}</ul>
              {r.notes && <p className="mt-3 rounded-xl bg-ocean-50 p-3 text-sm">{r.notes}</p>}</div>} />
        );
      })}
      <RecipeForm open={!!editing} onClose={() => setEditing(null)} recipe={editing && editing !== 'new' ? editing : undefined} />
    </div>
  );
}

export default function Nutrition() {
  const { today } = useApp();
  const [tab, setTab] = useState<Tab>('log');
  const [date, setDate] = useState<ISODate>(today);
  const [recipeLog, setRecipeLog] = useState<EntrySource | null>(null);
  return (
    <div>
      <PageHeader title="Nutrition" />
      <div className="mb-3"><Segmented<Tab> label="Nutrition sections" value={tab} onChange={setTab} options={[{ value: 'log', label: 'Log' }, { value: 'foods', label: 'Foods' }, { value: 'recipes', label: 'Recipes' }]} /></div>
      {tab === 'log' && <LogTab date={date} today={today} setDate={setDate} />}
      {tab === 'foods' && <FoodsTab />}
      {tab === 'recipes' && <RecipesTab onLog={(recipe, perPortion) => setRecipeLog({ kind: 'recipe', recipe, perPortion })} />}
      {recipeLog && <EntryForm open onClose={() => setRecipeLog(null)} date={today} source={recipeLog} />}
    </div>
  );
}
