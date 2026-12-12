import { useNavigate } from 'react-router-dom';
import { useApp } from '../../app/AppContext';
import { Icon } from '../../components/Icon';
import { useSyncStatus } from '../../services/syncStatus';
import { daysBetween, toISODate } from '../../utils/date';

/** Occasional reminder when no recent backup exists and cloud sync isn't confirming data is safe. */
export function BackupBanner() {
  const { profile } = useApp();
  const sync = useSyncStatus();
  const nav = useNavigate();
  if (!profile.backupReminderDays || sync.state === 'synced' || sync.state === 'syncing') return null;
  const last = profile.lastBackupAt ? toISODate(new Date(profile.lastBackupAt)) : toISODate(new Date(profile.createdAt));
  const days = daysBetween(last, toISODate(new Date()));
  if (days < profile.backupReminderDays) return null;
  return (
    <button type="button" onClick={() => nav('/settings')} className="flex w-full items-center gap-3 rounded-2xl bg-warn-100 p-3 text-left text-navy-900">
      <Icon name="download" className="text-warn-600" />
      <span className="text-sm font-bold">
        {profile.lastBackupAt ? `Last backup was ${days} days ago.` : 'You have not made a backup yet.'} Tap to back up your data.
      </span>
    </button>
  );
}
