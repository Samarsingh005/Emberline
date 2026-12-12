import { useEffect, useState } from 'react';
import { Button, NumberInput, Sheet, TextInput, useUI } from '../../components/ui';
import { save } from '../../database/repo';
import type { BodyMeasurement, DailySteps, HydrationEntry, ISODate } from '../../types';
import { useApp } from '../../app/AppContext';
import { nowTime } from '../../utils/date';
import { fmtMl, weightFromDisplay, weightToDisplay, round } from '../../utils/format';

export function StepsSheet({ open, onClose, date, current }: { open: boolean; onClose: () => void; date: ISODate; current?: number | null }) {
  const { toast } = useUI();
  const [v, setV] = useState<number | null>(current ?? null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { if (open) { setV(current ?? null); setErr(null); } }, [open, current]);
  const submit = async () => {
    if (v === null || v < 0 || !Number.isFinite(v)) return setErr('Enter a step count of 0 or more');
    if (v > 200000) return setErr('That looks too high; please check');
    await save<DailySteps>('steps', { id: date, date, stepCount: Math.round(v) });
    toast('Steps saved');
    onClose();
  };
  return (
    <Sheet open={open} onClose={onClose} title="Today's steps" footer={<Button block onClick={submit}>Save steps</Button>}>
      <p className="mb-3 text-sm text-navy-900/70">Enter your total for the day. Steps are entered manually and kept separate from logged walks.</p>
      <NumberInput label="Total steps" value={v} onChange={setV} error={err} step="1" min={0} placeholder="e.g. 7840" />
    </Sheet>
  );
}

export function WaterSheet({ open, onClose, date, entry }: { open: boolean; onClose: () => void; date: ISODate; entry?: HydrationEntry }) {
  const { profile } = useApp();
  const { toast } = useUI();
  const [ml, setMl] = useState<number | null>(null);
  const [time, setTime] = useState(nowTime());
  const [note, setNote] = useState('');
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (!open) return;
    setMl(entry?.quantityMl ?? null); setTime(entry?.time ?? nowTime()); setNote(entry?.notes ?? ''); setErr(null);
  }, [open, entry]);
  const submit = async (amount: number | null) => {
    if (amount === null || !(amount > 0)) return setErr('Enter an amount above 0');
    if (amount > 5000) return setErr('Max 5000 ml per entry');
    await save<HydrationEntry>('hydration', { ...(entry ?? {}), date: entry?.date ?? date, time, quantityMl: amount, notes: note || undefined } as never);
    toast(`${fmtMl(amount)} ${entry ? 'updated' : 'added'}`);
    onClose();
  };
  return (
    <Sheet open={open} onClose={onClose} title={entry ? 'Edit water entry' : 'Add water'} footer={<Button block onClick={() => submit(ml)}>{entry ? 'Save changes' : 'Add custom amount'}</Button>}>
      {!entry && (
        <div className="mb-4 grid grid-cols-3 gap-2">
          {profile.hydrationQuickAddsMl.map((q) => (
            <Button key={q} variant="secondary" onClick={() => submit(q)}>+{q} ml</Button>
          ))}
        </div>
      )}
      <NumberInput label="Amount" unit="ml" value={ml} onChange={setMl} error={err} step="10" min={0} />
      <TextInput label="Time" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
      <TextInput label="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
    </Sheet>
  );
}

export function WeightSheet({ open, onClose, date }: { open: boolean; onClose: () => void; date: ISODate }) {
  const { profile } = useApp();
  const { toast } = useUI();
  const unit = profile.weightUnit;
  const [v, setV] = useState<number | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { if (open) { setV(null); setErr(null); } }, [open]);
  const submit = async () => {
    if (v === null) return setErr('Enter your weight');
    const kg = weightFromDisplay(v, unit);
    if (!(kg >= 20 && kg <= 400)) return setErr('That weight looks out of range');
    await save<BodyMeasurement>('body', { date, type: 'weight', value: round(kg, 2) });
    toast('Weight recorded');
    onClose();
  };
  return (
    <Sheet open={open} onClose={onClose} title="Record body weight" footer={<Button block onClick={submit}>Save weight</Button>}>
      <NumberInput label="Weight" unit={unit} value={v === null ? null : round(v, 2)} onChange={setV} error={err} step="0.1" hint="Daily weight naturally fluctuates; look at trends, not single days." />
    </Sheet>
  );
}

export { weightToDisplay };
