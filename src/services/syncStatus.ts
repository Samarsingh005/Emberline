import { useSyncExternalStore } from 'react';

// 'local-only' = cloud sync not configured yet; data is safe in this browser only.
export type SyncState = 'local-only' | 'synced' | 'syncing' | 'offline' | 'error' | 'signed-out';
export interface SyncSnapshot {
  state: SyncState;
  pending: number;
  lastSyncedAt?: string;
  message?: string;
}

let snap: SyncSnapshot = { state: 'local-only', pending: 0 };
const subs = new Set<() => void>();

export function setSync(next: Partial<SyncSnapshot>) {
  snap = { ...snap, ...next };
  subs.forEach((f) => f());
}
export const getSync = () => snap;
export function useSyncStatus(): SyncSnapshot {
  return useSyncExternalStore((cb) => { subs.add(cb); return () => subs.delete(cb); }, getSync, getSync);
}
