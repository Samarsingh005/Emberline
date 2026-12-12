import { useState } from 'react';
import { Button, Card, Chip, TextInput, useUI } from '../../components/ui';
import { Icon } from '../../components/Icon';
import { useSyncStatus } from '../../services/syncStatus';
import { getSyncUser, signIn, signOut, syncConfigured, syncNow } from '../../services/sync';

const STATE_TEXT: Record<string, { label: string; tone: 'ok' | 'blue' | 'warn' | 'bad' | 'gray' }> = {
  'local-only': { label: 'On this device only', tone: 'gray' }, synced: { label: 'All changes synced', tone: 'ok' }, syncing: { label: 'Syncing…', tone: 'blue' },
  offline: { label: 'Offline', tone: 'warn' }, error: { label: 'Sync problem', tone: 'bad' }, 'signed-out': { label: 'Signed out', tone: 'warn' },
};

export function CloudSection() {
  const s = useSyncStatus();
  const { toast, confirm } = useUI();
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const user = getSyncUser();
  const st = STATE_TEXT[s.state];

  return (
    <Card>
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-lg font-extrabold"><Icon name={s.state === 'synced' ? 'cloud' : 'cloudoff'} className="text-ocean-600" />Cloud sync</h2>
        <Chip tone={st.tone}>{st.label}</Chip>
      </div>

      {!syncConfigured && (
        <p className="mt-2 text-sm text-navy-900/70">Cloud sync is not set up in this build. Your data is saved on this device only, so keep backups (see "Backup &amp; data"). Setup steps are in the README.</p>
      )}

      {syncConfigured && !user.signedIn && (
        <form className="mt-3" onSubmit={async (e) => {
          e.preventDefault(); setBusy(true); setErr(null);
          const m = await signIn(email, pw); setBusy(false);
          if (m) setErr(m); else { setPw(''); toast('Signed in. Syncing…'); }
        }}>
          <p className="mb-2 text-sm text-navy-900/70">Sign in to back up your data and use it on other devices.</p>
          <TextInput label="Email" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
          <TextInput label="Password" type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} required error={err} />
          <Button type="submit" block disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</Button>
        </form>
      )}

      {syncConfigured && user.signedIn && (
        <div className="mt-2 space-y-2 text-sm">
          <p>Signed in as <b>{user.email}</b></p>
          <p className="text-navy-900/70">
            {s.lastSyncedAt ? `Last synced ${new Date(s.lastSyncedAt).toLocaleTimeString()}.` : 'Not synced yet.'}
            {s.pending > 0 && ` ${s.pending} change${s.pending === 1 ? '' : 's'} waiting to upload.`}
          </p>
          {s.message && <p className="rounded-xl bg-bad-100 p-2 text-bad-600">{s.message}</p>}
          <div className="flex gap-2">
            <Button size="sm" variant="secondary" icon="refresh" onClick={() => syncNow()}>Sync now</Button>
            <Button size="sm" variant="ghost" icon="logout" onClick={async () => {
              if (await confirm({ title: 'Sign out?', message: 'Your data stays on this device. Changes made while signed out upload the next time you sign in.', confirmLabel: 'Sign out' })) await signOut();
            }}>Sign out</Button>
          </div>
        </div>
      )}
    </Card>
  );
}
