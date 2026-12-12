import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useNavigate } from 'react-router-dom';
import { Button, Card, Chip, EmptyState, ProgressBar, SectionTitle, useUI } from '../../components/ui';
import { Icon, type IconName } from '../../components/Icon';
import { useApp } from '../../app/AppContext';
import { useDayRecords, useEvaluation, useGoalsFor, useLatestWeightKg, useStreaks } from '../../hooks/useData';
import { StepsSheet, WaterSheet, WeightSheet } from './quickSheets';
import { db } from '../../database/db';
import { alive, save } from '../../database/repo';
import { addDays, formatDateLong, formatTime12, greeting } from '../../utils/date';
import { fmt, fmtDuration, fmtMl, round, cx } from '../../utils/format';
import { SPORT_KEYS, stepsToKm } from '../../calculations/activity';
import { distToDisplay } from '../../utils/format';
import type { DayMark, GoalStatus, ISODate } from '../../types';
import type { DayEvaluation } from '../../calculations/goals';
import type { Totals } from '../../calculations/nutrition';
import { BackupBanner } from '../data/BackupBanner';

const goalOf = (ev: DayEvaluation | undefined, t: string) => ev?.goals.find((g) => g.type === t);

function Macro({ label, value, target, unit, dir, unknown, status }: {
  label: string; value: number; target?: number; unit: string; dir: 'min' | 'max'; unknown: number; status?: GoalStatus;
}) {
  const over = dir === 'max' && target !== undefined && value > target;
  const met = dir === 'min' && target !== undefined && value >= target;
  const remaining = target !== undefined ? Math.max(0, target - value) : undefined;
  return (
    <div className="py-2">
      <div className="flex items-baseline justify-between gap-2">
        <span className="font-extrabold">{label}</span>
        <span className="text-sm font-bold">
          {fmt(value)}{unknown > 0 && '+'}
          {target !== undefined && <span className="font-semibold text-navy-900/60"> / {fmt(target)} {unit}</span>}
          {target === undefined && <span className="font-semibold text-navy-900/60"> {unit}</span>}
        </span>
      </div>
      {target !== undefined && (
        <>
          <div className="my-1.5"><ProgressBar label={`${label} progress`} value={value} max={target} over={over} tone={dir === 'min' ? 'ok' : 'ocean'} /></div>
          <p className={cx('flex items-center gap-1 text-xs font-bold', over ? 'text-bad-600' : met ? 'text-ok-600' : 'text-navy-900/60')}>
            {over && <><Icon name="alert" size={13} />{fmt(value - target)} {unit} over the maximum</>}
            {met && <><Icon name="check" size={13} strokeWidth={3} />Minimum reached</>}
            {!over && !met && <>{fmt(remaining)} {unit} {dir === 'min' ? 'to reach minimum' : 'remaining'}</>}
            {status === 'in_progress' || !status ? null : null}
          </p>
        </>
      )}
      {unknown > 0 && <p className="text-[11px] text-navy-900/50">At least this much: {unknown} {unknown === 1 ? 'entry has' : 'entries have'} no {label.toLowerCase()} data.</p>}
    </div>
  );
}

function NutritionCard({ totals, goals, count, mark, date }: { totals: Totals; goals: ReturnType<typeof useGoalsFor>; count: number; mark?: DayMark; date: ISODate }) {
  const nav = useNavigate();
  const { toast } = useUI();
  const cal = goals?.calorieMax;
  const calOver = cal !== undefined && totals.calories > cal;
  const toggleDone = async () => {
    await save<DayMark>('dayMarks', { id: date, date, foodComplete: !mark?.foodComplete });
    toast(mark?.foodComplete ? 'Food log reopened' : 'Food log marked complete for today');
  };
  return (
    <Card>
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-extrabold">Nutrition</h2>
        <Button size="sm" variant="ghost" icon="plus" onClick={() => nav('/food?add=1')}>Add food</Button>
      </div>
      <div className="mt-2 flex items-end justify-between">
        <div>
          <p className="text-4xl font-extrabold leading-none">{fmt(totals.calories)}{totals.unknown.calories > 0 && '+'}</p>
          <p className="mt-1 text-sm font-semibold text-navy-900/60">
            {cal !== undefined ? `of ${fmt(cal)} kcal maximum` : 'kcal consumed'}
          </p>
        </div>
        {cal !== undefined && (
          <div className="text-right">
            <p className={cx('text-xl font-extrabold', calOver ? 'text-bad-600' : 'text-ok-600')}>
              {calOver ? `${fmt(totals.calories - cal)} over` : `${fmt(cal - totals.calories)} left`}
            </p>
            <p className="text-xs text-navy-900/60">kcal</p>
          </div>
        )}
      </div>
      {cal !== undefined && <div className="mt-2"><ProgressBar label="Calories progress" value={totals.calories} max={cal} over={calOver} tone="ember" /></div>}
      <div className="mt-2 divide-y divide-ocean-100">
        <Macro label="Protein" value={totals.protein} target={goals?.proteinMin} unit="g" dir="min" unknown={totals.unknown.protein} />
        <Macro label="Carbohydrates" value={totals.carbs} target={goals?.carbMax} unit="g" dir="max" unknown={totals.unknown.carbs} />
        <Macro label="Fat" value={totals.fat} target={goals?.fatMax} unit="g" dir="max" unknown={totals.unknown.fat} />
      </div>
      {count === 0 && <p className="mt-2 text-sm text-navy-900/60">Nothing logged yet. An empty log is "not recorded", not zero.</p>}
      {count > 0 && (
        <Button size="sm" variant={mark?.foodComplete ? 'secondary' : 'ghost'} block className="mt-3" icon={mark?.foodComplete ? 'check' : undefined} onClick={toggleDone}>
          {mark?.foodComplete ? 'Food log complete for today' : "I'm done logging food today"}
        </Button>
      )}
    </Card>
  );
}

function StepsCard({ steps, target, heightCm, distUnit, onEdit }: { steps?: number; target?: number; heightCm?: number; distUnit: 'km' | 'mi'; onEdit: () => void }) {
  const km = steps !== undefined ? stepsToKm(steps, heightCm) : null;
  const remaining = target !== undefined && steps !== undefined ? Math.max(0, target - steps) : undefined;
  return (
    <Card>
      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-lg font-extrabold"><Icon name="steps" className="text-ocean-600" />Steps</h2>
        <Button size="sm" variant="ghost" icon="edit" onClick={onEdit}>{steps === undefined ? 'Enter' : 'Edit'}</Button>
      </div>
      <p className="mt-2 text-3xl font-extrabold">
        {steps === undefined ? '—' : fmt(steps)}
        {target !== undefined && <span className="text-lg font-bold text-navy-900/50"> / {fmt(target)}</span>}
      </p>
      {target !== undefined && (
        <>
          <div className="my-2"><ProgressBar label="Steps progress" value={steps ?? 0} max={target} tone="ok" /></div>
          <p className="text-sm font-bold text-navy-900/70">
            {steps === undefined ? 'Not recorded yet today' : remaining === 0 ? 'Daily target reached' : `${fmt(remaining)} remaining`}
          </p>
        </>
      )}
      {km !== null && <p className="mt-1 text-xs text-navy-900/60">≈ {fmt(distToDisplay(km, distUnit), 1)} {distUnit} (estimated from your height)</p>}
    </Card>
  );
}

const PLAN_LABEL: Record<GoalStatus, { label: string; tone: 'ok' | 'bad' | 'gray' | 'blue' }> = {
  achieved: { label: 'Completed', tone: 'ok' },
  missed: { label: 'Not completed', tone: 'bad' },
  in_progress: { label: 'In progress', tone: 'blue' },
  not_applicable: { label: 'Not scheduled', tone: 'gray' },
  not_recorded: { label: 'Not recorded', tone: 'gray' },
};

function PlanRow({ icon, label, detail, status }: { icon: IconName; label: string; detail: string; status: GoalStatus }) {
  const p = PLAN_LABEL[status];
  return (
    <li className="flex items-center gap-3 py-2.5">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-ocean-100 text-ocean-600"><Icon name={icon} size={20} /></span>
      <div className="min-w-0 flex-1">
        <p className="font-bold">{label}</p>
        <p className="truncate text-xs text-navy-900/60">{detail}</p>
      </div>
      <Chip tone={p.tone}>{p.label}</Chip>
    </li>
  );
}

export function Dashboard() {
  const { profile, today } = useApp();
  const nav = useNavigate();
  const rec = useDayRecords(today);
  const ev = useEvaluation(today);
  const goals = useGoalsFor(today);
  const streaks = useStreaks();
  const weightKg = useLatestWeightKg();
  const [stepsOpen, setStepsOpen] = useState(false);
  const [waterOpen, setWaterOpen] = useState(false);
  const [weightOpen, setWeightOpen] = useState(false);

  const recent = useLiveQuery(async () => {
    const from = addDays(today, -2);
    const [f, w, wo, a] = await Promise.all([
      db.foodEntries.where('date').between(from, today, true, true).toArray(),
      db.hydration.where('date').between(from, today, true, true).toArray(),
      db.workouts.where('date').between(from, today, true, true).toArray(),
      db.activities.where('date').between(from, today, true, true).toArray(),
    ]);
    const items = [
      ...alive(f).map((x) => ({ key: x.id, when: `${x.date} ${x.time}`, icon: 'food' as IconName, text: x.name, sub: x.calories != null ? `${fmt(x.calories)} kcal` : 'calories unknown', at: x.updatedAt, to: '/food' })),
      ...alive(w).map((x) => ({ key: x.id, when: `${x.date} ${x.time}`, icon: 'droplet' as IconName, text: `Water ${fmtMl(x.quantityMl)}`, sub: '', at: x.updatedAt, to: '/food' })),
      ...alive(wo).map((x) => ({ key: x.id, when: `${x.date} ${x.startTime ?? '00:00'}`, icon: 'gym' as IconName, text: x.title, sub: x.status === 'completed' ? 'Completed' : 'In progress', at: x.updatedAt, to: '/gym' })),
      ...alive(a).map((x) => ({ key: x.id, when: `${x.date} ${x.startTime ?? '00:00'}`, icon: 'activity' as IconName, text: x.name, sub: fmtDuration(x.durationMin), at: x.updatedAt, to: '/activity' })),
    ];
    return items.sort((p, q) => q.at.localeCompare(p.at)).slice(0, 6);
  }, [today]);

  const activity = useMemo(() => {
    const acts = rec?.activities ?? [];
    const sports = acts.filter((a) => SPORT_KEYS.has(a.activityKey));
    const walking = acts.filter((a) => a.activityKey === 'walking');
    const other = acts.filter((a) => !SPORT_KEYS.has(a.activityKey) && a.activityKey !== 'walking');
    const sum = (l: typeof acts) => l.reduce((s, a) => s + a.durationMin, 0);
    const cals = acts.filter((a) => a.estimatedCalories != null).reduce((s, a) => s + (a.estimatedCalories ?? 0), 0);
    return { sports, walkingMin: sum(walking), otherMin: sum(other), total: sum(acts), cals, hasCals: acts.some((a) => a.estimatedCalories != null), count: acts.length };
  }, [rec?.activities]);

  const gymDone = (rec?.workouts ?? []).filter((w) => w.status === 'completed').length;
  const gymActive = (rec?.workouts ?? []).some((w) => w.status === 'in_progress');
  const hydTarget = goals?.hydrationTargetMl;

  const message = (() => {
    if (!profile.motivationEnabled || !ev) return '';
    if (ev.status === 'excellent') return 'Everything on target today. Nicely done.';
    if (ev.status === 'needs_attention') return 'Some goals are off track; there is still time to adjust.';
    if ((rec?.food.length ?? 0) === 0) return 'A fresh day. Log your first meal to get going.';
    return 'Steady progress. Keep logging as you go.';
  })();

  if (!rec || !ev) return <div className="py-10 text-center text-white/70">Loading…</div>;

  const quick: { icon: IconName; label: string; run: () => void }[] = [
    { icon: 'food', label: 'Add food', run: () => nav('/food?add=1') },
    { icon: 'droplet', label: 'Add water', run: () => setWaterOpen(true) },
    { icon: 'gym', label: 'Workout', run: () => nav('/gym?add=1') },
    { icon: 'activity', label: 'Activity', run: () => nav('/activity?add=1') },
    { icon: 'steps', label: 'Steps', run: () => setStepsOpen(true) },
    { icon: 'scale', label: 'Weight', run: () => setWeightOpen(true) },
  ];

  const overall = streaks?.overall.current ?? 0;
  const g = (t: string) => goalOf(ev, t);

  return (
    <div className="space-y-4">
      <section>
        <p className="text-sm font-semibold text-white/75">{formatDateLong(today)}</p>
        <h1 className="text-3xl font-extrabold leading-tight">{greeting()}{profile.name ? `, ${profile.name}` : ''}</h1>
        {message && <p className="mt-1 text-white/85">{message}</p>}
        {overall > 0 && (
          <span className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-ember-500 px-3 py-1.5 text-sm font-extrabold text-navy-950">
            <Icon name="flame" size={16} strokeWidth={2.5} />{overall}-day streak
          </span>
        )}
      </section>

      <BackupBanner />

      <section aria-label="Quick actions" className="-mx-4 overflow-x-auto px-4 no-scrollbar">
        <div className="flex gap-2">
          {quick.map((q) => (
            <button key={q.label} type="button" onClick={q.run}
              className="flex min-h-[76px] w-[84px] shrink-0 flex-col items-center justify-center gap-1.5 rounded-2xl bg-white text-xs font-extrabold text-navy-900 shadow-soft active:scale-95">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-ember-500 text-navy-950"><Icon name={q.icon} size={20} /></span>
              {q.label}
            </button>
          ))}
        </div>
      </section>

      <NutritionCard totals={rec.totals} goals={goals} count={rec.food.length} mark={rec.mark} date={today} />
      <StepsCard steps={rec.steps?.stepCount} target={goals?.stepsTarget} heightCm={profile.heightCm} distUnit={profile.distanceUnit} onEdit={() => setStepsOpen(true)} />

      <Card>
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-lg font-extrabold"><Icon name="droplet" className="text-ocean-500" />Hydration</h2>
          <Button size="sm" variant="ghost" icon="plus" onClick={() => setWaterOpen(true)}>Add</Button>
        </div>
        <p className="mt-2 text-3xl font-extrabold">
          {fmtMl(rec.waterMl)}
          {hydTarget !== undefined && <span className="text-lg font-bold text-navy-900/50"> / {fmtMl(hydTarget)}</span>}
        </p>
        {hydTarget !== undefined && (
          <>
            <div className="my-2"><ProgressBar label="Hydration progress" value={rec.waterMl} max={hydTarget} /></div>
            <p className="text-sm font-bold text-navy-900/70">{rec.waterMl >= hydTarget ? 'Daily target reached' : `${fmtMl(hydTarget - rec.waterMl)} remaining`}</p>
          </>
        )}
        <div className="mt-3 flex gap-2">
          {profile.hydrationQuickAddsMl.map((q) => (
            <Button key={q} size="sm" variant="secondary" className="flex-1" onClick={async () => {
              const d = new Date(); const t = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
              await save('hydration', { date: today, time: t, quantityMl: q } as never);
            }}>+{q}</Button>
          ))}
        </div>
      </Card>

      <Card>
        <h2 className="text-lg font-extrabold">Today's activity</h2>
        <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
          <Tile label="Gym" value={gymDone > 0 ? `${gymDone} completed` : gymActive ? 'In progress' : 'None yet'} />
          <Tile label="Sports" value={activity.sports.length ? `${activity.sports.length} · ${fmtDuration(activity.sports.reduce((s, a) => s + a.durationMin, 0))}` : 'None yet'} />
          <Tile label="Walking" value={activity.walkingMin ? fmtDuration(activity.walkingMin) : 'None logged'} />
          <Tile label="Other" value={activity.otherMin ? fmtDuration(activity.otherMin) : 'None logged'} />
          <Tile label="Recorded time" value={activity.total ? fmtDuration(activity.total) : '—'} />
          <Tile label="Active calories (est.)" value={activity.hasCals ? `≈ ${fmt(activity.cals)} kcal` : '—'} />
        </div>
        {weightKg == null && activity.count > 0 && <p className="mt-2 text-xs text-navy-900/60">Record your weight to get calorie estimates for activities.</p>}
      </Card>

      <Card>
        <h2 className="text-lg font-extrabold">Today's plan</h2>
        <ul className="mt-1 divide-y divide-ocean-100">
          <PlanRow icon="gym" label="Gym" detail={g('gym')?.status === 'not_applicable' ? 'Rest day' : gymDone > 0 ? `${gymDone} session completed` : 'Scheduled workout'} status={g('gym')!.status} />
          <PlanRow icon="food" label="Calories" detail={goals?.calorieMax !== undefined ? `${fmt(rec.totals.calories)} / ${fmt(goals.calorieMax)} kcal max` : 'No target set'} status={g('calories')!.status} />
          <PlanRow icon="food" label="Protein" detail={goals?.proteinMin !== undefined ? `${fmt(rec.totals.protein)} / ${fmt(goals.proteinMin)} g min` : 'No target set'} status={g('protein')!.status} />
          <PlanRow icon="steps" label="Steps" detail={goals?.stepsTarget !== undefined ? `${fmt(rec.steps?.stepCount ?? 0)} / ${fmt(goals.stepsTarget)}` : 'No target set'} status={g('steps')!.status} />
          {goals?.hydrationTargetMl !== undefined && <PlanRow icon="droplet" label="Hydration" detail={`${fmtMl(rec.waterMl)} / ${fmtMl(goals.hydrationTargetMl)}`} status={g('hydration')!.status} />}
          {goals?.activityMinutesTarget !== undefined && <PlanRow icon="activity" label="Activity" detail={`${fmt(activity.total)} / ${fmt(goals.activityMinutesTarget)} min`} status={g('activity')!.status} />}
        </ul>
      </Card>

      <section>
        <SectionTitle action={<button className="text-sm font-bold text-ember-300 underline" onClick={() => nav('/calendar')}>Calendar</button>}>Recent</SectionTitle>
        {recent && recent.length > 0 ? (
          <Card className="!p-2">
            <ul className="divide-y divide-ocean-100">
              {recent.map((r) => (
                <li key={r.key}>
                  <button type="button" onClick={() => nav(r.to)} className="flex min-h-[52px] w-full items-center gap-3 px-2 py-2 text-left">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-ocean-100 text-ocean-600"><Icon name={r.icon} size={18} /></span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-bold">{r.text}</span>
                      <span className="block text-xs text-navy-900/60">{r.sub}{r.sub && ' · '}{r.when.slice(5, 10) === today.slice(5) ? 'today' : r.when.slice(5, 10)} {formatTime12(r.when.slice(11, 16))}</span>
                    </span>
                    <Icon name="chevron" size={18} className="text-navy-900/30" />
                  </button>
                </li>
              ))}
            </ul>
          </Card>
        ) : <EmptyState title="No entries yet" hint="Use the quick actions above to log your first food, water, workout or activity." />}
      </section>

      <StepsSheet open={stepsOpen} onClose={() => setStepsOpen(false)} date={today} current={rec.steps?.stepCount} />
      <WaterSheet open={waterOpen} onClose={() => setWaterOpen(false)} date={today} />
      <WeightSheet open={weightOpen} onClose={() => setWeightOpen(false)} date={today} />
    </div>
  );
}

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-ocean-50 p-3">
      <p className="text-xs font-semibold text-navy-900/60">{label}</p>
      <p className="mt-0.5 font-extrabold">{value}</p>
    </div>
  );
}
void round;
