import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Button, Card, EmptyState, KeyValue, NumberInput, PageHeader, RecordCard, SelectInput, Sheet, TextArea, TextInput, useUI } from '../../components/ui';
import { LineTrend } from '../../components/Charts';
import { useApp } from '../../app/AppContext';
import { db } from '../../database/db';
import { alive, remove, save } from '../../database/repo';
import type { BodyMeasurement, MeasurementType } from '../../types';
import { formatDateShort, isValidDate } from '../../utils/date';
import { fmt, round, weightFromDisplay, weightToDisplay } from '../../utils/format';

const TYPES: { v: MeasurementType; l: string }[] = [
  { v: 'weight', l: 'Weight' }, { v: 'waist', l: 'Waist' }, { v: 'chest', l: 'Chest' }, { v: 'arms', l: 'Arms' },
  { v: 'thighs', l: 'Thighs' }, { v: 'hips', l: 'Hips' }, { v: 'custom', l: 'Custom' },
];

export default function Body() {
  const { profile, today } = useApp();
  const { toast } = useUI();
  const unit = profile.weightUnit;
  const rows = useLiveQuery(async () => alive(await db.body.toArray()).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)), []);
  const [filter, setFilter] = useState<MeasurementType>('weight');
  const [editing, setEditing] = useState<BodyMeasurement | 'new' | null>(null);
  const [form, setForm] = useState({ type: 'weight' as MeasurementType, label: '', value: null as number | null, date: today, notes: '' });
  const [err, setErr] = useState<string | null>(null);

  const open = (m: BodyMeasurement | 'new') => {
    setEditing(m);
    setErr(null);
    if (m === 'new') setForm({ type: filter, label: '', value: null, date: today, notes: '' });
    else setForm({ type: m.type, label: m.label ?? '', value: m.type === 'weight' ? round(weightToDisplay(m.value, unit), 2) : m.value, date: m.date, notes: m.notes ?? '' });
  };

  const submit = async () => {
    if (form.value === null || !(form.value > 0)) return setErr('Enter a value above 0');
    if (!isValidDate(form.date) || form.date > today) return setErr('Choose a valid date that is not in the future');
    if (form.type === 'custom' && !form.label.trim()) return setErr('Name the custom measurement');
    const value = form.type === 'weight' ? round(weightFromDisplay(form.value, unit), 3) : form.value;
    if (form.type === 'weight' && !(value >= 20 && value <= 400)) return setErr('That weight looks out of range');
    await save<BodyMeasurement>('body', { ...(editing !== 'new' && editing ? editing : {}), date: form.date, type: form.type, label: form.type === 'custom' ? form.label.trim() : undefined, value, notes: form.notes || undefined } as never);
    toast('Saved');
    setEditing(null);
  };

  const shown = useMemo(() => (rows ?? []).filter((r) => r.type === filter), [rows, filter]);
  const chart = useMemo(() => [...shown].reverse().map((r) => ({ label: formatDateShort(r.date), value: r.type === 'weight' ? round(weightToDisplay(r.value, unit), 1) : r.value })), [shown, unit]);
  const u = (t: MeasurementType) => (t === 'weight' ? unit : t === 'custom' ? '' : 'cm');
  const disp = (m: BodyMeasurement) => `${fmt(m.type === 'weight' ? weightToDisplay(m.value, unit) : m.value, 1)} ${u(m.type)}`.trim();

  return (
    <div className="space-y-3">
      <PageHeader title="Body progress" subtitle="Optional. Single readings fluctuate; watch the trend." right={<Button size="sm" icon="plus" onClick={() => open('new')}>Add</Button>} />
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 no-scrollbar" role="tablist" aria-label="Measurement type">
        {TYPES.map((t) => (
          <button key={t.v} role="tab" aria-selected={filter === t.v} onClick={() => setFilter(t.v)}
            className={`min-h-[40px] shrink-0 rounded-full px-4 text-sm font-extrabold ${filter === t.v ? 'bg-ember-500 text-navy-950' : 'bg-white/15 text-white'}`}>{t.l}</button>
        ))}
      </div>
      {chart.length >= 2 && <Card><LineTrend data={chart} unit={u(filter)} /></Card>}
      {shown.length === 0 ? <EmptyState icon="scale" title="No readings yet" hint="Add a reading to start tracking." /> : (
        <div className="space-y-2">
          {shown.map((m) => (
            <RecordCard key={m.id} label={`${m.type} reading`} accent="#1769c9" onEdit={() => open(m)} onDelete={() => remove('body', m.id)}
              front={() => <div className="flex items-center justify-between"><div><p className="text-xl font-extrabold">{disp(m)}</p><p className="text-sm text-navy-900/60">{m.type === 'custom' ? m.label : m.type}</p></div><p className="text-sm font-bold text-navy-900/60">{formatDateShort(m.date)}</p></div>}
              back={<KeyValue rows={[['Type', m.type === 'custom' ? m.label ?? 'Custom' : m.type], ['Value', disp(m)], ['Date', m.date], ['Notes', m.notes || '—']]} />} />
          ))}
        </div>
      )}
      <Sheet open={!!editing} onClose={() => setEditing(null)} title={editing === 'new' ? 'Add measurement' : 'Edit measurement'} footer={<Button block onClick={submit}>Save</Button>}>
        <SelectInput label="Type" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as MeasurementType })}>
          {TYPES.map((t) => <option key={t.v} value={t.v}>{t.l}</option>)}
        </SelectInput>
        {form.type === 'custom' && <TextInput label="Name" value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} />}
        <NumberInput label="Value" unit={u(form.type)} value={form.value} onChange={(v) => setForm({ ...form, value: v })} error={err} step="0.1" />
        <TextInput label="Date" type="date" max={today} value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
        <TextArea label="Notes (optional)" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
      </Sheet>
    </div>
  );
}
