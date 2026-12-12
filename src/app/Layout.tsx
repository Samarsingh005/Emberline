import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Icon, type IconName } from '../components/Icon';
import { IconButton } from '../components/ui';
import { Logo } from '../components/Logo';
import { SyncIndicator } from '../components/SyncIndicator';
import { cx } from '../utils/format';
import { MilestoneWatcher } from '../features/calendar/MilestoneWatcher';

const TABS: { to: string; label: string; icon: IconName }[] = [
  { to: '/', label: 'Home', icon: 'home' },
  { to: '/food', label: 'Food', icon: 'food' },
  { to: '/gym', label: 'Gym', icon: 'gym' },
  { to: '/activity', label: 'Activity', icon: 'activity' },
  { to: '/calendar', label: 'Calendar', icon: 'calendar' },
];

export function Layout() {
  const nav = useNavigate();
  const loc = useLocation();
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col">
      <header className="sticky top-0 z-30 flex items-center justify-between gap-2 bg-navy-900/80 px-4 pb-2 backdrop-blur-md"
        style={{ paddingTop: 'calc(0.5rem + var(--safe-top))' }}>
        <button type="button" onClick={() => nav('/')} className="flex items-center gap-2" aria-label="Emberline home">
          <Logo size={32} />
          <span className="text-lg font-extrabold tracking-tight">Emberline</span>
        </button>
        <div className="flex items-center gap-2">
          <SyncIndicator />
          <IconButton icon="chart" label="Insights" onClick={() => nav('/insights')} className={loc.pathname === '/insights' ? '!bg-ember-500 !text-navy-950' : ''} />
          <IconButton icon="settings" label="Profile and settings" onClick={() => nav('/settings')} className={loc.pathname === '/settings' ? '!bg-ember-500 !text-navy-950' : ''} />
        </div>
      </header>

      <main className="flex-1 px-4 pb-32 pt-3">
        <Outlet />
      </main>

      <MilestoneWatcher />

      <nav aria-label="Primary" className="fixed inset-x-0 bottom-0 z-40">
        <div className="mx-auto max-w-2xl px-3" style={{ paddingBottom: 'calc(0.5rem + var(--safe-bottom))' }}>
          <ul className="flex items-stretch justify-between rounded-3xl bg-white p-1.5 shadow-card">
            {TABS.map((t) => (
              <li key={t.to} className="flex-1">
                <NavLink to={t.to} end={t.to === '/'}
                  className={({ isActive }) => cx('flex min-h-[56px] flex-col items-center justify-center gap-0.5 rounded-2xl text-[11px] font-extrabold transition',
                    isActive ? 'bg-ember-500 text-navy-950' : 'text-navy-800/70 hover:bg-ocean-100')}>
                  <Icon name={t.icon} size={22} />
                  {t.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </div>
      </nav>
    </div>
  );
}
