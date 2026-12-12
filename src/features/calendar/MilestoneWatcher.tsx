import { useEffect, useState } from 'react';
import { Button } from '../../components/ui';
import { Icon } from '../../components/Icon';
import { db } from '../../database/db';
import { save } from '../../database/repo';
import { useStreaks } from '../../hooks/useData';
import { milestoneId } from '../../calculations/streaks';
import type { MilestoneAck, StreakType } from '../../types';
import { nowISO } from '../../utils/format';

const LABEL: Record<StreakType, string> = { overall: 'Daily goals', workout: 'Workout', nutrition: 'Nutrition', steps: 'Steps', habits: 'Habits' };
const MESSAGE: Record<number, string> = {
  3: 'Three in a row. The habit is taking shape.',
  7: 'A full week of consistency. Well done.',
  14: 'Two weeks strong. This is becoming routine.',
  30: 'Thirty days. That is real discipline.',
  60: 'Sixty days. Remarkable consistency.',
};

interface Pending { type: StreakType; milestone: number; start: string }

/**
 * Shows a milestone celebration exactly once per streak run and milestone (BR-017).
 * Acknowledgements are stored, so reloading never repeats a popup.
 */
export function MilestoneWatcher() {
  const streaks = useStreaks();
  const [queue, setQueue] = useState<Pending[]>([]);

  useEffect(() => {
    if (!streaks) return;
    (async () => {
      const acked = new Set((await db.milestones.toArray()).filter((m) => !m.deletedAt).map((m) => m.id));
      const fresh: Pending[] = [];
      const silent: Pending[] = [];
      for (const [type, s] of Object.entries(streaks) as [StreakType, (typeof streaks)[StreakType]][]) {
        if (!s.currentStart) continue;
        const missing = s.reached.filter((m) => !acked.has(milestoneId(type, s.currentStart!, m)));
        if (!missing.length) continue;
        const top = Math.max(...missing);
        fresh.push({ type, milestone: top, start: s.currentStart });
        for (const m of missing) if (m !== top) silent.push({ type, milestone: m, start: s.currentStart });
      }
      for (const p of silent) await ack(p); // lower milestones are recorded without a popup
      setQueue((q) => [...q, ...fresh.filter((f) => !q.some((x) => x.type === f.type && x.milestone === f.milestone && x.start === f.start))]);
    })();
  }, [streaks]);

  const ack = (p: Pending) => save<MilestoneAck>('milestones', { id: milestoneId(p.type, p.start, p.milestone), streakType: p.type, streakStart: p.start, milestone: p.milestone, shownAt: nowISO() });

  const current = queue[0];
  if (!current) return null;
  const dismiss = async () => { await ack(current); setQueue((q) => q.slice(1)); };

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center p-6" role="dialog" aria-modal="true" aria-label="Streak milestone">
      <div className="anim-fade absolute inset-0 bg-navy-950/80 backdrop-blur-sm" onClick={dismiss} />
      <div className="anim-pop card relative w-full max-w-sm overflow-hidden p-6 text-center">
        <div className="absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-ember-100 to-transparent" aria-hidden />
        <span className="anim-flame relative text-ember-500"><Icon name="flame" size={84} strokeWidth={1.6} /></span>
        <p className="relative mt-1 text-5xl font-extrabold text-ember-600">{current.milestone}</p>
        <h2 className="relative text-xl font-extrabold">{current.milestone}-day {LABEL[current.type].toLowerCase()} streak</h2>
        <p className="relative mt-2 text-navy-900/75">{MESSAGE[current.milestone] ?? 'Great consistency.'}</p>
        <Button block className="relative mt-5" onClick={dismiss}>Keep going</Button>
      </div>
    </div>
  );
}
