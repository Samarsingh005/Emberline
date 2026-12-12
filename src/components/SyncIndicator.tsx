import { useNavigate } from 'react-router-dom';
import { Icon, type IconName } from './Icon';
import { useSyncStatus } from '../services/syncStatus';
import { cx } from '../utils/format';

export function SyncIndicator() {
  const s = useSyncStatus();
  const nav = useNavigate();
  const map: Record<string, { label: string; icon: IconName; tone: string }> = {
    'local-only': { label: 'On device', icon: 'cloudoff', tone: 'bg-white/15 text-white' },
    synced: { label: 'Synced', icon: 'cloud', tone: 'bg-ok-500/90 text-white' },
    syncing: { label: 'Syncing', icon: 'refresh', tone: 'bg-ocean-500 text-white' },
    offline: { label: s.pending ? `Offline · ${s.pending}` : 'Offline', icon: 'cloudoff', tone: 'bg-warn-500 text-navy-950' },
    error: { label: 'Sync error', icon: 'alert', tone: 'bg-bad-500 text-white' },
    'signed-out': { label: 'Sign in', icon: 'lock', tone: 'bg-ember-500 text-navy-950' },
  };
  const m = map[s.state];
  return (
    <button type="button" onClick={() => nav('/settings')} aria-label={`Sync status: ${m.label}. Open settings`}
      className={cx('inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-3 text-xs font-extrabold', m.tone)}>
      <Icon name={m.icon} size={15} className={s.state === 'syncing' ? 'animate-spin' : ''} strokeWidth={2.5} />
      {m.label}
    </button>
  );
}
