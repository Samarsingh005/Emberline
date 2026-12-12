import { useEffect, useState } from 'react';
import { db } from '../database/db';
import { save, remove } from '../database/repo';
import type { Attachment } from '../types';

const MAX_SIDE = 1280;
const THUMB_SIDE = 240;

async function toBitmap(file: Blob): Promise<ImageBitmap | HTMLImageElement> {
  if ('createImageBitmap' in window) {
    try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { /* fall back */ }
  }
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not read this image'));
    img.src = URL.createObjectURL(file);
  });
}

async function resize(src: ImageBitmap | HTMLImageElement, maxSide: number, quality: number): Promise<Blob> {
  const w = 'naturalWidth' in src ? src.naturalWidth : src.width;
  const h = 'naturalHeight' in src ? src.naturalHeight : src.height;
  const scale = Math.min(1, maxSide / Math.max(w, h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w * scale));
  canvas.height = Math.max(1, Math.round(h * scale));
  canvas.getContext('2d')!.drawImage(src, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Image compression failed'))), 'image/jpeg', quality));
}

/** Compress, make a thumbnail, store locally. Images never determine nutrition values (BR-022). */
export async function saveImage(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('Please choose an image file');
  if (file.size > 40 * 1024 * 1024) throw new Error('Image is too large (max 40 MB)');
  const bmp = await toBitmap(file);
  const blob = await resize(bmp, MAX_SIDE, 0.8);
  const thumb = await resize(bmp, THUMB_SIDE, 0.7);
  const rec = await save<Attachment>('attachments', { mimeType: 'image/jpeg', size: blob.size, blob, thumb });
  return rec.id;
}

export async function deleteImages(ids: string[] | undefined) {
  for (const id of ids ?? []) await remove('attachments', id);
}

export function useImageUrl(id: string | undefined, thumb = false): string | undefined {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    let revoked: string | undefined;
    let cancelled = false;
    if (!id) { setUrl(undefined); return; }
    db.attachments.get(id).then((a) => {
      if (cancelled || !a || a.deletedAt) return;
      revoked = URL.createObjectURL(thumb && a.thumb ? a.thumb : a.blob);
      setUrl(revoked);
    });
    return () => { cancelled = true; if (revoked) URL.revokeObjectURL(revoked); };
  }, [id, thumb]);
  return url;
}
