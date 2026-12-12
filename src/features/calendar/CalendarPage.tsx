import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Button, Card, Chip, PageHeader, Segmented, SectionTitle, Sheet, StatusBadge, TextInput, useUI } from '../../components/ui';
import { Icon, type IconName } from '../../components/Icon';
import { useApp } from '../../app/AppContext';
import { useDayRecords, useEvaluation, useEvaluations, useStreaks } from '../../hooks/useData';
import { db } from '../../database/db';
import { alive, remove, save } from '../../database/repo';
import type { DayMark, DayOverride, DayStatus, GoalStatus, GoalType, Habit, HabitEntry, ISODate, StreakType } from '../../types';
import { addDays, dateRange, dayOfWeek, endOfMonth, formatDateLong, parseISODate, startOfMonth, startOfWeek, toISODate } from '../../utils/date';
import { fmt, fmtMl, cx } from '../../utils/format';
import { MILESTONES } from '../../calculations/streaks';
import { MuscleIcon } from '../gym/muscles';

type View = 'overview' | 'habits' | 'workouts' | 'nutrition';

const STATUS_STYLE: Record<DayStatus, { bg: string; fg: string; icon: IconName; label: string }> = {
  excellent: { bg: 'bg-ok-100', fg: 'text-ok-600', icon: 'check', label: 'Excellent' },
  mixed: { bg: 'bg-warn-100', fg: 'text-warn-600', icon: 'minus', label: 'Mixed' },
  needs_attention: { bg: 'bg-bad-100', fg: 'text-bad-600', icon: 'alert', label: 'Needs attention' },
  in_progress: { bg: 'bg-ocean-100', fg: 'text-ocean-600', icon: 'timer', label: 'In progress' },
  not_evaluated: { bg: 'bg-gray-100', fg: 'text-gray-500', icon: 'minus', label: 'Not evaluated' },
};

const GOAL_LABEL: Record<GoalType, string> = {
  calories: 'Calories (max)', protein: 'Protein (min)', carbs: 'Carbs (max)', fat: 'Fat (max)', steps: 'Steps', hydration: 'Water', gym: 'Gym', activity: 'Activity', habits: 'Habits',
};
const GOAL_UNIT: Record<GoalType, string> = { calories: 'kcal', protein: 'g', carbs: 'g', fat: 'g', steps: '', hydration: 'ml', gym: '', activity: 'min', habits: '' };

const STREAK_META: { t: StreakType; label: string; icon: IconName; hint: string }[] = [
  { t: 'overall', label: 'Overall', icon: 'flame', hint: 'Days with all priority goals met' },
  { t: 'workout', label: 'Workout', icon: 'gym', hint: 'Scheduled gym days; rest days bridge' },
  { t: 'nutrition', label: 'Nutrition', icon: 'food', hint: 'Calorie, protein, carb and fat goals' },
  { t: 'steps', label: 'Steps', icon: 'steps', hint: 'Daily step target' },
  { t: 'habits', label: 'Habits', icon: 'check', hint: 'All active habits done' },
];

function StreakPanel() {
  const streaks = useStreaks();
  if (!streaks) return null;
  return (
    <section>
      <SectionTitle>Streaks</SectionTitle>
      <div className="grid grid-cols-2 gap-2">
        {STREAK_META.map((m) => {
          const s = streaks[m.t];
          const next = MILESTONES.find((x) => x > s.current);
          return (
            <Card key={m.t} className={cx('!p-3', m.t === 'overall' && 'col-span-2')}>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-sm font-extrabold"><Icon name={m.icon} size={16} className="text-ember-500" />{m.label}</span>
                <span className="text-xs font-semibold text-navy-900/50">Best {s.longest}</span>
              </div>
              <p className="mt-1 flex items-baseline gap-1 text-3xl font-extrabold">{s.current > 0 && <Icon name="flame" size={24} className="text-ember-500" />}{s.current}<span className="text-sm font-bold text-navy-900/50">{s.current === 1 ? 'day' : 'days'}</span></p>
              <p className="text-xs text-navy-900/60">{next ? `${next - s.current} to the ${next}-day milestone` : s.current > 0 ? 'All milestones reached' : m.hint}</p>
            </Card>
          );
        })}
      </div>
      <p className="mt-1 px-1 text-xs text-white/70">Rest days (Sunday by default) never break a workout streak and never add to it. Days without enough data cannot extend a streak.</p>
    </section>
  );
}

function DaySheet({ date, onClose }: { date: ISODate; onClose: () => void }) {
  const { today } = useApp();
  const { toast } = useUI();
  const ev = useEvaluation(date);
  const rec = useDayRecords(date);
  const habits = useLiveQuery(async () => alive(await db.habits.toArray()).filter((h) => h.active), []);
  const hEntries = useLiveQuery(async () => alive(await db.habitEntries.where('date').equals(date).toArray()), [date]);
  const overrides = useLiveQuery(async () => alive(await db.overrides.where('date').equals(date).toArray()), [date]);
  const [reason, setReason] = useState('');

  const setOverride = async (g: GoalType, v: GoalStatus | 'auto') => {
    const id = `${date}:${g}`;
    if (v === 'auto') await remove('overrides', id);
    else { await save<DayOverride>('overrides', { id, date, goalType: g, status: v, reason: reason.trim() || undefined }); toast('Manual correction saved'); }
  };
  const cycleHabit = async (h: Habit) => {
    const id = `${h.id}:${date}`;
    const cur = hEntries?.find((e) => e.habitId === h.id);
    if (!cur) await save<HabitEntry>('habitEntries', { id, habitId: h.id, date, done: true });
    else if (cur.done) await save<HabitEntry>('habitEntries', { ...cur, done: false });
    else await remove('habitEntries', cur.id);
  };
  const toggleMark = async () => save<DayMark>('dayMarks', { id: date, date, foodComplete: !rec?.mark?.foodComplete });

  return (
    <Sheet open onClose={onClose} title={formatDateLong(date)} tall>
      {!ev || !rec ? <p>Loading…</p> : (
        <>
          <div className="mb-3 flex items-center justify-between">
            <StatusBadge status={ev.status} />
            {ev.goals.find((g) => g.type === 'gym')?.status === 'not_applicable' && <Chip tone="blue">Rest day</Chip>}
          </div>

          <div className="mb-3 grid grid-cols-3 gap-2 text-center text-xs">
            <Mini l="Calories" v={rec.food.length ? `${fmt(rec.totals.calories)}${rec.totals.unknown.calories ? '+' : ''}` : '—'} />
            <Mini l="Protein" v={rec.food.length ? `${fmt(rec.totals.protein)} g` : '—'} />
            <Mini l="Steps" v={rec.steps ? fmt(rec.steps.stepCount) : '—'} />
            <Mini l="Water" v={rec.water.length ? fmtMl(rec.waterMl) : '—'} />
            <Mini l="Workouts" v={String(rec.workouts.filter((w) => w.status === 'completed').length)} />
            <Mini l="Activities" v={String(rec.activities.length)} />
          </div>

          <h3 className="mb-1 font-extrabold">Goals</h3>
          <ul className="mb-3 space-y-2">
            {ev.goals.filter((g) => g.status !== 'not_applicable' || overrides?.some((o) => o.goalType === g.type)).map((g) => (
              <li key={g.type} className="rounded-2xl bg-ocean-50 p-3">
                <div className="flex items-center justify-between gap-2">
                  <div><p className="font-bold">{GOAL_LABEL[g.type]}{ev.priority.includes(g.type) && <span className="ml-1 text-xs text-ember-600">★ priority</span>}</p>
                    {g.target !== undefined && <p className="text-xs text-navy-900/60">{g.actual !== undefined ? fmt(g.actual) : '—'} / {fmt(g.target)} {GOAL_UNIT[g.type]}</p>}
                    {g.note && <p className="text-xs italic text-navy-900/60">{g.note}</p>}</div>
                  <StatusBadge status={g.status} />
                </div>
                {date <= today && (
                  <label className="mt-2 flex items-center gap-2 text-xs font-semibold text-navy-900/70">
                    Correct manually:
                    <select className="rounded-lg border-2 border-ocean-200 bg-white px-2 py-1 text-xs font-bold" aria-label={`Override ${GOAL_LABEL[g.type]}`}
                      value={overrides?.find((o) => o.goalType === g.type)?.status ?? 'auto'} onChange={(e) => setOverride(g.type, e.target.value as GoalStatus | 'auto')}>
                      <option value="auto">Automatic</option><option value="achieved">Achieved</option><option value="missed">Missed</option><option value="not_applicable">Not applicable</option>
                    </select>
                  </label>
                )}
              </li>
            ))}
          </ul>
          {date <= today && <TextInput label="Reason for a correction (optional)" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. forgot to log lunch" hint="Corrections are kept separately and never change your records." />}

          {habits && habits.length > 0 && date <= today && (
            <>
              <h3 className="mb-1 font-extrabold">Habits</h3>
              <ul className="mb-3 space-y-2">
                {habits.map((h) => {
                  const e = hEntries?.find((x) => x.habitId === h.id);
                  return (
                    <li key={h.id}>
                      <button type="button" onClick={() => cycleHabit(h)} className="flex min-h-[52px] w-full items-center gap-3 rounded-2xl bg-ocean-50 px-3 text-left" aria-label={`${h.name}: ${e ? (e.done ? 'done' : 'not done') : 'not recorded'}. Tap to change`}>
                        <span className="text-xl">{h.emoji}</span><span className="flex-1 font-bold">{h.name}</span>
                        {!e ? <Chip tone="gray">Not recorded</Chip> : e.done ? <Chip tone="ok"><Icon name="check" size={13} strokeWidth={3} />Done</Chip> : <Chip tone="bad"><Icon name="x" size={13} strokeWidth={3} />Not done</Chip>}
                      </button>
                    </li>
                  );
                })}
              </ul>
              <p className="hint -mt-2 mb-3">Tap to cycle: done, not done, not recorded.</p>
            </>
          )}

          {rec.food.length > 0 && date <= today && (
            <Button variant={rec.mark?.foodComplete ? 'secondary' : 'ghost'} block icon={rec.mark?.foodComplete ? 'check' : undefined} onClick={toggleMark}>
              {rec.mark?.foodComplete ? 'Food log marked complete' : 'Mark food log complete for this day'}
            </Button>
          )}
        </>
      )}
    </Sheet>
  );
}
const Mini = ({ l, v }: { l: string; v: string }) => <div className="rounded-xl bg-ocean-50 p-2"><p className="font-semibold text-navy-900/60">{l}</p><p className="font-extrabold">{v}</p></div>;

export default function CalendarPage() {
  const { today } = useApp();
  const [view, setView] = useState<View>('overview');
  const [month, setMonth] = useState<ISODate>(startOfMonth(today));
  const [sel, setSel] = useState<ISODate | null>(null);
  const first = month;
  const last = endOfMonth(month);
  const gridStart = startOfWeek(first);
  const gridEnd = addDays(startOfWeek(last), 6);
  const days = useMemo(() => dateRange(gridStart, gridEnd), [gridStart, gridEnd]);
  const evals = useEvaluations(gridStart, gridEnd);

  const data = useLiveQuery(async () => {
    const [food, wo, hab, habits] = await Promise.all([
      db.foodEntries.where('date').between(gridStart, gridEnd, true, true).toArray().then(alive),
      db.workouts.where('date').between(gridStart, gridEnd, true, true).toArray().then(alive),
      db.habitEntries.where('date').between(gridStart, gridEnd, true, true).toArray().then(alive),
      db.habits.toArray().then(alive),
    ]);
    const active = new Set(habits.filter((h) => h.active).map((h) => h.id));
    const kcal = new Map<string, number>(); const kcalUnknown = new Set<string>();
    for (const f of food) { kcal.set(f.date, (kcal.get(f.date) ?? 0) + (f.calories ?? 0)); if (f.calories == null) kcalUnknown.add(f.date); }
    const wmap = new Map<string, typeof wo>();
    for (const w of wo) (wmap.get(w.date) ?? wmap.set(w.date, []).get(w.date)!).push(w);
    const hmap = new Map<string, { done: number; not: number }>();
    for (const h of hab) if (active.has(h.habitId)) { const x = hmap.get(h.date) ?? { done: 0, not: 0 }; if (h.done) x.done++; else x.not++; hmap.set(h.date, x); }
    return { kcal, kcalUnknown, wmap, hmap, habitTotal: active.size };
  }, [gridStart, gridEnd]);

  const monthLabel = parseISODate(month).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  const shift = (n: number) => { const d = parseISODate(month); d.setMonth(d.getMonth() + n); setMonth(startOfMonth(toISODate(d))); };

  const cell = (d: ISODate) => {
    const ev = evals?.get(d);
    const inMonth = d >= first && d <= last;
    const future = d > today;
    if (!ev || future) return null;
    if (view === 'overview') { const s = STATUS_STYLE[ev.status]; return <Icon name={s.icon} size={16} strokeWidth={3} className={s.fg} />; }
    if (view === 'habits') {
      const h = data?.hmap.get(d);
      if (!data?.habitTotal) return <span className="text-[10px] text-gray-400">–</span>;
      if (!h) return <span className="text-[10px] font-bold text-gray-400">–</span>;
      return <span className={cx('text-[11px] font-extrabold', h.not ? 'text-bad-600' : h.done === data.habitTotal ? 'text-ok-600' : 'text-warn-600')}>{h.done}/{data.habitTotal}</span>;
    }
    if (view === 'workouts') {
      const w = (data?.wmap.get(d) ?? []).filter((x) => x.status === 'completed');
      if (!w.length) return inMonth && ev.goals.find((g) => g.type === 'gym')?.status === 'not_applicable' ? <span className="text-[9px] font-bold text-ocean-500">rest</span> : null;
      return <MuscleIcon id={w[0].muscleGroups[0] ?? 'fullbody'} size={22} />;
    }
    const k = data?.kcal.get(d);
    if (k === undefined) return <span className="text-[10px] font-bold text-gray-400">–</span>;
    const st = ev.goals.find((g) => g.type === 'calories')?.status;
    return <span className={cx('text-[11px] font-extrabold', st === 'missed' ? 'text-bad-600' : st === 'achieved' ? 'text-ok-600' : 'text-navy-900')}>{(k / 1000).toFixed(1)}k{data?.kcalUnknown.has(d) ? '+' : ''}</span>;
  };

  return (
    <div className="space-y-3">
      <PageHeader title="Calendar" />
      <Segmented<View> label="Calendar view" value={view} onChange={setView} options={[{ value: 'overview', label: 'Days' }, { value: 'habits', label: 'Habits' }, { value: 'workouts', label: 'Gym' }, { value: 'nutrition', label: 'Food' }]} />
      <Card className="!p-3">
        <div className="mb-2 flex items-center justify-between">
          <Button size="sm" variant="ghost" aria-label="Previous month" onClick={() => shift(-1)}><Icon name="chevronleft" size={18} /></Button>
          <button type="button" className="text-lg font-extrabold" onClick={() => setMonth(startOfMonth(today))} aria-label="Jump to current month">{monthLabel}</button>
          <Button size="sm" variant="ghost" aria-label="Next month" onClick={() => shift(1)} disabled={startOfMonth(today) <= month}><Icon name="chevron" size={18} /></Button>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-extrabold text-navy-900/50" aria-hidden="true">
          {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <span key={d} className={d === 'Sun' ? 'text-ocean-500' : ''}>{d}</span>)}
        </div>
        <div className="mt-1 grid grid-cols-7 gap-1" role="grid" aria-label={monthLabel}>
          {days.map((d) => {
            const inMonth = d >= first && d <= last;
            const ev = evals?.get(d);
            const isSun = dayOfWeek(d) === 0;
            const label = `${formatDateLong(d)}${ev && d <= today ? `, ${STATUS_STYLE[ev.status].label}` : ''}`;
            return (
              <button key={d} type="button" role="gridcell" disabled={d > today} onClick={() => setSel(d)} aria-label={label} aria-current={d === today ? 'date' : undefined}
                className={cx('flex min-h-[54px] flex-col items-center justify-between rounded-xl p-1 transition',
                  !inMonth && 'opacity-35', d > today && 'opacity-30',
                  isSun ? 'bg-ocean-50' : 'bg-white', view === 'overview' && ev && d <= today && STATUS_STYLE[ev.status].bg,
                  d === today && 'ring-2 ring-ember-500')}>
                <span className={cx('text-xs font-extrabold', isSun ? 'text-ocean-600' : 'text-navy-900')}>{Number(d.slice(8))}</span>
                <span className="flex h-6 items-center">{cell(d)}</span>
              </button>
            );
          })}
        </div>
        {view === 'overview' && (
          <ul className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-[11px] font-bold text-navy-900/70">
            {(Object.keys(STATUS_STYLE) as DayStatus[]).map((s) => <li key={s} className="flex items-center gap-1"><Icon name={STATUS_STYLE[s].icon} size={12} strokeWidth={3} className={STATUS_STYLE[s].fg} />{STATUS_STYLE[s].label}</li>)}
          </ul>
        )}
        {view === 'overview' && <p className="mt-1 text-[11px] text-navy-900/50">Sunday is a rest day by default: shown tinted, never counted as a missed workout.</p>}
      </Card>
      <StreakPanel />
      {sel && <DaySheet date={sel} onClose={() => setSel(null)} />}
    </div>
  );
}

void startOfWeek;
