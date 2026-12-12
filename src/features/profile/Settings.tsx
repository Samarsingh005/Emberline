import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useNavigate } from 'react-router-dom';
import { Button, Card, Chip, NumberInput, PageHeader, SectionTitle, SelectInput, Segmented, Sheet, TextInput, Toggle, useUI } from '../../components/ui';
import { Icon } from '../../components/Icon';
import { useApp } from '../../app/AppContext';
import { db } from '../../database/db';
import { alive, remove, save } from '../../database/repo';
import { INITIAL_GOALS_FROM, PROFILE_ID } from '../../database/init';
import type { GoalConfiguration, GoalType, Habit, Profile } from '../../types';
import { formatDateShort, logicalToday, isValidDate } from '../../utils/date';
import { fmt, fmtMl } from '../../utils/format';
import { applyBackup, exportJSON, exportZip, parseBackup, resetLocalData, type ImportPreview } from '../../services/backup';
import { CloudSection } from './CloudSection';

const DAYS = [
  { d: 1, l: 'Mon' }, { d: 2, l: 'Tue' }, { d: 3, l: 'Wed' }, { d: 4, l: 'Thu' }, { d: 5, l: 'Fri' }, { d: 6, l: 'Sat' }, { d: 0, l: 'Sun' },
];
const PRIORITY_OPTIONS: { t: GoalType; l: string }[] = [
  { t: 'calories', l: 'Calories' }, { t: 'protein', l: 'Protein' }, { t: 'carbs', l: 'Carbs' }, { t: 'fat', l: 'Fat' },
  { t: 'steps', l: 'Steps' }, { t: 'hydration', l: 'Water' }, { t: 'gym', l: 'Gym' }, { t: 'activity', l: 'Activity' }, { t: 'habits', l: 'Habits' },
];

function Collapsible({ title, children, defaultOpen = false }: { title: string; children: React.ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <Card className="!p-0">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-[56px] w-full items-center justify-between px-4 text-left">
        <span className="text-lg font-extrabold">{title}</span>
        <Icon name="chevrondown" className={open ? 'rotate-180 transition' : 'transition'} />
      </button>
      {open && <div className="border-t border-ocean-100 p-4">{children}</div>}
    </Card>
  );
}

function ProfileForm() {
  const { profile } = useApp();
  const { toast } = useUI();
  const [p, setP] = useState<Profile>(profile);
  const [err, setErr] = useState<Record<string, string>>({});
  const set = <K extends keyof Profile>(k: K, v: Profile[K]) => setP((x) => ({ ...x, [k]: v }));
  const submit = async () => {
    const e: Record<string, string> = {};
    if (p.heightCm != null && !(p.heightCm >= 80 && p.heightCm <= 250)) e.height = 'Height should be between 80 and 250 cm';
    if (p.dateOfBirth && !isValidDate(p.dateOfBirth)) e.dob = 'Enter a valid date';
    if (p.dateOfBirth && p.dateOfBirth > logicalToday()) e.dob = 'Date of birth cannot be in the future';
    setErr(e);
    if (Object.keys(e).length) return;
    await save<Profile>('profile', { ...p, id: PROFILE_ID });
    toast('Profile saved');
  };
  return (
    <>
      <TextInput label="Name (optional)" value={p.name ?? ''} onChange={(e) => set('name', e.target.value || undefined)} />
      <TextInput label="Date of birth (optional)" type="date" value={p.dateOfBirth ?? ''} error={err.dob} onChange={(e) => set('dateOfBirth', e.target.value || undefined)} />
      <NumberInput label="Height" unit="cm" optional value={p.heightCm} error={err.height} onChange={(v) => set('heightCm', v ?? undefined)} hint="Used to estimate distance from steps." />
      <div className="mb-3"><span className="label">Weight unit</span>
        <Segmented label="Weight unit" value={p.weightUnit} onChange={(v) => set('weightUnit', v)} options={[{ value: 'kg', label: 'kg' }, { value: 'lb', label: 'lb' }]} /></div>
      <div className="mb-3"><span className="label">Distance unit</span>
        <Segmented label="Distance unit" value={p.distanceUnit} onChange={(v) => set('distanceUnit', v)} options={[{ value: 'km', label: 'km' }, { value: 'mi', label: 'miles' }]} /></div>
      <Button block onClick={submit}>Save profile</Button>
    </>
  );
}

function GoalsForm() {
  const { today } = useApp();
  const { toast } = useUI();
  const goals = useLiveQuery(async () => alive(await db.goals.toArray()).sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom)), []);
  const current = goals?.find((g) => g.effectiveFrom <= today) ?? goals?.[0];
  const [from, setFrom] = useState(today);
  const [g, setG] = useState<GoalConfiguration | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const loaded = useRef(false);
  useEffect(() => { if (current && !loaded.current) { setG(current); loaded.current = true; } }, [current]);
  if (!g) return null;
  const set = <K extends keyof GoalConfiguration>(k: K, v: GoalConfiguration[K]) => setG((x) => (x ? { ...x, [k]: v } : x));
  const toggle = <T,>(arr: T[], v: T) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);

  const submit = async () => {
    if (!isValidDate(from)) return setErr('Choose a valid effective date');
    const nums = [g.calorieMax, g.proteinMin, g.carbMax, g.fatMax, g.stepsTarget, g.hydrationTargetMl, g.activityMinutesTarget];
    if (nums.some((n) => n != null && !(n > 0))) return setErr('Targets must be greater than zero (leave blank for no target)');
    setErr(null);
    const sameDay = goals?.find((x) => x.effectiveFrom === from);
    const { id: _id, createdAt: _c, updatedAt: _u, deletedAt: _d, ...body } = g; // eslint-disable-line @typescript-eslint/no-unused-vars
    await save<GoalConfiguration>('goals', { ...body, ...(sameDay ? { id: sameDay.id } : {}), effectiveFrom: from } as never);
    toast(`Goals saved, effective ${formatDateShort(from)}`);
  };

  return (
    <>
      <div className="mb-3 flex items-start gap-2 rounded-2xl bg-ocean-50 p-3 text-sm text-navy-900/80">
        <Icon name="info" size={18} className="mt-0.5 shrink-0 text-ocean-600" />
        New goals apply from the date below. Earlier days keep being judged against the goals that were active then.
      </div>
      <TextInput label="Effective from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
      <NumberInput label="Calorie maximum" unit="kcal" optional value={g.calorieMax} onChange={(v) => set('calorieMax', v ?? undefined)} />
      <NumberInput label="Protein minimum" unit="g" optional value={g.proteinMin} onChange={(v) => set('proteinMin', v ?? undefined)} />
      <NumberInput label="Carbohydrate maximum" unit="g" optional value={g.carbMax} onChange={(v) => set('carbMax', v ?? undefined)} />
      <NumberInput label="Fat maximum" unit="g" optional value={g.fatMax} onChange={(v) => set('fatMax', v ?? undefined)} />
      <NumberInput label="Daily steps" unit="steps" optional step="100" value={g.stepsTarget} onChange={(v) => set('stepsTarget', v ?? undefined)} />
      <NumberInput label="Water" unit="ml" optional step="100" value={g.hydrationTargetMl} onChange={(v) => set('hydrationTargetMl', v ?? undefined)} />
      <NumberInput label="Activity minutes" unit="min" optional value={g.activityMinutesTarget} onChange={(v) => set('activityMinutesTarget', v ?? undefined)} />

      <span className="label">Scheduled gym days</span>
      <div className="mb-1 flex flex-wrap gap-2">
        {DAYS.map((d) => {
          const on = g.scheduledWorkoutDays.includes(d.d);
          return (
            <button key={d.d} type="button" aria-pressed={on} onClick={() => set('scheduledWorkoutDays', toggle(g.scheduledWorkoutDays, d.d))}
              className={`min-h-[44px] min-w-[52px] rounded-xl px-3 text-sm font-extrabold ${on ? 'bg-ocean-600 text-white' : 'bg-ocean-100 text-navy-800'}`}>
              {on && '✓ '}{d.l}
            </button>
          );
        })}
      </div>
      <p className="hint mb-3">Days that are not scheduled (Sunday by default) are rest days: never missed, and they don't break a workout streak.</p>

      <span className="label">Priority goals</span>
      <div className="mb-1 flex flex-wrap gap-2">
        {PRIORITY_OPTIONS.map((o) => {
          const on = g.priorityGoals.includes(o.t);
          return (
            <button key={o.t} type="button" aria-pressed={on} onClick={() => set('priorityGoals', toggle(g.priorityGoals, o.t))}
              className={`min-h-[44px] rounded-xl px-3 text-sm font-extrabold ${on ? 'bg-ember-500 text-navy-950' : 'bg-ocean-100 text-navy-800'}`}>
              {on && '✓ '}{o.l}
            </button>
          );
        })}
      </div>
      <p className="hint mb-3">A day is "Excellent" when all priority goals are achieved, and "Needs attention" if a priority goal is missed.</p>
      {err && <p className="err mb-2" role="alert">{err}</p>}
      <Button block onClick={submit}>Save goals</Button>

      {goals && goals.length > 1 && (
        <div className="mt-4">
          <p className="label">Goal history</p>
          <ul className="space-y-1 text-sm">
            {goals.map((x) => (
              <li key={x.id} className="rounded-xl bg-ocean-50 px-3 py-2">
                <span className="font-bold">{x.effectiveFrom <= INITIAL_GOALS_FROM ? 'Initial goals' : `From ${formatDateShort(x.effectiveFrom)}`}:</span>{' '}
                {[x.calorieMax && `${fmt(x.calorieMax)} kcal max`, x.proteinMin && `${fmt(x.proteinMin)} g protein`, x.stepsTarget && `${fmt(x.stepsTarget)} steps`, x.hydrationTargetMl && fmtMl(x.hydrationTargetMl)].filter(Boolean).join(' · ')}
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}

function HabitsForm() {
  const { toast, confirm } = useUI();
  const habits = useLiveQuery(async () => alive(await db.habits.toArray()), []);
  const [name, setName] = useState('');
  const [emoji, setEmoji] = useState('✅');
  const add = async () => {
    if (!name.trim()) return;
    await save<Habit>('habits', { name: name.trim(), emoji: emoji || '✅', active: true });
    setName('');
    toast('Habit added');
  };
  return (
    <>
      <p className="mb-3 text-sm text-navy-900/70">Daily yes/no habits, like "No junk food". A day with no answer is "not recorded", never a failure.</p>
      <ul className="mb-3 space-y-2">
        {habits?.map((h) => (
          <li key={h.id} className="flex items-center gap-2 rounded-2xl bg-ocean-50 p-2 pl-3">
            <span className="text-xl">{h.emoji}</span>
            <span className="min-w-0 flex-1 truncate font-bold">{h.name}</span>
            <Button size="sm" variant="ghost" onClick={() => save<Habit>('habits', { ...h, active: !h.active })}>{h.active ? 'Pause' : 'Resume'}</Button>
            <Button size="sm" variant="ghost" aria-label={`Delete ${h.name}`} icon="trash" onClick={async () => {
              if (await confirm({ title: `Delete "${h.name}"?`, message: 'Its past entries stop appearing in the calendar.', confirmLabel: 'Delete', danger: true })) await remove('habits', h.id);
            }} />
          </li>
        ))}
      </ul>
      <div className="flex gap-2">
        <input aria-label="Emoji" className="input !w-16 text-center" value={emoji} maxLength={2} onChange={(e) => setEmoji(e.target.value)} />
        <input aria-label="Habit name" className="input" placeholder="New habit" value={name} onChange={(e) => setName(e.target.value)} />
        <Button onClick={add} aria-label="Add habit" icon="plus" />
      </div>
    </>
  );
}

function PreferencesForm() {
  const { profile } = useApp();
  const { toast } = useUI();
  const [quick, setQuick] = useState(profile.hydrationQuickAddsMl.join(', '));
  const upd = async (patch: Partial<Profile>) => { await save<Profile>('profile', { ...profile, ...patch }); };
  return (
    <>
      <SelectInput label="Day starts at" value={profile.dayStartHour} onChange={(e) => upd({ dayStartHour: Number(e.target.value) })}>
        {[0, 1, 2, 3, 4, 5, 6].map((h) => <option key={h} value={h}>{h === 0 ? 'Midnight' : `${h}:00 am`}</option>)}
      </SelectInput>
      <p className="hint -mt-2 mb-3">Late-night entries before this time count towards the previous day.</p>
      <NumberInput label="Default rest timer" unit="sec" step="5" value={profile.restTimerDefaultSec} onChange={(v) => v && upd({ restTimerDefaultSec: Math.round(v) })} />
      <TextInput label="Water quick-add amounts (ml)" value={quick} onChange={(e) => setQuick(e.target.value)}
        onBlur={() => {
          const arr = quick.split(',').map((s) => Number(s.trim())).filter((n) => n > 0 && n <= 5000).slice(0, 4);
          if (arr.length) { upd({ hydrationQuickAddsMl: arr }); setQuick(arr.join(', ')); } else { setQuick(profile.hydrationQuickAddsMl.join(', ')); toast('Enter amounts like 150, 250, 500', { tone: 'bad' }); }
        }} hint="Comma separated, up to 4." />
      <NumberInput label="Backup reminder every" unit="days" hint="0 turns reminders off." value={profile.backupReminderDays} onChange={(v) => v !== null && upd({ backupReminderDays: Math.max(0, Math.round(v)) })} />
      <Toggle label="Smart insights" hint="Occasional observations based only on your data" checked={profile.insightsEnabled} onChange={(v) => upd({ insightsEnabled: v })} />
      <Toggle label="Motivational messages" checked={profile.motivationEnabled} onChange={(v) => upd({ motivationEnabled: v })} />
    </>
  );
}

function DataSection() {
  const { profile } = useApp();
  const { toast, confirm } = useUI();
  const fileRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [busy, setBusy] = useState(false);
  const [persisted, setPersisted] = useState<boolean | null>(null);
  useEffect(() => { navigator.storage?.persisted?.().then(setPersisted).catch(() => setPersisted(null)); }, []);

  const run = async (fn: () => Promise<void>, ok: string) => {
    setBusy(true);
    try { await fn(); toast(ok); } catch (e) { toast((e as Error).message || 'Something went wrong', { tone: 'bad' }); } finally { setBusy(false); }
  };

  const pick = async (f?: File) => {
    if (!f) return;
    try { setPreview(await parseBackup(f)); } catch (e) { toast((e as Error).message, { tone: 'bad' }); }
    if (fileRef.current) fileRef.current.value = '';
  };

  const total = preview ? Object.values(preview.counts).reduce((a, b) => a + (b ?? 0), 0) : 0;

  return (
    <>
      <div className="mb-3 rounded-2xl bg-ocean-50 p-3 text-sm text-navy-900/80">
        Your data lives in this browser{' '}
        {persisted === true ? <Chip tone="ok">Storage protected</Chip> : persisted === false ? <Chip tone="warn">Storage may be cleared by the browser</Chip> : null}. Clearing site data or uninstalling the app can erase it, so keep a backup or turn on cloud sync.
        {persisted === false && <Button size="sm" variant="ghost" className="mt-2" onClick={async () => setPersisted(await navigator.storage.persist())}>Ask browser to protect storage</Button>}
      </div>
      <p className="mb-3 text-sm text-navy-900/70">{profile.lastBackupAt ? `Last backup: ${new Date(profile.lastBackupAt).toLocaleString()}` : 'No backup made yet.'}</p>
      <div className="grid gap-2">
        <Button icon="download" disabled={busy} onClick={() => run(exportJSON, 'Backup file saved')}>Export data (JSON)</Button>
        <Button icon="download" variant="secondary" disabled={busy} onClick={() => run(exportZip, 'Backup with images saved')}>Export data with images (ZIP)</Button>
        <Button icon="upload" variant="ghost" disabled={busy} onClick={() => fileRef.current?.click()}>Import a backup…</Button>
        <input ref={fileRef} type="file" accept=".json,.zip,application/json,application/zip" className="hidden" onChange={(e) => pick(e.target.files?.[0])} aria-label="Choose backup file" />
        <Button icon="trash" variant="danger" disabled={busy} onClick={async () => {
          if (await confirm({ title: 'Erase all data on this device?', message: 'This removes every record stored in this browser. Export a backup first. Cloud data, if you use sync, is not touched here.', confirmLabel: 'Erase everything', danger: true })) await resetLocalData();
        }}>Erase local data</Button>
      </div>

      <Sheet open={!!preview} onClose={() => setPreview(null)} title="Import backup"
        footer={preview && (
          <div className="grid gap-2">
            <Button disabled={busy} onClick={() => run(async () => { const r = await applyBackup(preview, 'merge'); setPreview(null); toast(`Merged: ${r.added} added, ${r.updated} updated, ${r.skipped} unchanged`); }, 'Import complete')}>Merge with my data (recommended)</Button>
            <Button variant="danger" disabled={busy} onClick={async () => {
              if (await confirm({ title: 'Replace all data?', message: 'Everything currently on this device will be removed first.', confirmLabel: 'Replace', danger: true }))
                run(async () => { const r = await applyBackup(preview, 'replace'); setPreview(null); toast(`Restored ${r.added} records`); }, 'Restore complete');
            }}>Replace everything with this backup</Button>
          </div>
        )}>
        {preview && (
          <>
            <p className="mb-2 text-sm">Backup from <b>{new Date(preview.file.exportedAt).toLocaleString()}</b> with {fmt(total)} records.</p>
            <ul className="mb-3 grid grid-cols-2 gap-1 text-sm">
              {Object.entries(preview.counts).filter(([, n]) => n).map(([k, n]) => <li key={k} className="flex justify-between rounded-lg bg-ocean-50 px-2 py-1"><span>{k}</span><b>{n}</b></li>)}
            </ul>
            {preview.invalid.length > 0 && (
              <div className="rounded-2xl bg-warn-100 p-3 text-sm">
                <p className="font-bold text-warn-600">{preview.invalid.length} damaged record(s) will be skipped:</p>
                <ul className="mt-1 list-disc pl-5">{preview.invalid.slice(0, 5).map((m) => <li key={m}>{m}</li>)}</ul>
              </div>
            )}
          </>
        )}
      </Sheet>
    </>
  );
}

export default function Settings() {
  const nav = useNavigate();
  return (
    <div className="space-y-3">
      <PageHeader title="Profile & settings" />
      <CloudSection />
      <Collapsible title="Personal profile" defaultOpen><ProfileForm /></Collapsible>
      <Collapsible title="Goals"><GoalsForm /></Collapsible>
      <Collapsible title="Habits"><HabitsForm /></Collapsible>
      <Collapsible title="Preferences"><PreferencesForm /></Collapsible>
      <Collapsible title="Backup & data"><DataSection /></Collapsible>
      <Card>
        <button type="button" className="flex w-full items-center justify-between font-extrabold" onClick={() => nav('/body')}>
          <span className="flex items-center gap-2"><Icon name="scale" />Body weight & measurements</span><Icon name="chevron" />
        </button>
      </Card>
      <SectionTitle>About</SectionTitle>
      <p className="px-1 text-sm text-white/70">Emberline tracks data you enter yourself. Calorie burn and step distance are estimates, not measurements. Nothing here is medical advice.</p>
    </div>
  );
}
