import type { SupabaseClient } from '@supabase/supabase-js';
import { db, TABLE_NAMES, type TableName } from '../database/db';
import { onLocalWrite } from '../database/repo';
import { setSync } from './syncStatus';

/**
 * Cloud sync (Supabase). Local-first: the app always reads and writes IndexedDB; this layer
 * pushes local changes (outbox) and pulls remote changes in the background.
 * Conflict rule: last write wins by the record's own updatedAt.
 * Inactive (status "On device") until VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY are provided.
 */
const URL = import.meta.env.VITE_SUPABASE_URL;
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;
export const syncConfigured = Boolean(URL && KEY);

type AnyTable = import('dexie').Table<Record<string, any>, string>;
const tbl = (n: TableName) => db[n] as unknown as AnyTable;
const BUCKET = 'attachments';

let client: SupabaseClient | null = null;
let userId: string | null = null;
let userEmail: string | null = null;
let running = false;
let rerun = false;
let pushTimer: ReturnType<typeof setTimeout> | undefined;
let tsCounter = 0;

export const getSyncUser = () => ({ email: userEmail, signedIn: !!userId });
const lsKey = (k: string) => `emberline.sync.${userId}.${k}`;
const lsGet = (k: string) => { try { return localStorage.getItem(lsKey(k)); } catch { return null; } };
const lsSet = (k: string, v: string) => { try { localStorage.setItem(lsKey(k), v); } catch { /* optional */ } };

/** Defaults created by the app itself on every device. They must never overwrite real remote data. */
function isPristineDefault(table: TableName, r: Record<string, any>): boolean {
  if (r.createdAt !== r.updatedAt) return false;
  return (table === 'profile' && r.id === 'profile') || (table === 'goals' && r.id === 'goals-default')
    || (table === 'foods' && String(r.id).startsWith('seed-')) || (table === 'templates' && String(r.id).startsWith('tpl-'))
    || (table === 'habits' && r.id === 'habit-no-junk-food') || (table === 'kv' && r.id === 'seedVersion');
}

async function refreshPending() {
  setSync({ pending: await db.outbox.count() });
}

async function enqueue(table: TableName, id: string) {
  await db.outbox.put({ key: `${table}:${id}`, table, id, ts: Date.now() * 1000 + (tsCounter++ % 1000) });
  void refreshPending();
  schedulePush();
}

function schedulePush() {
  if (!userId) return;
  clearTimeout(pushTimer);
  pushTimer = setTimeout(() => void syncNow(), 2000);
}

function stripBlobs(r: Record<string, any>) {
  const { blob: _b, thumb: _t, ...rest } = r; // eslint-disable-line @typescript-eslint/no-unused-vars
  return { ...rest, hasThumb: !!r.thumb };
}

async function push() {
  const sb = client!;
  const items = await db.outbox.toArray();
  if (!items.length) return;
  const rows: { user_id: string; table_name: string; id: string; data: unknown; deleted: boolean }[] = [];
  const sent: typeof items = [];
  for (const it of items) {
    const rec = await tbl(it.table).get(it.id);
    if (!rec) { await db.outbox.delete(it.key); continue; }
    if (it.table === 'attachments') {
      if (rec.deletedAt) {
        await sb.storage.from(BUCKET).remove([`${userId}/${rec.id}`, `${userId}/${rec.id}.thumb`]);
      } else if (rec.blob) {
        // Images are immutable: upload once, ignore "already exists".
        const up = await sb.storage.from(BUCKET).upload(`${userId}/${rec.id}`, rec.blob, { contentType: rec.mimeType, upsert: false });
        if (up.error && !/exists|duplicate/i.test(up.error.message)) throw up.error;
        if (rec.thumb) {
          const t = await sb.storage.from(BUCKET).upload(`${userId}/${rec.id}.thumb`, rec.thumb, { contentType: 'image/jpeg', upsert: false });
          if (t.error && !/exists|duplicate/i.test(t.error.message)) throw t.error;
        }
      }
      rows.push({ user_id: userId!, table_name: it.table, id: it.id, data: stripBlobs(rec), deleted: !!rec.deletedAt });
    } else rows.push({ user_id: userId!, table_name: it.table, id: it.id, data: rec, deleted: !!rec.deletedAt });
    sent.push(it);
  }
  for (let i = 0; i < rows.length; i += 200) {
    const { error } = await sb.from('records').upsert(rows.slice(i, i + 200), { onConflict: 'user_id,table_name,id' });
    if (error) throw error;
  }
  // Only clear entries that were not changed again while we were uploading.
  await db.transaction('rw', db.outbox, async () => {
    for (const it of sent) {
      const cur = await db.outbox.get(it.key);
      if (cur && cur.ts === it.ts) await db.outbox.delete(it.key);
    }
  });
}

async function pull() {
  const sb = client!;
  let since = lsGet('lastPulled') ?? '1970-01-01T00:00:00Z';
  let newest = since;
  let failedAt: string | null = null;
  for (;;) {
    const { data, error } = await sb.from('records').select('table_name,id,data,updated_at,deleted').gt('updated_at', since)
      .order('updated_at', { ascending: true }).order('table_name').order('id').limit(500);
    if (error) throw error;
    if (!data?.length) break;
    for (const row of data) {
      const name = row.table_name as TableName;
      if (!(TABLE_NAMES as readonly string[]).includes(name)) continue;
      const remote = row.data as Record<string, any>;
      if (!remote?.id || typeof remote.updatedAt !== 'string') continue;
      try {
        const t = tbl(name);
        const local = await t.get(remote.id);
        if (local && !isPristineDefault(name, local) && local.updatedAt >= remote.updatedAt) { /* local wins */ }
        else {
          let rec: Record<string, any> = { ...remote, deletedAt: remote.deletedAt ?? (row.deleted ? remote.updatedAt : null) };
          if (name === 'attachments') {
            delete rec.hasThumb;
            if (!rec.deletedAt) {
              if (local?.blob) rec = { ...rec, blob: local.blob, thumb: local.thumb };
              else {
                const main = await sb.storage.from(BUCKET).download(`${userId}/${remote.id}`);
                if (main.error || !main.data) throw main.error ?? new Error('image download failed');
                const th = remote.hasThumb ? await sb.storage.from(BUCKET).download(`${userId}/${remote.id}.thumb`) : null;
                rec = { ...rec, blob: main.data, ...(th?.data ? { thumb: th.data } : {}) };
              }
            } else rec = { ...rec, blob: local?.blob ?? new Blob([]) };
          }
          await t.put(rec);
          await db.outbox.delete(`${name}:${remote.id}`); // remote won; nothing left to push for it
        }
      } catch (e) {
        failedAt = failedAt ?? row.updated_at; // retry this row next time (e.g. image download blip)
        console.warn('sync: could not apply', name, remote.id, e);
      }
      if (row.updated_at > newest) newest = row.updated_at;
    }
    since = data[data.length - 1].updated_at;
    if (data.length < 500) break;
  }
  if (failedAt) newest = new Date(new Date(failedAt).getTime() - 1).toISOString();
  if (newest > (lsGet('lastPulled') ?? '')) lsSet('lastPulled', newest);
}

/** First sign-in on a device: queue existing local data for upload (skipping untouched app defaults). */
async function queueInitialUpload() {
  if (lsGet('initDone')) return;
  for (const name of TABLE_NAMES) {
    const rows = await tbl(name).toArray();
    const items = rows.filter((r) => !isPristineDefault(name, r)).map((r) => ({ key: `${name}:${r.id}`, table: name, id: r.id as string, ts: Date.now() * 1000 + (tsCounter++ % 1000) }));
    if (items.length) await db.outbox.bulkPut(items);
  }
  lsSet('initDone', '1');
}

export async function syncNow(): Promise<void> {
  if (!client || !userId) return;
  if (running) { rerun = true; return; }
  running = true;
  try {
    if (!navigator.onLine) { await refreshPending(); setSync({ state: 'offline', message: 'No connection. Changes are saved on this device.' }); return; }
    setSync({ state: 'syncing', message: undefined });
    const firstTime = !lsGet('initDone');
    if (firstTime) await pull(); // fetch remote first so our defaults never clobber real data
    await queueInitialUpload();
    await push();
    await pull();
    await refreshPending();
    setSync({ state: 'synced', lastSyncedAt: new Date().toISOString(), message: undefined });
  } catch (e) {
    await refreshPending();
    const msg = (e as { message?: string })?.message ?? String(e);
    setSync(navigator.onLine ? { state: 'error', message: msg } : { state: 'offline', message: 'No connection. Changes are saved on this device.' });
  } finally {
    running = false;
    if (rerun) { rerun = false; schedulePush(); }
  }
}

export async function signIn(email: string, password: string): Promise<string | null> {
  if (!client) return 'Cloud sync is not configured.';
  const { data, error } = await client.auth.signInWithPassword({ email: email.trim(), password });
  if (error) return error.message;
  userId = data.user.id; userEmail = data.user.email ?? email;
  void syncNow();
  return null;
}

export async function signOut(): Promise<void> {
  await client?.auth.signOut();
  userId = null; userEmail = null;
  setSync({ state: 'signed-out', lastSyncedAt: undefined, message: undefined });
}

let started = false;
/** Call once after the local database is ready. */
export async function initSync(): Promise<void> {
  if (started) return;
  started = true;
  if (!syncConfigured) { setSync({ state: 'local-only' }); return; }

  // Record every local write so it can be uploaded (also while signed out or offline).
  onLocalWrite((table, id) => { void enqueue(table, id); });

  const { createClient } = await import('@supabase/supabase-js'); // loaded only when cloud sync is configured
  client = createClient(URL!, KEY!, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } });
  const { data } = await client.auth.getSession();
  if (data.session) { userId = data.session.user.id; userEmail = data.session.user.email ?? null; await refreshPending(); void syncNow(); }
  else setSync({ state: 'signed-out' });

  client.auth.onAuthStateChange((_e, session) => {
    if (!session) { userId = null; userEmail = null; setSync({ state: 'signed-out' }); }
  });
  window.addEventListener('online', () => void syncNow());
  window.addEventListener('offline', () => { void refreshPending(); setSync({ state: 'offline' }); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') void syncNow(); });
  setInterval(() => { if (document.visibilityState === 'visible') void syncNow(); }, 60_000);
}

/** After a backup import (which writes directly to the database), upload everything again. */
export async function requeueEverything(): Promise<void> {
  if (!userId) return;
  lsSet('initDone', '');
  void syncNow();
}
