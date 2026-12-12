import JSZip from 'jszip';
import { db, SCHEMA_VERSION, TABLE_NAMES, type TableName } from '../database/db';
import type { Attachment } from '../types';
import { nowISO } from '../utils/format';
import { toISODate } from '../utils/date';
import { PROFILE_ID } from '../database/init';
import { requeueEverything } from './sync';

export const BACKUP_FORMAT = 'emberline-backup';

interface BackupFile {
  format: typeof BACKUP_FORMAT;
  schemaVersion: number;
  exportedAt: string;
  tables: Partial<Record<TableName, Record<string, unknown>[]>>;
}

type AnyTable = import('dexie').Table<Record<string, any>, string>;
const tbl = (n: TableName) => db[n] as unknown as AnyTable;

async function collect(): Promise<{ file: BackupFile; blobs: Map<string, Blob> }> {
  const tables: BackupFile['tables'] = {};
  const blobs = new Map<string, Blob>();
  for (const name of TABLE_NAMES) {
    const rows = await tbl(name).toArray();
    if (name === 'attachments') {
      tables[name] = rows.map((r) => {
        const a = r as unknown as Attachment;
        blobs.set(`attachments/${a.id}`, a.blob);
        if (a.thumb) blobs.set(`attachments/${a.id}.thumb`, a.thumb);
        const { blob: _b, thumb: _t, ...meta } = a; // eslint-disable-line @typescript-eslint/no-unused-vars
        return { ...meta, hasThumb: !!a.thumb };
      });
    } else tables[name] = rows;
  }
  return { file: { format: BACKUP_FORMAT, schemaVersion: SCHEMA_VERSION, exportedAt: nowISO(), tables }, blobs };
}

function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

async function markBackedUp() {
  await db.profile.update(PROFILE_ID, { lastBackupAt: nowISO() });
}

const stamp = () => toISODate(new Date());

export async function exportJSON(): Promise<void> {
  const { file } = await collect();
  download(new Blob([JSON.stringify(file)], { type: 'application/json' }), `emberline-backup-${stamp()}.json`);
  await markBackedUp();
}

export async function exportZip(): Promise<void> {
  const { file, blobs } = await collect();
  const zip = new JSZip();
  zip.file('data.json', JSON.stringify(file));
  for (const [path, blob] of blobs) zip.file(path, blob);
  const out = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
  download(out, `emberline-backup-${stamp()}.zip`);
  await markBackedUp();
}

export interface ImportPreview {
  file: BackupFile;
  blobs: Map<string, Blob>;
  counts: Partial<Record<TableName, number>>;
  invalid: string[];
}

function isRecord(x: unknown): x is Record<string, unknown> {
  return typeof x === 'object' && x !== null && !Array.isArray(x);
}

/** Parse and validate a backup. Never writes to the database. Throws on unusable files. */
export async function parseBackup(file: File): Promise<ImportPreview> {
  let json: unknown;
  const blobs = new Map<string, Blob>();
  try {
    if (file.name.toLowerCase().endsWith('.zip') || file.type === 'application/zip') {
      const zip = await JSZip.loadAsync(file);
      const data = zip.file('data.json');
      if (!data) throw new Error('This ZIP does not contain data.json');
      json = JSON.parse(await data.async('string'));
      for (const [path, entry] of Object.entries(zip.files)) {
        if (!entry.dir && path.startsWith('attachments/')) blobs.set(path, await entry.async('blob'));
      }
    } else {
      json = JSON.parse(await file.text());
    }
  } catch (e) {
    throw new Error(e instanceof SyntaxError ? 'This file is not valid JSON.' : (e as Error).message);
  }
  if (!isRecord(json) || json.format !== BACKUP_FORMAT) throw new Error('This is not an Emberline backup file.');
  if (typeof json.schemaVersion !== 'number') throw new Error('Backup has no schema version.');
  if (json.schemaVersion > SCHEMA_VERSION) throw new Error('This backup was made by a newer version of Emberline. Please update the app first.');
  if (!isRecord(json.tables)) throw new Error('Backup has no data tables.');

  const tables: BackupFile['tables'] = {};
  const counts: ImportPreview['counts'] = {};
  const invalid: string[] = [];
  for (const name of TABLE_NAMES) {
    const rows = (json.tables as Record<string, unknown>)[name];
    if (rows === undefined) continue;
    if (!Array.isArray(rows)) { invalid.push(`${name}: not a list`); continue; }
    const good: Record<string, unknown>[] = [];
    rows.forEach((r, i) => {
      if (!isRecord(r) || typeof r.id !== 'string' || !r.id) invalid.push(`${name} #${i + 1}: missing id`);
      else if (typeof r.updatedAt !== 'string') invalid.push(`${name} #${i + 1}: missing updatedAt`);
      else good.push(r);
    });
    tables[name] = good;
    counts[name] = good.length;
  }
  return { file: { ...(json as unknown as BackupFile), tables }, blobs, counts, invalid };
}

export interface ImportResult { added: number; updated: number; skipped: number }

/** merge: keep the newest version of each record (by updatedAt). replace: wipe local data first. */
export async function applyBackup(p: ImportPreview, mode: 'merge' | 'replace'): Promise<ImportResult> {
  const res: ImportResult = { added: 0, updated: 0, skipped: 0 };
  const all = TABLE_NAMES.map((n) => tbl(n));
  await db.transaction('rw', all, async () => {
    if (mode === 'replace') for (const t of all) await t.clear();
    for (const name of TABLE_NAMES) {
      const rows = p.file.tables[name];
      if (!rows?.length) continue;
      const t = tbl(name);
      const existing = new Map((await t.bulkGet(rows.map((r) => r.id as string))).filter(Boolean).map((r) => [r!.id as string, r!]));
      const toPut: Record<string, unknown>[] = [];
      for (const r of rows) {
        let rec = r;
        if (name === 'attachments') {
          const blob = p.blobs.get(`attachments/${r.id}`);
          if (!blob) { res.skipped++; continue; } // JSON-only backup: image data not present
          const thumb = p.blobs.get(`attachments/${r.id}.thumb`);
          const { hasThumb: _h, ...meta } = r as Record<string, unknown>; // eslint-disable-line @typescript-eslint/no-unused-vars
          rec = { ...meta, blob, ...(thumb ? { thumb } : {}) };
        }
        const cur = existing.get(r.id as string);
        if (!cur) { toPut.push(rec); res.added++; }
        else if ((r.updatedAt as string) > (cur.updatedAt as string)) { toPut.push(rec); res.updated++; }
        else res.skipped++;
      }
      if (toPut.length) await t.bulkPut(toPut);
    }
  });
  void requeueEverything();
  return res;
}

/** Remove all local data (does not touch cloud data). */
export async function resetLocalData(): Promise<void> {
  await db.delete();
  location.reload();
}
