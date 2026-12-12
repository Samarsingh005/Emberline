import type { MuscleId } from '../../types';

export interface MuscleMeta { id: MuscleId; name: string; color: string; tint: string }

// Each group has an independent colour identity and its own standalone illustration.
export const MUSCLES: MuscleMeta[] = [
  { id: 'chest', name: 'Chest', color: '#e5594d', tint: '#fde3e0' },
  { id: 'back', name: 'Back', color: '#1769c9', tint: '#e3f1fd' },
  { id: 'shoulders', name: 'Shoulders', color: '#f26a14', tint: '#ffe8d6' },
  { id: 'biceps', name: 'Biceps', color: '#7c3aed', tint: '#ede4fd' },
  { id: 'triceps', name: 'Triceps', color: '#db2777', tint: '#fbe1ee' },
  { id: 'forearms', name: 'Forearms', color: '#0d9488', tint: '#d5f3ef' },
  { id: 'core', name: 'Core / Abs', color: '#c98a00', tint: '#fdf0d0' },
  { id: 'quads', name: 'Quadriceps', color: '#15803d', tint: '#dcf5e6' },
  { id: 'hamstrings', name: 'Hamstrings', color: '#0284c7', tint: '#dbf0fb' },
  { id: 'glutes', name: 'Glutes', color: '#a21caf', tint: '#f6dcf8' },
  { id: 'calves', name: 'Calves', color: '#65a30d', tint: '#ebf5d3' },
  { id: 'fullbody', name: 'Full Body', color: '#0b2a5b', tint: '#dbe4f3' },
];

export const MUSCLE_BY_ID = Object.fromEntries(MUSCLES.map((m) => [m.id, m])) as Record<MuscleId, MuscleMeta>;

const W = { stroke: '#fff', strokeWidth: 1.8, fill: 'none', strokeLinecap: 'round' as const, opacity: 0.85 };

function Glyph({ id, c }: { id: MuscleId; c: string }) {
  switch (id) {
    case 'chest': return (<g><path fill={c} d="M23 13c-3-3-10-3-15 1-2 4-1 9 2 12 4 4 10 4 13 1z" /><path fill={c} d="M25 13c3-3 10-3 15 1 2 4 1 9-2 12-4 4-10 4-13 1z" /><path {...W} d="M24 12v18M12 20c3 2 7 2 9 1M36 20c-3 2-7 2-9 1" /></g>);
    case 'back': return (<g><path fill={c} d="M24 6l13 11-5 8c-2 5-5 10-8 15-3-5-6-10-8-15l-5-8z" /><path {...W} d="M24 10v28M24 15c6 2 9 6 9 12M24 15c-6 2-9 6-9 12" /></g>);
    case 'shoulders': return (<g><path fill={c} d="M7 36c0-13 7-23 17-23s17 10 17 23c-5-3-10-5-17-5s-12 2-17 5z" /><path {...W} d="M15 31c1-7 4-12 9-15M25 30c0-6 2-10 6-13M33 33c0-5-1-9-3-12" /></g>);
    case 'biceps': return (<g><circle cx="12" cy="11" r="6" fill={c} /><path d="M12 15l4 18" stroke={c} strokeWidth="9" strokeLinecap="round" /><path d="M17 35l21-5" stroke={c} strokeWidth="11" strokeLinecap="round" /><ellipse cx="27" cy="25" rx="10" ry="6.5" transform="rotate(-12 27 25)" fill={c} /><path {...W} d="M20 23c4-3 10-3 14 0" /></g>);
    case 'triceps': return (<g><path fill={c} d="M10 8c-4 8-3 18 2 26 3 5 8 6 11 3 3 3 8 2 11-3 5-8 6-18 2-26-4 3-8 5-12 5s-10-2-14-5z" /><path {...W} d="M24 14v22M14 14c-1 7 1 13 5 18M34 14c1 7-1 13-5 18" /></g>);
    case 'forearms': return (<g><path fill={c} d="M4 12c11-2 23 2 34 7v10c-11 5-23 9-34 7z" /><rect x="35" y="16" width="9" height="16" rx="4.5" fill={c} /><path {...W} d="M9 19c10 0 19 2 26 5M9 29c10 0 19-2 26-5" /></g>);
    case 'core': return (<g>{[0, 1, 2].map((r) => (<g key={r}><rect x="12" y={8 + r * 11} width="10" height="9" rx="3.5" fill={c} /><rect x="26" y={8 + r * 11} width="10" height="9" rx="3.5" fill={c} /></g>))}<path {...W} d="M24 7v34" /></g>);
    case 'quads': return (<g><path fill={c} d="M16 5h16c3 10 3 20 1 30-1 5-3 8-5 9-3 1-5-1-5-4 0 3-2 5-5 4-2-1-4-4-5-9-2-10-2-20-1-30z" /><path {...W} d="M24 8v28M18 10c-1 8 0 16 3 24M30 10c1 8 0 16-3 24" /></g>);
    case 'hamstrings': return (<g><path fill={c} d="M14 5h20c2 12 1 22-1 31-1 5-4 8-9 8s-8-3-9-8c-2-9-3-19-1-31z" /><path {...W} d="M24 9v30M19 12c0 9 1 16 4 24M29 12c0 9-1 16-4 24" /></g>);
    case 'glutes': return (<g><path fill={c} d="M23 12c-5-4-14-2-16 6-2 8 2 16 9 18 5 1 8-2 8-6z" /><path fill={c} d="M25 12c5-4 14-2 16 6 2 8-2 16-9 18-5 1-8-2-8-6z" /><path {...W} d="M24 14v20M12 20c2-2 5-2 7 0M36 20c-2-2-5-2-7 0" /></g>);
    case 'calves': return (<g><path fill={c} d="M24 4c8 4 11 12 9 21-1 5-4 9-9 19-5-10-8-14-9-19-2-9 1-17 9-21z" /><path {...W} d="M24 10c-4 5-4 11-1 18M24 10c4 5 4 11 1 18M18 18c2 5 4 8 6 12" /></g>);
    case 'fullbody': return (<g><circle cx="24" cy="24" r="17" fill="none" stroke={c} strokeWidth="3.5" /><path fill={c} d="M24 10l4 9h9l-7 6 3 9-9-6-9 6 3-9-7-6h9z" /></g>);
  }
}

export function MuscleIcon({ id, size = 44, plain }: { id: MuscleId; size?: number; plain?: boolean }) {
  const m = MUSCLE_BY_ID[id];
  return (
    <span role="img" aria-label={m.name} className="inline-flex shrink-0 items-center justify-center rounded-2xl" style={{ width: size, height: size, background: plain ? 'transparent' : m.tint }}>
      <svg viewBox="0 0 48 48" width={size * 0.78} height={size * 0.78} aria-hidden="true"><Glyph id={id} c={m.color} /></svg>
    </span>
  );
}

export function MuscleStack({ ids, size = 36, max = 4 }: { ids: MuscleId[]; size?: number; max?: number }) {
  return (
    <span className="inline-flex items-center">
      {ids.slice(0, max).map((id, i) => <span key={id} style={{ marginLeft: i ? -size * 0.22 : 0 }} className="rounded-2xl ring-2 ring-white"><MuscleIcon id={id} size={size} /></span>)}
      {ids.length > max && <span className="ml-1 text-xs font-extrabold text-navy-900/60">+{ids.length - max}</span>}
    </span>
  );
}

export function muscleTitle(ids: MuscleId[]): string {
  if (ids.length === 0) return 'Workout';
  return ids.map((i) => MUSCLE_BY_ID[i].name.split(' ')[0]).join(' + ');
}
