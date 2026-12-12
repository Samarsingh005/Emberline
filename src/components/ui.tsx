import {
  createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState,
  type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes,
} from 'react';
import { createPortal } from 'react-dom';
import { Icon, type IconName } from './Icon';
import { cx } from '../utils/format';
import type { GoalStatus, DayStatus } from '../types';

/* ---------- Buttons ---------- */
type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'light';
const VARIANTS: Record<Variant, string> = {
  // Navy text on orange keeps contrast above WCAG AA.
  primary: 'bg-ember-500 text-navy-950 hover:bg-ember-400 active:bg-ember-600 shadow-soft',
  secondary: 'bg-ocean-600 text-white hover:bg-ocean-500 active:bg-navy-700',
  ghost: 'bg-transparent text-navy-800 hover:bg-ocean-100 border-2 border-ocean-200',
  light: 'bg-white/15 text-white hover:bg-white/25 border border-white/20',
  danger: 'bg-bad-500 text-white hover:bg-bad-600',
};

export function Button({
  variant = 'primary', size = 'md', icon, children, className, block, ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md' | 'lg'; icon?: IconName; block?: boolean }) {
  const sz = size === 'sm' ? 'px-3 py-2 text-sm min-h-[40px]' : size === 'lg' ? 'px-6 py-4 text-lg min-h-[56px]' : 'px-5 py-3 text-base min-h-[48px]';
  return (
    <button type="button" {...rest}
      className={cx('inline-flex items-center justify-center gap-2 rounded-2xl font-bold transition disabled:opacity-50 disabled:pointer-events-none', VARIANTS[variant], sz, block && 'w-full', className)}>
      {icon && <Icon name={icon} size={size === 'sm' ? 18 : 20} />}
      {children}
    </button>
  );
}

export function IconButton({ icon, label, className, variant = 'light', ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { icon: IconName; label: string; variant?: 'light' | 'ghost' | 'primary' }) {
  const v = variant === 'light' ? 'bg-white/15 text-white hover:bg-white/25' : variant === 'primary' ? 'bg-ember-500 text-navy-950 hover:bg-ember-400' : 'bg-ocean-100 text-navy-800 hover:bg-ocean-200';
  return (
    <button type="button" aria-label={label} title={label} {...rest}
      className={cx('inline-flex h-11 w-11 items-center justify-center rounded-full transition disabled:opacity-50', v, className)}>
      <Icon name={icon} size={20} />
    </button>
  );
}

/* ---------- Layout ---------- */
export function Card({ children, className, ...rest }: { children: ReactNode; className?: string } & React.HTMLAttributes<HTMLDivElement>) {
  return <div {...rest} className={cx('card p-4', className)}>{children}</div>;
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-2 mt-5 flex items-center justify-between px-1">
      <h2 className="text-lg font-extrabold text-white">{children}</h2>
      {action}
    </div>
  );
}

export function EmptyState({ title, hint, action, icon = 'info' }: { title: string; hint?: string; action?: ReactNode; icon?: IconName }) {
  return (
    <div className="card-soft flex flex-col items-center gap-2 px-6 py-8 text-center">
      <Icon name={icon} size={30} className="text-ocean-200" />
      <p className="font-bold">{title}</p>
      {hint && <p className="text-sm text-white/75">{hint}</p>}
      {action}
    </div>
  );
}

export function ProgressBar({ value, max, tone = 'ocean', over, label }: { value: number; max: number; tone?: 'ocean' | 'ember' | 'ok' | 'warn'; over?: boolean; label: string }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  const colour = over ? 'bg-bad-500' : tone === 'ember' ? 'bg-ember-500' : tone === 'ok' ? 'bg-ok-500' : tone === 'warn' ? 'bg-warn-500' : 'bg-ocean-500';
  return (
    <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={Math.min(value, max)}
      className="h-3 w-full overflow-hidden rounded-full bg-ocean-100">
      <div className={cx('h-full rounded-full transition-all duration-500', colour)} style={{ width: `${pct}%` }} />
    </div>
  );
}

export function Chip({ children, tone = 'blue', className }: { children: ReactNode; tone?: 'blue' | 'ember' | 'ok' | 'warn' | 'bad' | 'gray'; className?: string }) {
  const t = {
    blue: 'bg-ocean-100 text-navy-800', ember: 'bg-ember-100 text-ember-600', ok: 'bg-ok-100 text-ok-600',
    warn: 'bg-warn-100 text-warn-600', bad: 'bg-bad-100 text-bad-600', gray: 'bg-gray-100 text-gray-600',
  }[tone];
  return <span className={cx('inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold', t, className)}>{children}</span>;
}

// Status always pairs colour with an icon and text (never colour alone).
export function StatusBadge({ status }: { status: GoalStatus | DayStatus }) {
  const m: Record<string, { label: string; tone: 'ok' | 'warn' | 'bad' | 'gray' | 'blue'; icon: IconName }> = {
    achieved: { label: 'Achieved', tone: 'ok', icon: 'check' },
    excellent: { label: 'Excellent', tone: 'ok', icon: 'check' },
    missed: { label: 'Missed', tone: 'bad', icon: 'x' },
    needs_attention: { label: 'Needs attention', tone: 'bad', icon: 'alert' },
    mixed: { label: 'Mixed', tone: 'warn', icon: 'minus' },
    not_recorded: { label: 'Not recorded', tone: 'gray', icon: 'minus' },
    not_applicable: { label: 'Not applicable', tone: 'gray', icon: 'minus' },
    not_evaluated: { label: 'Not evaluated', tone: 'gray', icon: 'minus' },
    in_progress: { label: 'In progress', tone: 'blue', icon: 'timer' },
  };
  const s = m[status];
  return <Chip tone={s.tone}><Icon name={s.icon} size={14} strokeWidth={3} />{s.label}</Chip>;
}

export function Segmented<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[]; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex gap-1 rounded-2xl bg-ocean-100 p-1">
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={value === o.value} onClick={() => onChange(o.value)}
          className={cx('min-h-[40px] flex-1 rounded-xl px-2 text-sm font-bold transition', value === o.value ? 'bg-white text-navy-900 shadow-soft' : 'text-navy-800/70')}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/* ---------- Form fields ---------- */
export function Field({ label, error, hint, children, htmlFor }: { label: string; error?: string | null; hint?: string; children: ReactNode; htmlFor?: string }) {
  return (
    <div className="mb-3">
      <label className="label" htmlFor={htmlFor}>{label}</label>
      {children}
      {hint && !error && <p className="hint">{hint}</p>}
      {error && <p className="err" role="alert">{error}</p>}
    </div>
  );
}

export function TextInput({ label, error, hint, className, id, ...rest }: InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string | null; hint?: string }) {
  const auto = useId();
  const i = id ?? auto;
  return (
    <Field label={label} error={error} hint={hint} htmlFor={i}>
      <input id={i} className={cx('input', error && 'border-bad-500', className)} {...rest} />
    </Field>
  );
}

/** Numeric input that keeps the raw string so users can type "1." or clear the field. */
export function NumberInput({ label, value, onChange, error, hint, unit, step = 'any', min, placeholder, optional }: {
  label: string; value: number | null | undefined; onChange: (v: number | null) => void; error?: string | null; hint?: string;
  unit?: string; step?: string; min?: number; placeholder?: string; optional?: boolean;
}) {
  const [text, setText] = useState(value == null ? '' : String(value));
  const last = useRef(value);
  useEffect(() => {
    if (value !== last.current && Number(text) !== value) setText(value == null ? '' : String(value));
    last.current = value;
  }, [value]); // eslint-disable-line react-hooks/exhaustive-deps
  const id = useId();
  return (
    <Field label={`${label}${optional ? ' (optional)' : ''}`} error={error} hint={hint} htmlFor={id}>
      <div className="relative">
        <input id={id} className={cx('input', unit && 'pr-14', error && 'border-bad-500')} inputMode="decimal" type="number" step={step} min={min}
          placeholder={placeholder} value={text}
          onChange={(e) => {
            setText(e.target.value);
            const n = e.target.value === '' ? null : Number(e.target.value);
            last.current = n;
            onChange(n !== null && Number.isFinite(n) ? n : null);
          }} />
        {unit && <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-sm font-semibold text-navy-900/50">{unit}</span>}
      </div>
    </Field>
  );
}

export function SelectInput({ label, error, children, id, ...rest }: SelectHTMLAttributes<HTMLSelectElement> & { label: string; error?: string | null }) {
  const auto = useId();
  const i = id ?? auto;
  return (
    <Field label={label} error={error} htmlFor={i}>
      <select id={i} className="input appearance-none" {...rest}>{children}</select>
    </Field>
  );
}

export function TextArea({ label, id, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement> & { label: string }) {
  const auto = useId();
  const i = id ?? auto;
  return (
    <Field label={label} htmlFor={i}>
      <textarea id={i} rows={3} className="input" {...rest} />
    </Field>
  );
}

export function Toggle({ label, checked, onChange, hint }: { label: string; checked: boolean; onChange: (v: boolean) => void; hint?: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)}
      className="mb-3 flex min-h-[48px] w-full items-center justify-between gap-3 rounded-2xl bg-ocean-50 px-4 py-2 text-left">
      <span>
        <span className="block font-semibold text-navy-900">{label}</span>
        {hint && <span className="block text-xs text-navy-900/60">{hint}</span>}
      </span>
      <span className={cx('relative h-7 w-12 shrink-0 rounded-full transition', checked ? 'bg-ok-500' : 'bg-gray-300')}>
        <span className={cx('absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all', checked ? 'left-[22px]' : 'left-0.5')} />
      </span>
    </button>
  );
}

/* ---------- Sheet (modal) ---------- */
export function Sheet({ open, onClose, title, children, footer, tall }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode; tall?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    ref.current?.focus();
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center" role="presentation">
      <div className="anim-fade absolute inset-0 bg-navy-950/70 backdrop-blur-sm" onClick={onClose} />
      <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title}
        className={cx('anim-rise card relative flex w-full max-w-lg flex-col rounded-b-none sm:rounded-b-3xl', tall ? 'h-[92dvh]' : 'max-h-[92dvh]')}>
        <div className="flex items-center justify-between px-5 pb-2 pt-4">
          <h2 className="text-xl font-extrabold">{title}</h2>
          <IconButton icon="x" label="Close" variant="ghost" onClick={onClose} />
        </div>
        <div className="flex-1 overflow-y-auto px-5 pb-4 pt-2">{children}</div>
        {footer && <div className="border-t border-ocean-100 px-5 py-3" style={{ paddingBottom: 'calc(0.75rem + var(--safe-bottom))' }}>{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

/* ---------- Toasts & confirm ---------- */
interface ToastItem { id: number; message: string; tone: 'ok' | 'bad' | 'info'; action?: { label: string; run: () => void } }
interface ConfirmOpts { title: string; message?: string; confirmLabel?: string; danger?: boolean }
interface UICtx {
  toast: (message: string, opts?: { tone?: ToastItem['tone']; action?: ToastItem['action'] }) => void;
  confirm: (o: ConfirmOpts) => Promise<boolean>;
}
const Ctx = createContext<UICtx | null>(null);
export const useUI = () => {
  const c = useContext(Ctx);
  if (!c) throw new Error('UIProvider missing');
  return c;
};

export function UIProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [conf, setConf] = useState<(ConfirmOpts & { resolve: (v: boolean) => void }) | null>(null);
  const idRef = useRef(1);

  const toast = useCallback<UICtx['toast']>((message, opts) => {
    const id = idRef.current++;
    setToasts((t) => [...t, { id, message, tone: opts?.tone ?? 'ok', action: opts?.action }].slice(-2));
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), opts?.action ? 7000 : 3500);
  }, []);
  const confirm = useCallback<UICtx['confirm']>((o) => new Promise((resolve) => setConf({ ...o, resolve })), []);
  const value = useMemo(() => ({ toast, confirm }), [toast, confirm]);

  return (
    <Ctx.Provider value={value}>
      {children}
      {createPortal(
        <div className="pointer-events-none fixed inset-x-0 z-[70] flex flex-col items-center gap-2 px-4" style={{ bottom: 'calc(96px + var(--safe-bottom))' }} aria-live="polite">
          {toasts.map((t) => (
            <div key={t.id} className={cx('anim-pop pointer-events-auto flex max-w-md items-center gap-3 rounded-2xl px-4 py-3 text-sm font-semibold shadow-card',
              t.tone === 'bad' ? 'bg-bad-600 text-white' : t.tone === 'info' ? 'bg-navy-900 text-white' : 'bg-white text-navy-900')}>
              <Icon name={t.tone === 'bad' ? 'alert' : 'check'} size={18} className={t.tone === 'ok' ? 'text-ok-500' : ''} />
              <span>{t.message}</span>
              {t.action && <button className="font-extrabold text-ember-500 underline" onClick={() => { t.action!.run(); setToasts((x) => x.filter((y) => y.id !== t.id)); }}>{t.action.label}</button>}
            </div>
          ))}
        </div>, document.body)}
      {conf && (
        <Sheet open onClose={() => { conf.resolve(false); setConf(null); }} title={conf.title}
          footer={
            <div className="flex gap-3">
              <Button variant="ghost" block onClick={() => { conf.resolve(false); setConf(null); }}>Cancel</Button>
              <Button variant={conf.danger ? 'danger' : 'primary'} block onClick={() => { conf.resolve(true); setConf(null); }}>{conf.confirmLabel ?? 'Confirm'}</Button>
            </div>
          }>
          {conf.message && <p className="text-navy-900/80">{conf.message}</p>}
        </Sheet>
      )}
    </Ctx.Provider>
  );
}

/* ---------- RecordCard: tap = zoomed front, flip = back with details + Edit/Delete ---------- */
export function RecordCard({
  front, back, onEdit, onDelete, accent = '#2b86e6', label, className, actions,
}: {
  actions?: (close: () => void) => ReactNode;
  front: (zoomed: boolean) => ReactNode;
  back: ReactNode;
  onEdit?: () => void;
  onDelete?: () => void | Promise<void>;
  accent?: string;
  label: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [flipped, setFlipped] = useState(false);
  const { confirm } = useUI();
  const close = useCallback(() => { setOpen(false); setFlipped(false); }, []);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    window.addEventListener('keydown', onKey);
    return () => { document.body.style.overflow = prev; window.removeEventListener('keydown', onKey); };
  }, [open, close]);

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label={`Open ${label}`} aria-haspopup="dialog"
        className={cx('card block w-full overflow-hidden p-0 text-left transition active:scale-[.99]', className)}>
        <div className="h-1.5" style={{ background: accent }} />
        <div className="p-4">{front(false)}</div>
      </button>
      {open && createPortal(
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="presentation">
          <div className="anim-fade absolute inset-0 bg-navy-950/75 backdrop-blur-sm" onClick={close} />
          <div role="dialog" aria-modal="true" aria-label={label} className="anim-pop flip-scene relative w-full max-w-md">
            <div className={cx('flip-inner', flipped && 'is-flipped')}>
              <div className="flip-face card overflow-hidden" aria-hidden={flipped}
                style={{ visibility: flipped ? 'hidden' : 'visible', transition: 'visibility 0s linear .27s' }}>
                <div className="h-2" style={{ background: accent }} />
                <div className="p-5">{front(true)}</div>
                <div className="flex gap-2 border-t border-ocean-100 p-3">
                  <Button variant="ghost" block icon="flip" onClick={() => setFlipped(true)}>Details</Button>
                  <Button variant="ghost" onClick={close} aria-label="Close">Close</Button>
                </div>
              </div>
              <div className="flip-face flip-back card flex max-h-[85dvh] flex-col overflow-hidden" aria-hidden={!flipped}
                style={{ visibility: flipped ? 'visible' : 'hidden', transition: 'visibility 0s linear .27s' }}>
                <div className="h-2 shrink-0" style={{ background: accent }} />
                <div className="flex-1 overflow-y-auto p-5">{back}</div>
                {actions && <div className="flex flex-wrap gap-2 border-t border-ocean-100 px-3 pt-3">{actions(close)}</div>}
                <div className="flex gap-2 border-t border-ocean-100 p-3">
                  {onEdit && <Button variant="secondary" block icon="edit" onClick={() => { close(); onEdit(); }}>Edit</Button>}
                  {onDelete && (
                    <Button variant="danger" block icon="trash" onClick={async () => {
                      if (await confirm({ title: 'Delete this entry?', message: 'It will be removed from your summaries and history.', confirmLabel: 'Delete', danger: true })) {
                        await onDelete();
                        close();
                      }
                    }}>Delete</Button>
                  )}
                  <IconButton icon="flip" label="Flip back to front" variant="ghost" onClick={() => setFlipped(false)} />
                </div>
              </div>
            </div>
          </div>
        </div>, document.body)}
    </>
  );
}

export function KeyValue({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
      {rows.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="font-semibold text-navy-900/60">{k}</dt>
          <dd className="text-right font-bold text-navy-900">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

export function PageHeader({ title, subtitle, right }: { title: string; subtitle?: string; right?: ReactNode }) {
  return (
    <div className="mb-3 flex items-start justify-between gap-3">
      <div>
        <h1 className="text-2xl font-extrabold leading-tight">{title}</h1>
        {subtitle && <p className="text-sm text-white/75">{subtitle}</p>}
      </div>
      {right}
    </div>
  );
}
