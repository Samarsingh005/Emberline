import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useSearchParams } from 'react-router-dom';
import { Button, Card, Chip, EmptyState, KeyValue, NumberInput, PageHeader, RecordCard, Segmented, SectionTitle, Sheet, TextArea, TextInput, useUI } from '../../components/ui';
import { Icon } from '../../components/Icon';
import { FullImage, ImagePicker, Thumb } from '../../components/ImagePicker';
import { useApp } from '../../app/AppContext';
import { db } from '../../database/db';
import { alive, remove, save } from '../../database/repo';
import type { ActivityEntry, CustomActivityType, DailySteps, Intensity, ISODate } from '../../types';
import { ACTIVITIES, SPORT_KEYS, estimateCalories, stepsToKm, type ActivityDef } from '../../calculations/activity';
import { addDays, formatDateLong, formatDateShort, formatTime12, isValidDate, minutesBetween, nowTime, startOfMonth, startOfWeek } from '../../utils/date';
import { distFromDisplay, distToDisplay, fmt, fmtDuration, round } from '../../utils/format';
import { deleteImages } from '../../services/images';
import { StepsSheet } from '../dashboard/quickSheets';

const INTENSITIES: { value: Intensity; label: string }[] = [{ value: 'low', label: 'Light' }, { value: 'moderate', label: 'Moderate' }, { value: 'high', label: 'Hard' }];

function useActivityDefs(): ActivityDef[] {
  const custom = useLiveQuery(async () => alive(await db.activityTypes.toArray()), []);
  return useMemo(() => [...ACTIVITIES, ...(custom ?? []).map((c) => ({ key: c.id, name: c.name, emoji: c.emoji, met: c.met }))], [custom]);
}

/** Latest recorded weight on or before the date, else the nearest known weight. */
async function weightFor(date: ISODate): Promise<number | null> {
  const rows = alive(await db.body.where('type').equals('weight').toArray()).sort((a, b) => b.date.localeCompare(a.date));
  return (rows.find((r) => r.date <= date) ?? rows[rows.length - 1])?.value ?? null;
}

function CustomTypeForm({ open, onClose, onSaved }: { open: boolean; onClose: () => void; onSaved: (c: CustomActivityType) => void }) {
  const [name, setName] = useState('');
  const [emoji, setEmoji] = useState('🏅');
  const [met, setMet] = useState<number | null>(5);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { if (open) { setName(''); setEmoji('🏅'); setMet(5); setErr(null); } }, [open]);
  const submit = async () => {
    if (!name.trim()) return setErr('Enter a name');
    if (!met || met < 1 || met > 20) return setErr('MET should be between 1 and 20');
    const c = await save<CustomActivityType>('activityTypes', { name: name.trim(), emoji: emoji || '🏅', met: { low: round(met * 0.8, 1), moderate: met, high: round(met * 1.25, 1) } });
    onSaved(c);
  };
  return (
    <Sheet open={open} onClose={onClose} title="New activity type" footer={<Button block onClick={submit}>Save type</Button>}>
      <TextInput label="Name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Squash" />
      <TextInput label="Emoji" value={emoji} maxLength={2} onChange={(e) => setEmoji(e.target.value)} />
      <NumberInput label="Typical effort (MET)" value={met} onChange={setMet} error={err} hint="Moderate effort MET value. Walking ≈ 3.5, badminton ≈ 5.5, running ≈ 9.8. Used only to estimate calories." />
    </Sheet>
  );
}

function ActivityForm({ open, onClose, entry }: { open: boolean; onClose: () => void; entry?: ActivityEntry }) {
  const { profile, today } = useApp();
  const { toast } = useUI();
  const defs = useActivityDefs();
  const [key, setKey] = useState('walking');
  const [date, setDate] = useState<ISODate>(today);
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [dur, setDur] = useState<number | null>(null);
  const [dist, setDist] = useState<number | null>(null);
  const [inten, setInten] = useState<Intensity>('moderate');
  const [notes, setNotes] = useState('');
  const [images, setImages] = useState<string[]>([]);
  const [orig, setOrig] = useState<string[]>([]);
  const [newType, setNewType] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const weight = useLiveQuery(() => weightFor(date), [date]);

  useEffect(() => {
    if (!open) return;
    setErr(null);
    if (entry) {
      setKey(entry.activityKey); setDate(entry.date); setStart(entry.startTime ?? ''); setEnd(entry.endTime ?? ''); setDur(entry.durationMin);
      setDist(entry.distanceKm == null ? null : round(distToDisplay(entry.distanceKm, profile.distanceUnit), 2)); setInten(entry.intensity); setNotes(entry.notes ?? ''); setImages(entry.imageIds ?? []); setOrig(entry.imageIds ?? []);
    } else { setKey('walking'); setDate(today); setStart(''); setEnd(''); setDur(null); setDist(null); setInten('moderate'); setNotes(''); setImages([]); setOrig([]); }
  }, [open, entry, today, profile.distanceUnit]);

  const def = defs.find((d) => d.key === key) ?? defs[0];
  // Duration follows start/end when both are set.
  useEffect(() => { if (start && end) setDur(minutesBetween(start, end)); }, [start, end]);
  const est = def && dur && dur > 0 ? estimateCalories(def.met[inten], weight, dur) : null;

  const close = async () => { const added = images.filter((i) => !orig.includes(i)); if (added.length) await deleteImages(added); onClose(); };

  const submit = async () => {
    if (!isValidDate(date) || date > today) return setErr('Choose a valid date that is not in the future');
    if (!dur || dur <= 0) return setErr('Enter how long it lasted');
    if (dur > 24 * 60) return setErr('Duration cannot exceed 24 hours');
    if (dist !== null && dist < 0) return setErr('Distance cannot be negative');
    await save<ActivityEntry>('activities', {
      ...(entry ?? {}), activityKey: def.key, name: def.name, emoji: def.emoji, date, startTime: start || undefined, endTime: end || undefined,
      durationMin: Math.round(dur), distanceKm: dist == null ? null : round(distFromDisplay(dist, profile.distanceUnit), 3), intensity: inten,
      estimatedCalories: est == null ? null : Math.round(est), notes: notes.trim() || undefined, imageIds: images.length ? images : undefined,
    } as never);
    const removed = orig.filter((i) => !images.includes(i));
    if (removed.length) await deleteImages(removed);
    toast(entry ? 'Activity updated' : 'Activity logged');
    onClose();
  };

  return (
    <>
      <Sheet open={open} onClose={close} title={entry ? 'Edit activity' : 'Log activity'} tall footer={<Button block onClick={submit}>{entry ? 'Save changes' : 'Save activity'}</Button>}>
        <span className="label">Activity</span>
        <div className="mb-3 flex flex-wrap gap-2">
          {defs.map((d) => (
            <button key={d.key} type="button" aria-pressed={key === d.key} onClick={() => setKey(d.key)}
              className={`flex min-h-[44px] items-center gap-1.5 rounded-full px-3 text-sm font-extrabold ${key === d.key ? 'bg-ocean-600 text-white' : 'bg-ocean-100 text-navy-800'}`}><span aria-hidden>{d.emoji}</span>{d.name}</button>
          ))}
          <button type="button" onClick={() => setNewType(true)} className="flex min-h-[44px] items-center gap-1 rounded-full border-2 border-dashed border-ocean-300 px-3 text-sm font-extrabold text-ocean-600"><Icon name="plus" size={16} />New type</button>
        </div>
        {key === 'walking' && <p className="mb-3 rounded-xl bg-ocean-50 p-2 text-xs text-navy-900/70">Logging a walk records its time and distance only. It does <b>not</b> add to your step count; enter steps separately.</p>}
        <TextInput label="Date" type="date" max={today} value={date} onChange={(e) => setDate(e.target.value)} />
        <div className="grid grid-cols-2 gap-3">
          <TextInput label="Start (optional)" type="time" value={start} onChange={(e) => setStart(e.target.value)} />
          <TextInput label="End (optional)" type="time" value={end} onChange={(e) => setEnd(e.target.value)} />
        </div>
        <NumberInput label="Duration" unit="min" value={dur} onChange={(v) => { setDur(v); setEnd(''); }} step="1" hint={start && end ? 'Calculated from start and end time.' : undefined} />
        <NumberInput label="Distance" optional unit={profile.distanceUnit} value={dist} onChange={setDist} step="0.1" />
        <span className="label">Intensity</span>
        <div className="mb-3"><Segmented<Intensity> label="Intensity" value={inten} onChange={setInten} options={INTENSITIES} /></div>
        <div className="mb-3 rounded-2xl bg-ember-100 p-3">
          <p className="text-sm font-bold text-navy-900">Estimated calories: {est == null ? <span className="font-semibold">not available</span> : `≈ ${fmt(est)} kcal`}</p>
          <p className="text-xs text-navy-900/70">{weight == null ? 'Record your body weight (Settings → Body) to get an estimate. ' : `Based on ${fmt(weight, 1)} kg and typical effort for ${def?.name ?? 'this activity'}. `}It is an estimate, not a measurement.</p>
        </div>
        <TextArea label="Notes (optional)" value={notes} onChange={(e) => setNotes(e.target.value)} />
        <ImagePicker ids={images} onChange={setImages} />
        {err && <p className="err" role="alert">{err}</p>}
      </Sheet>
      <CustomTypeForm open={newType} onClose={() => setNewType(false)} onSaved={(c) => { setKey(c.id); setNewType(false); }} />
    </>
  );
}

function Summary({ today }: { today: ISODate }) {
  const [range, setRange] = useState<'week' | 'month'>('week');
  const from = range === 'week' ? startOfWeek(today) : startOfMonth(today);
  const { profile } = useApp();
  const rows = useLiveQuery(async () => alive(await db.activities.where('date').between(from, today, true, true).toArray()), [from, today]);
  if (!rows) return null;
  const sum = (l: ActivityEntry[]) => l.reduce((s, a) => s + a.durationMin, 0);
  const sports = rows.filter((a) => SPORT_KEYS.has(a.activityKey));
  const byKey = (k: string) => sum(rows.filter((a) => a.activityKey === k));
  const walks = rows.filter((a) => a.activityKey === 'walking');
  const walkKm = walks.reduce((s, a) => s + (a.distanceKm ?? 0), 0);
  const kcal = rows.reduce((s, a) => s + (a.estimatedCalories ?? 0), 0);
  const freq = new Map<string, { n: number; emoji: string }>();
  for (const a of rows) freq.set(a.name, { n: (freq.get(a.name)?.n ?? 0) + 1, emoji: a.emoji });
  const top = [...freq.entries()].sort((a, b) => b[1].n - a[1].n)[0];
  const activeDays = new Set(rows.map((a) => a.date)).size;
  return (
    <Card>
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 className="text-lg font-extrabold">Summary</h2>
        <div className="w-40"><Segmented<'week' | 'month'> label="Range" value={range} onChange={setRange} options={[{ value: 'week', label: 'Week' }, { value: 'month', label: 'Month' }]} /></div>
      </div>
      {rows.length === 0 ? <p className="text-sm text-navy-900/60">Nothing logged this {range} yet.</p> : (
        <div className="grid grid-cols-2 gap-2 text-sm">
          <Tile l="Sports time" v={fmtDuration(sum(sports))} />
          <Tile l="Walking" v={`${fmtDuration(sum(walks))}${walkKm ? ` · ${fmt(distToDisplay(walkKm, profile.distanceUnit), 1)} ${profile.distanceUnit}` : ''}`} />
          <Tile l="Badminton" v={fmtDuration(byKey('badminton'))} />
          <Tile l="Pickleball" v={fmtDuration(byKey('pickleball'))} />
          <Tile l="Active days" v={`${activeDays} of ${range === 'week' ? 7 : 'the month'}`} />
          <Tile l="Calories (est.)" v={kcal ? `≈ ${fmt(kcal)} kcal` : '—'} />
          {top && <div className="col-span-2 rounded-2xl bg-ocean-50 p-3"><p className="text-xs font-semibold text-navy-900/60">Most frequent</p><p className="font-extrabold">{top[1].emoji} {top[0]} · {top[1].n}×</p></div>}
        </div>
      )}
    </Card>
  );
}
const Tile = ({ l, v }: { l: string; v: string }) => <div className="rounded-2xl bg-ocean-50 p-3"><p className="text-xs font-semibold text-navy-900/60">{l}</p><p className="font-extrabold">{v}</p></div>;

function StepsSection({ today }: { today: ISODate }) {
  const { profile } = useApp();
  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(today, -i)), [today]);
  const steps = useLiveQuery(async () => new Map(alive(await db.steps.where('date').anyOf(days).toArray()).map((s) => [s.date, s])), [days]);
  const [sel, setSel] = useState<ISODate | null>(null);
  return (
    <section>
      <SectionTitle>Daily steps</SectionTitle>
      <Card className="!p-2">
        <ul className="divide-y divide-ocean-100">
          {days.map((d) => {
            const s = steps?.get(d);
            const km = s ? stepsToKm(s.stepCount, profile.heightCm) : null;
            return (
              <li key={d}>
                <button type="button" onClick={() => setSel(d)} className="flex min-h-[52px] w-full items-center justify-between gap-2 px-2 text-left" aria-label={`Edit steps for ${formatDateShort(d)}`}>
                  <span className="font-bold">{d === today ? 'Today' : formatDateShort(d)}</span>
                  <span className="text-right"><span className="font-extrabold">{s ? fmt(s.stepCount) : <span className="font-semibold text-navy-900/40">not recorded</span>}</span>{km != null && <span className="block text-xs text-navy-900/50">≈ {fmt(distToDisplay(km, profile.distanceUnit), 1)} {profile.distanceUnit}</span>}</span>
                  <Icon name="edit" size={16} className="text-navy-900/40" />
                </button>
              </li>
            );
          })}
        </ul>
      </Card>
      <p className="mt-1 px-1 text-xs text-white/70">Steps are entered by hand and stored separately from logged walks, so nothing is counted twice.</p>
      <StepsSheet open={!!sel} onClose={() => setSel(null)} date={sel ?? today} current={sel ? steps?.get(sel)?.stepCount : undefined} />
    </section>
  );
}

export default function Activities() {
  const { today } = useApp();
  const [params, setParams] = useSearchParams();
  const [form, setForm] = useState<{ entry?: ActivityEntry } | null>(null);
  const [limit, setLimit] = useState(20);
  const rows = useLiveQuery(async () => alive(await db.activities.toArray()).sort((a, b) => (b.date + (b.startTime ?? '') + b.createdAt).localeCompare(a.date + (a.startTime ?? '') + a.createdAt)), []);
  useEffect(() => { if (params.get('add')) { setForm({}); setParams({}, { replace: true }); } }, [params, setParams]);

  const groups = useMemo(() => {
    const m = new Map<string, ActivityEntry[]>();
    for (const a of (rows ?? []).slice(0, limit)) (m.get(a.date) ?? m.set(a.date, []).get(a.date)!).push(a);
    return [...m.entries()];
  }, [rows, limit]);

  return (
    <div className="space-y-3">
      <PageHeader title="Activities" right={<Button icon="plus" onClick={() => setForm({})}>Log</Button>} />
      <Summary today={today} />
      <StepsSection today={today} />
      <SectionTitle>History</SectionTitle>
      {rows?.length === 0 && <EmptyState icon="activity" title="No activities yet" hint="Log a walk, game or any other activity." action={<Button icon="plus" onClick={() => setForm({})}>Log activity</Button>} />}
      {groups.map(([date, list]) => (
        <section key={date}>
          <p className="mb-1 px-1 text-sm font-bold text-white/75">{date === today ? 'Today' : formatDateLong(date)}</p>
          <div className="space-y-2">
            {list.map((a) => (
              <RecordCard key={a.id} label={a.name} accent="#4aa3f0" onEdit={() => setForm({ entry: a })} onDelete={async () => { await remove('activities', a.id); await deleteImages(a.imageIds); }}
                front={(z) => (
                  <div className="flex items-center gap-3">
                    {a.imageIds?.[0] ? <Thumb id={a.imageIds[0]} size={z ? 80 : 52} /> : <span className={`flex items-center justify-center rounded-2xl bg-ocean-100 ${z ? 'h-20 w-20 text-4xl' : 'h-[52px] w-[52px] text-2xl'}`} aria-hidden>{a.emoji}</span>}
                    <div className="min-w-0 flex-1"><p className={`truncate font-extrabold ${z ? 'text-xl' : ''}`}>{a.name}</p><p className="text-sm text-navy-900/60">{formatDateShort(a.date)} · {fmtDuration(a.durationMin)}</p></div>
                    <div className="text-right"><p className={`font-extrabold ${z ? 'text-2xl' : ''}`}>{a.estimatedCalories == null ? '—' : `≈ ${fmt(a.estimatedCalories)}`}</p><p className="text-xs text-navy-900/60">kcal (est.)</p></div>
                  </div>
                )}
                back={(
                  <div>
                    <h3 className="mb-3 text-lg font-extrabold">{a.emoji} {a.name}</h3>
                    {a.imageIds?.length ? <div className="mb-3 space-y-2">{a.imageIds.map((i) => <FullImage key={i} id={i} />)}</div> : null}
                    <KeyValue rows={[
                      ['Date', formatDateLong(a.date)], ['Time', a.startTime ? `${formatTime12(a.startTime)}${a.endTime ? ` – ${formatTime12(a.endTime)}` : ''}` : '—'],
                      ['Duration', fmtDuration(a.durationMin)], ['Distance', a.distanceKm == null ? '—' : `${fmt(a.distanceKm, 2)} km`],
                      ['Intensity', INTENSITIES.find((i) => i.value === a.intensity)?.label ?? a.intensity], ['Calories', a.estimatedCalories == null ? 'not estimated' : `≈ ${fmt(a.estimatedCalories)} kcal`],
                    ]} />
                    <p className="mt-2 text-xs text-navy-900/60">Calories are an estimate from MET values and your weight, not a measurement.</p>
                    {a.notes && <p className="mt-3 rounded-xl bg-ocean-50 p-3 text-sm">{a.notes}</p>}
                  </div>
                )} />
            ))}
          </div>
        </section>
      ))}
      {(rows?.length ?? 0) > limit && <Button block variant="light" onClick={() => setLimit(limit + 20)}>Show more</Button>}
      {form && <ActivityForm open onClose={() => setForm(null)} entry={form.entry} />}
    </div>
  );
}

void Chip; void nowTime; void isValidDate; void ({} as DailySteps);
