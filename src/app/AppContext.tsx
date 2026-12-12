import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../database/db';
import { initDatabase, PROFILE_ID } from '../database/init';
import type { ISODate, Profile } from '../types';
import { logicalToday, setDayStartHour } from '../utils/date';
import { initSync } from '../services/sync';

interface AppCtx { profile: Profile; today: ISODate }
const Ctx = createContext<AppCtx | null>(null);

export function useApp(): AppCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error('AppProvider missing');
  return c;
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [today, setToday] = useState<ISODate>(() => logicalToday());
  const profile = useLiveQuery(() => db.profile.get(PROFILE_ID), []);

  useEffect(() => {
    initDatabase().then(() => { setReady(true); void initSync(); }).catch((e) => setError(String(e?.message ?? e)));
  }, []);

  useEffect(() => { if (profile) { setDayStartHour(profile.dayStartHour); setToday(logicalToday()); } }, [profile?.dayStartHour]); // eslint-disable-line

  useEffect(() => {
    const tick = () => setToday(logicalToday());
    const t = setInterval(tick, 60_000);
    document.addEventListener('visibilitychange', tick);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', tick); };
  }, []);

  if (error) {
    return (
      <div className="mx-auto max-w-md p-6">
        <div className="card p-5">
          <h1 className="text-xl font-extrabold">Storage unavailable</h1>
          <p className="mt-2 text-navy-900/80">Emberline could not open its local database. This can happen in private browsing or when site storage is blocked.</p>
          <p className="mt-2 text-sm text-bad-600">{error}</p>
        </div>
      </div>
    );
  }
  if (!ready || !profile) return <div className="flex min-h-dvh items-center justify-center text-white/80">Loading…</div>;
  return <Ctx.Provider value={{ profile, today }}>{children}</Ctx.Provider>;
}
