import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Icon } from '../../components/Icon';
import { cx } from '../../utils/format';

export interface RestTimerHandle { start: (sec?: number) => void }

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.max(0, Math.round(s % 60))).padStart(2, '0')}`;

function beep() {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    const o = ctx.createOscillator(); const g = ctx.createGain();
    o.connect(g); g.connect(ctx.destination); o.frequency.value = 880; g.gain.value = 0.08;
    o.start(); setTimeout(() => { o.stop(); ctx.close(); }, 350);
  } catch { /* sound is optional */ }
}

/**
 * Non-blocking rest timer. Uses timestamps (not tick counting) so it stays accurate when
 * the tab is throttled in the background. Vibration/sound are used where the browser supports them.
 */
export const RestTimer = forwardRef<RestTimerHandle, { defaultSec: number; autoStart: boolean; onAutoChange: (v: boolean) => void }>(function RestTimer({ defaultSec, autoStart, onAutoChange }, ref) {
  const [total, setTotal] = useState(defaultSec);
  const [endAt, setEndAt] = useState<number | null>(null);
  const [pausedLeft, setPausedLeft] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState(false);
  const firedRef = useRef(false);

  const running = endAt !== null;
  const left = running ? Math.max(0, (endAt - now) / 1000) : pausedLeft ?? total;

  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [running]);

  useEffect(() => {
    if (running && left <= 0 && !firedRef.current) {
      firedRef.current = true;
      setEndAt(null); setPausedLeft(null); setDone(true);
      try { navigator.vibrate?.([200, 100, 200]); } catch { /* unsupported */ }
      beep();
    }
  }, [running, left]);

  const start = useCallback((sec?: number) => {
    const s = sec ?? total;
    setTotal(s); firedRef.current = false; setDone(false); setPausedLeft(null); setNow(Date.now()); setEndAt(Date.now() + s * 1000); setOpen(true);
  }, [total]);

  useImperativeHandle(ref, () => ({ start }), [start]);

  const pause = () => { setPausedLeft(left); setEndAt(null); };
  const resume = () => { firedRef.current = false; setNow(Date.now()); setEndAt(Date.now() + (pausedLeft ?? total) * 1000); setPausedLeft(null); };
  const reset = () => { setEndAt(null); setPausedLeft(null); setDone(false); firedRef.current = false; };
  const adjust = (d: number) => {
    if (running) setEndAt((e) => (e ?? Date.now()) + d * 1000);
    else if (pausedLeft !== null) setPausedLeft(Math.max(5, pausedLeft + d));
    else setTotal((t) => Math.max(5, t + d));
  };

  const active = running || pausedLeft !== null || done;
  return (
    <div className="fixed inset-x-0 z-30 px-3" style={{ bottom: 'calc(84px + var(--safe-bottom))' }}>
      <div className="mx-auto max-w-2xl">
        {!open && !active ? (
          <button type="button" onClick={() => setOpen(true)} className="ml-auto flex min-h-[48px] items-center gap-2 rounded-full bg-navy-900 px-4 font-extrabold text-white shadow-card">
            <Icon name="timer" size={20} />Rest timer
          </button>
        ) : (
          <div className={cx('anim-rise rounded-3xl p-3 shadow-card', done ? 'bg-ok-500 text-white' : 'bg-navy-900 text-white')} role="timer" aria-live="off">
            <div className="flex items-center gap-3">
              <p className="min-w-[88px] text-4xl font-extrabold tabular-nums" aria-label={`${Math.round(left)} seconds left`}>{mmss(left)}</p>
              <div className="flex flex-1 flex-wrap items-center justify-end gap-2">
                {!running && pausedLeft === null && !done && <button className="flex min-h-[44px] items-center gap-1 rounded-2xl bg-ember-500 px-4 font-extrabold text-navy-950" onClick={() => start()}><Icon name="play" size={18} />Start</button>}
                {running && <button className="flex min-h-[44px] items-center gap-1 rounded-2xl bg-white/20 px-4 font-extrabold" onClick={pause}><Icon name="pause" size={18} />Pause</button>}
                {pausedLeft !== null && <button className="flex min-h-[44px] items-center gap-1 rounded-2xl bg-ember-500 px-4 font-extrabold text-navy-950" onClick={resume}><Icon name="play" size={18} />Resume</button>}
                {done && <span className="font-extrabold">Rest over. Go!</span>}
                <button className="min-h-[44px] rounded-2xl bg-white/20 px-3 font-bold" onClick={() => adjust(-15)} aria-label="Subtract 15 seconds">−15</button>
                <button className="min-h-[44px] rounded-2xl bg-white/20 px-3 font-bold" onClick={() => adjust(15)} aria-label="Add 15 seconds">+15</button>
                <button className="min-h-[44px] rounded-2xl bg-white/20 px-3 font-bold" onClick={reset}>Reset</button>
                <button className="min-h-[44px] rounded-2xl bg-white/10 px-3" aria-label="Close timer" onClick={() => { reset(); setOpen(false); }}><Icon name="x" size={18} /></button>
              </div>
            </div>
            {!running && pausedLeft === null && (
              <div className="mt-2 flex flex-wrap items-center gap-2">
                {[45, 60, 90, 120, 180].map((s) => (
                  <button key={s} onClick={() => { setTotal(s); setDone(false); }} aria-pressed={total === s}
                    className={cx('min-h-[36px] rounded-full px-3 text-sm font-bold', total === s ? 'bg-white text-navy-900' : 'bg-white/15')}>{mmss(s)}</button>
                ))}
                <label className="ml-auto flex items-center gap-2 text-sm font-semibold">
                  <input type="checkbox" checked={autoStart} onChange={(e) => onAutoChange(e.target.checked)} className="h-5 w-5" />Auto-start after a set
                </label>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
});
