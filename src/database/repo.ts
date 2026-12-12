import { db, type TableName } from './db';
import type { BaseRecord } from '../types';
import { nowISO, uid } from '../utils/format';

type AnyRecord = BaseRecord & Record<string, unknown>;

// Lightweight pub/sub so the sync layer can react to local writes.
type Listener = (table: TableName, id: string) => void;
const listeners = new Set<Listener>();
export function onLocalWrite(fn: Listener) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
const emit = (t: TableName, id: string) => listeners.forEach((l) => l(t, id));

function table(name: TableName) {
  return db[name] as unknown as import('dexie').Table<AnyRecord, string>;
}

/** Strip undefined (Dexie keeps them, JSON export drops them; normalise early). */
function clean<T extends object>(o: T): T {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(o)) if (v !== undefined) out[k] = v;
  return out as T;
}

export type NewRecord<T extends BaseRecord> = Omit<T, 'id' | 'createdAt' | 'updatedAt' | 'deletedAt'> &
  Partial<Pick<T, 'id'>>;

/** Insert or update. Returns the saved record. */
export async function save<T extends BaseRecord>(name: TableName, rec: NewRecord<T> | T): Promise<T> {
  const t = table(name);
  const now = nowISO();
  const existing = (rec as T).id ? await t.get((rec as T).id) : undefined;
  const full = clean({
    ...(existing ?? {}),
    ...rec,
    id: (rec as T).id ?? uid(),
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
    deletedAt: null,
  }) as unknown as T;
  await t.put(full as unknown as AnyRecord);
  emit(name, full.id);
  return full;
}

/** Soft delete so deletions sync and can be undone. */
export async function remove(name: TableName, id: string): Promise<void> {
  const t = table(name);
  const now = nowISO();
  await t.update(id, { deletedAt: now, updatedAt: now } as never);
  emit(name, id);
}

export async function restore(name: TableName, id: string): Promise<void> {
  await table(name).update(id, { deletedAt: null, updatedAt: nowISO() } as never);
  emit(name, id);
}

export const alive = <T extends { deletedAt?: string | null }>(rows: T[]): T[] =>
  rows.filter((r) => !r.deletedAt);

export async function getAlive<T extends BaseRecord>(name: TableName, id: string): Promise<T | undefined> {
  const r = (await table(name).get(id)) as unknown as T | undefined;
  return r && !r.deletedAt ? r : undefined;
}

export async function listAll<T extends BaseRecord>(name: TableName): Promise<T[]> {
  return alive((await table(name).toArray()) as unknown as T[]);
}

export async function byDate<T extends BaseRecord>(name: TableName, date: string): Promise<T[]> {
  return alive((await table(name).where('date').equals(date).toArray()) as unknown as T[]);
}

export async function inRange<T extends BaseRecord>(name: TableName, from: string, to: string): Promise<T[]> {
  return alive((await table(name).where('date').between(from, to, true, true).toArray()) as unknown as T[]);
}
