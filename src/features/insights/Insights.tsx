import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useNavigate } from 'react-router-dom';
import { Button, Card, Chip, EmptyState, PageHeader, Segmented, SectionTitle, SelectInput } from '../../components/ui';
import { Icon } from '../../components/Icon';
import { BarSeries, LineTrend } from '../../components/Charts';
import { useApp } from '../../app/AppContext';
import { useGoalsFor } from '../../hooks/useData';
import { db } from '../../database/db';
import { alive, save } from '../../database/repo';
import { loadEvaluations } from '../../services/daily';
import { loadExerciseHistory, loadSessionDetails } from '../../services/gymData';
import { SPORT_KEYS } from '../../calculations/activity';
import { addDays, dateRange, dayOfWeek, formatDateShort, startOfWeek } from '../../utils/date';
import { avg, fmt, fmtDuration, fmtWeight, round, sum, weightToDisplay, distToDisplay } from '../../utils/format';
import { MUSCLES, MuscleIcon } from '../gym/muscles';
import type { Exercise, ISODate, KV } from '../../types';

type Range = 7 | 30 | 90;

interface SmartInsight { key: string; icon: 'chart' | 'trophy' | 'activity' | 'steps'; text: string }

async function loadInsights(today: ISODate, range: Range) {
  const from = addDays(today, -(range - 1));
  const prevFrom = addDays(from, -range);
  const [evals, food, steps, acts, sessions, body] = await Promise.all([
    loadEvaluations(from, today, today),
    db.foodEntries.where('date').between(from, today, true, true).toArray().then(alive),
    db.steps.where('date').between(prevFrom, today, true, true).toArray().then(alive),
    db.activities.where('date').between(prevFrom, today, true, true).toArray().then(alive),
    db.workouts.where('date').between(prevFrom, today, true, true).toArray().then(alive),
    db.body.toArray().then(alive),
  ]);
  const details = await loadSessionDetails(sessions);
  return { from, prevFrom, evals, food, steps, acts, sessions: sessions.filter((s) => s.status === 'completed'), details, body };
}

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-2xl bg-ocean-50 p-3">
      <p className="text-xs font-semibold text-navy-900/60">{label}</p>
      <p className="text-lg font-extrabold">{value}</p>
      {sub && <p className="text-[11px] text-navy-900/50">{sub}</p>}
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return <section><SectionTitle>{title}</SectionTitle><div className="space-y-3">{children}</div></section>;
}

export default function Insights() {
  const { today, profile } = useApp();
  const nav = useNavigate();
  const [range, setRange] = useState<Range>(30);
  const d = useLiveQuery(() => loadInsights(today, range), [today, range]);
  const goals = useGoalsFor(today);
  const exercises = useLiveQuery(async () => alive(await db.exercises.toArray()).sort((a, b) => a.name.localeCompare(b.name)), []);
  const dismissed = useLiveQuery(async () => new Set(alive(await db.kv.toArray()).filter((k) => k.id.startsWith('insight:')).map((k) => k.id)), []);
  const [exId, setExId] = useState('');
  const exercise = exercises?.find((e) => e.id === (exId || exercises[0]?.id));
  const hist = useLiveQuery(() => (exercise ? loadExerciseHistory(exercise as Exercise) : Promise.resolve(undefined)), [exercise?.id]);
  const unit = profile.weightUnit;

  const a = useMemo(() => {
    if (!d) return null;
    const days = dateRange(d.from, today);
    // --- Nutrition
    const foodByDay = new Map<string, typeof d.food>();
    for (const f of d.food) (foodByDay.get(f.date) ?? foodByDay.set(f.date, []).get(f.date)!).push(f);
    const dayTotals = [...foodByDay.entries()].map(([date, list]) => ({
      date, kcal: sum(list.map((x) => x.calories ?? 0)), protein: sum(list.map((x) => x.protein ?? 0)), carbs: sum(list.map((x) => x.carbs ?? 0)), fat: sum(list.map((x) => x.fat ?? 0)),
    })).sort((p, q) => p.date.localeCompare(q.date));
    const loggedDays = dayTotals.length;
    const proteinEvals = days.map((x) => d.evals.get(x)?.goals.find((g) => g.type === 'protein')).filter((g) => g && (g.status === 'achieved' || g.status === 'missed'));
    const proteinMet = proteinEvals.filter((g) => g!.status === 'achieved').length;
    const names = new Map<string, number>();
    for (const f of d.food) names.set(f.name, (names.get(f.name) ?? 0) + 1);
    const common = [...names.entries()].sort((p, q) => q[1] - p[1]).slice(0, 5);
    const meals = ['breakfast', 'lunch', 'snack', 'dinner', 'other'].map((m) => {
      const l = d.food.filter((f) => f.mealType === m);
      return { m, kcal: l.length && loggedDays ? sum(l.map((x) => x.calories ?? 0)) / loggedDays : 0, n: l.length };
    }).filter((x) => x.n);
    const weekend = dayTotals.filter((x) => [0, 6].includes(dayOfWeek(x.date))), weekday = dayTotals.filter((x) => ![0, 6].includes(dayOfWeek(x.date)));
    const hi = [...dayTotals].sort((p, q) => q.kcal - p.kcal)[0], lo = [...dayTotals].sort((p, q) => p.kcal - q.kcal)[0];
    // --- Steps/activity
    const stepsCur = d.steps.filter((s) => s.date >= d.from);
    const stepsPrev = d.steps.filter((s) => s.date < d.from);
    const actCur = d.acts.filter((x) => x.date >= d.from), actPrev = d.acts.filter((x) => x.date < d.from);
    const sportMin = (l: typeof d.acts) => sum(l.filter((x) => SPORT_KEYS.has(x.activityKey)).map((x) => x.durationMin));
    const freq = new Map<string, number>();
    for (const x of actCur) freq.set(x.name, (freq.get(x.name) ?? 0) + 1);
    // --- Gym
    const sessCur = d.sessions.filter((s) => s.date >= d.from);
    const sessPrev = d.sessions.filter((s) => s.date < d.from);
    const weeks = new Map<string, { sessions: number; volume: number }>();
    const setsPerMuscle = new Map<string, number>();
    for (const s of sessCur) {
      const wk = startOfWeek(s.date);
      const w = weeks.get(wk) ?? { sessions: 0, volume: 0 };
      w.sessions++; w.volume += d.details.get(s.id)?.volume ?? 0; weeks.set(wk, w);
      for (const r of d.details.get(s.id)?.rows ?? []) {
        const done = r.sets.filter((x) => x.status === 'done').length;
        for (const m of r.exercise.primaryMuscles) setsPerMuscle.set(m, (setsPerMuscle.get(m) ?? 0) + done);
      }
    }
    const weekList = [...weeks.entries()].sort((p, q) => p[0].localeCompare(q[0]));
    return { days, dayTotals, loggedDays, proteinEvals: proteinEvals.length, proteinMet, common, meals, weekend, weekday, hi, lo, stepsCur, stepsPrev, actCur, actPrev, sportMin, freq, sessCur, sessPrev, weekList, setsPerMuscle };
  }, [d, today]);

  // Smart insights: grounded in recorded data only, at most 3, dismissible, never medical.
  const smart: SmartInsight[] = useMemo(() => {
    if (!a || !d || !profile.insightsEnabled) return [];
    const wk = startOfWeek(today);
    const out: SmartInsight[] = [];
    const pmin = goals?.proteinMin;
    if (pmin && a.loggedDays >= 5) {
      const p = avg(a.dayTotals.map((x) => x.protein))!;
      if (p < pmin) out.push({ key: `protein:${wk}`, icon: 'chart', text: `Your protein averaged ${fmt(p)} g across ${a.loggedDays} logged days, below your ${fmt(pmin)} g minimum.` });
    }
    if (goals?.stepsTarget && a.stepsCur.length >= 5) {
      const last7 = a.stepsCur.filter((s) => s.date > addDays(today, -7));
      const hit = last7.filter((s) => s.stepCount >= goals.stepsTarget!).length;
      if (last7.length >= 5 && hit >= 5) out.push({ key: `steps:${wk}`, icon: 'steps', text: `You reached your step target on ${hit} of the last ${last7.length} recorded days.` });
    }
    const cur = a.sportMin(a.actCur), prev = a.sportMin(a.actPrev);
    if (prev >= 60 && cur > prev * 1.2) out.push({ key: `sports:${wk}`, icon: 'activity', text: `Sports time rose to ${fmtDuration(cur)} from ${fmtDuration(prev)} in the previous ${range} days.` });
    if (hist?.performances && hist.performances.length >= 2 && exercise) {
      const [prevP, last] = hist.performances.slice(-2);
      if (last.topWeightKg != null && prevP.topWeightKg != null && last.topWeightKg > prevP.topWeightKg && last.date >= addDays(today, -21))
        out.push({ key: `pr:${exercise.id}:${last.date}`, icon: 'trophy', text: `${exercise.name}: top weight went from ${fmtWeight(prevP.topWeightKg, unit)} to ${fmtWeight(last.topWeightKg, unit)}.` });
    }
    return out.filter((i) => !dismissed?.has(`insight:${i.key}`)).slice(0, 3);
  }, [a, d, goals, hist, exercise, dismissed, profile.insightsEnabled, today, range, unit]);

  if (!d || !a) return <div className="py-10 text-center text-white/70">Loading…</div>;

  const weightRows = d.body.filter((b) => b.type === 'weight').sort((p, q) => p.date.localeCompare(q.date));
  const exTop = (hist?.performances ?? []).filter((p) => p.topWeightKg != null).map((p) => ({ label: formatDateShort(p.date), value: round(weightToDisplay(p.topWeightKg!, unit), 1) }));
  const stale = (exercises ?? []).map((e) => ({ e, h: null as null })).slice(0, 0);
  void stale;
  const nothing = a.loggedDays === 0 && a.stepsCur.length === 0 && a.actCur.length === 0 && a.sessCur.length === 0;

  return (
    <div className="space-y-3">
      <PageHeader title="Insights" subtitle="Built only from what you have recorded." />
      <Segmented<string> label="Time range" value={String(range)} onChange={(v) => setRange(Number(v) as Range)} options={[{ value: '7', label: '7 days' }, { value: '30', label: '30 days' }, { value: '90', label: '90 days' }]} />

      {smart.length > 0 && (
        <section aria-label="Observations" className="space-y-2">
          {smart.map((i) => (
            <div key={i.key} className="flex items-start gap-3 rounded-3xl bg-white p-4 text-navy-900 shadow-card">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-ember-100 text-ember-600"><Icon name={i.icon} size={20} /></span>
              <p className="flex-1 text-sm font-semibold">{i.text}</p>
              <button type="button" aria-label="Dismiss insight" className="p-1 text-navy-900/40" onClick={() => save<KV>('kv', { id: `insight:${i.key}`, value: true })}><Icon name="x" size={18} /></button>
            </div>
          ))}
          <p className="px-1 text-xs text-white/70">Observations only, not medical advice.</p>
        </section>
      )}

      {nothing && <EmptyState icon="chart" title="Not enough data yet" hint="Log food, steps, workouts or activities and your trends will appear here." />}

      <Section title="Nutrition">
        {a.loggedDays === 0 ? <EmptyState title="No food logged in this range" /> : (
          <>
            <Card>
              <div className="grid grid-cols-2 gap-2">
                <Stat label="Avg calories" value={`${fmt(avg(a.dayTotals.map((x) => x.kcal)))} kcal`} sub={`${a.loggedDays} logged days`} />
                <Stat label="Avg protein" value={`${fmt(avg(a.dayTotals.map((x) => x.protein)))} g`} />
                <Stat label="Avg carbs" value={`${fmt(avg(a.dayTotals.map((x) => x.carbs)))} g`} />
                <Stat label="Avg fat" value={`${fmt(avg(a.dayTotals.map((x) => x.fat)))} g`} />
                <Stat label="Protein target" value={a.proteinEvals ? `${a.proteinMet} of ${a.proteinEvals} days` : '—'} sub={goals?.proteinMin ? `min ${fmt(goals.proteinMin)} g` : 'no target set'} />
                <Stat label="Weekday vs weekend" value={a.weekday.length && a.weekend.length ? `${fmt(avg(a.weekday.map((x) => x.kcal)))} / ${fmt(avg(a.weekend.map((x) => x.kcal)))}` : '—'} sub="avg kcal" />
                {a.hi && <Stat label="Highest day" value={`${fmt(a.hi.kcal)} kcal`} sub={formatDateShort(a.hi.date)} />}
                {a.lo && <Stat label="Lowest day" value={`${fmt(a.lo.kcal)} kcal`} sub={formatDateShort(a.lo.date)} />}
              </div>
              <p className="mt-2 text-xs text-navy-900/50">Days where some foods have unknown calories can read lower than reality.</p>
            </Card>
            <Card>
              <p className="mb-1 font-extrabold">Daily calories</p>
              <BarSeries data={a.dayTotals.map((x) => ({ label: formatDateShort(x.date), value: Math.round(x.kcal) }))} unit="kcal" color="#f26a14" target={goals?.calorieMax} />
            </Card>
            <Card>
              <p className="mb-2 font-extrabold">Common foods</p>
              <ul className="space-y-1 text-sm">{a.common.map(([n, c]) => <li key={n} className="flex justify-between rounded-lg bg-ocean-50 px-3 py-1.5"><span className="truncate">{n}</span><b>{c}×</b></li>)}</ul>
              <p className="mb-1 mt-3 font-extrabold">Average calories by meal</p>
              <ul className="space-y-1 text-sm">{a.meals.map((m) => <li key={m.m} className="flex justify-between rounded-lg bg-ocean-50 px-3 py-1.5"><span className="capitalize">{m.m}</span><b>{fmt(m.kcal)} kcal</b></li>)}</ul>
            </Card>
          </>
        )}
      </Section>

      <Section title="Gym">
        {a.sessCur.length === 0 ? <EmptyState title="No completed workouts in this range" /> : (
          <>
            <Card>
              <div className="grid grid-cols-2 gap-2">
                <Stat label="Workouts" value={String(a.sessCur.length)} sub={`${round(a.sessCur.length / (range / 7), 1)} per week`} />
                <Stat label="Total volume" value={`${fmt(weightToDisplay(sum(a.sessCur.map((s) => d.details.get(s.id)?.volume ?? 0)), unit))} ${unit}`} sub="weighted exercises only" />
              </div>
              {a.weekList.length > 1 && <div className="mt-3"><p className="mb-1 font-extrabold">Weekly volume ({unit})</p><BarSeries data={a.weekList.map(([w, x]) => ({ label: formatDateShort(w), value: Math.round(weightToDisplay(x.volume, unit)) }))} unit={unit} /></div>}
            </Card>
            <Card>
              <p className="mb-2 font-extrabold">Sets per muscle group</p>
              <div className="grid grid-cols-4 gap-2">
                {MUSCLES.filter((m) => m.id !== 'fullbody').map((m) => { const n = a.setsPerMuscle.get(m.id) ?? 0; return (
                  <div key={m.id} className={`flex flex-col items-center rounded-2xl p-2 text-center ${n ? '' : 'opacity-40'}`} style={{ background: n ? m.tint : '#f2f8fe' }}>
                    <MuscleIcon id={m.id} size={30} plain /><p className="text-[11px] font-extrabold">{m.name.split(' ')[0]}</p><p className="text-xs font-bold">{n}</p>
                  </div>); })}
              </div>
            </Card>
          </>
        )}
        {exercises && exercises.length > 0 && (
          <Card>
            <SelectInput label="Strength progression" value={exercise?.id ?? ''} onChange={(e) => setExId(e.target.value)}>{exercises.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}</SelectInput>
            {exTop.length >= 2 ? <LineTrend data={exTop} unit={unit} /> : <p className="text-sm text-navy-900/60">Log this exercise in at least two workouts to see a trend.</p>}
            {hist && hist.performances.length >= 4 && (() => { const last4 = hist.performances.slice(-4).map((p) => p.topWeightKg ?? 0); return Math.max(...last4) === last4[0] && last4[3] <= last4[0] ? <p className="mt-2 flex items-center gap-1 text-sm font-semibold text-warn-600"><Icon name="info" size={16} />No increase in top weight over the last 4 sessions.</p> : null; })()}
          </Card>
        )}
      </Section>

      <Section title="Activity & steps">
        {a.stepsCur.length === 0 && a.actCur.length === 0 ? <EmptyState title="No steps or activities in this range" /> : (
          <>
            <Card>
              <div className="grid grid-cols-2 gap-2">
                <Stat label="Avg daily steps" value={a.stepsCur.length ? fmt(avg(a.stepsCur.map((s) => s.stepCount))) : '—'} sub={`${a.stepsCur.length} recorded days`} />
                <Stat label="Steps total" value={fmt(sum(a.stepsCur.map((s) => s.stepCount)))} />
                <Stat label="Sports time" value={fmtDuration(a.sportMin(a.actCur))} />
                <Stat label="Walking" value={`${fmtDuration(sum(a.actCur.filter((x) => x.activityKey === 'walking').map((x) => x.durationMin)))}`} sub={`${fmt(distToDisplay(sum(a.actCur.filter((x) => x.activityKey === 'walking').map((x) => x.distanceKm ?? 0)), profile.distanceUnit), 1)} ${profile.distanceUnit}`} />
                <Stat label="Activity calories" value={`≈ ${fmt(sum(a.actCur.map((x) => x.estimatedCalories ?? 0)))} kcal`} sub="estimate" />
                <Stat label="Most frequent" value={[...a.freq.entries()].sort((p, q) => q[1] - p[1])[0]?.[0] ?? '—'} />
              </div>
            </Card>
            {a.stepsCur.length > 0 && <Card><p className="mb-1 font-extrabold">Daily steps</p><BarSeries data={[...a.stepsCur].sort((p, q) => p.date.localeCompare(q.date)).map((s) => ({ label: formatDateShort(s.date), value: s.stepCount }))} color="#15803d" target={goals?.stepsTarget} /></Card>}
          </>
        )}
      </Section>

      <Section title="Body progress">
        {weightRows.length < 1 ? <EmptyState icon="scale" title="No weight readings yet" action={<Button size="sm" onClick={() => nav('/body')}>Add a reading</Button>} /> : (
          <Card>
            <div className="mb-2 grid grid-cols-2 gap-2">
              <Stat label="Latest" value={fmtWeight(weightRows[weightRows.length - 1].value, unit)} sub={formatDateShort(weightRows[weightRows.length - 1].date)} />
              <Stat label="Since first reading" value={weightRows.length > 1 ? `${weightRows[weightRows.length - 1].value - weightRows[0].value > 0 ? '+' : ''}${fmt(weightToDisplay(Math.abs(weightRows[weightRows.length - 1].value - weightRows[0].value), unit), 1)} ${unit}` : '—'} />
            </div>
            {weightRows.length > 1 && <LineTrend data={weightRows.map((w) => ({ label: formatDateShort(w.date), value: round(weightToDisplay(w.value, unit), 1) }))} unit={unit} />}
            <p className="mt-2 text-xs text-navy-900/50">Daily weight naturally moves with water and food; focus on the trend.</p>
            <Button size="sm" variant="ghost" className="mt-2" onClick={() => nav('/body')}>All measurements</Button>
          </Card>
        )}
      </Section>
      <Chip tone="gray">Insights never replace medical advice</Chip>
    </div>
  );
}
