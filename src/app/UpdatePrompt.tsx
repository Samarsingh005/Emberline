import { useRegisterSW } from 'virtual:pwa-register/react';
import { Button } from '../components/ui';

/** Offers a refresh when a new version is cached; local data is never touched by an update. */
export function UpdatePrompt() {
  const { needRefresh: [needRefresh], updateServiceWorker } = useRegisterSW();
  if (!needRefresh) return null;
  return (
    <div className="fixed inset-x-4 z-[60] mx-auto flex max-w-md items-center justify-between gap-3 rounded-2xl bg-white p-3 text-navy-900 shadow-card" style={{ bottom: 'calc(96px + var(--safe-bottom))' }} role="status">
      <span className="text-sm font-bold">A new version is ready.</span>
      <Button size="sm" onClick={() => updateServiceWorker(true)}>Update</Button>
    </div>
  );
}
