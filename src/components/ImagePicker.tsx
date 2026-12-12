import { useRef, useState } from 'react';
import { Button, useUI } from './ui';
import { saveImage, useImageUrl } from '../services/images';

export function Thumb({ id, size = 64, onRemove }: { id: string; size?: number; onRemove?: () => void }) {
  const url = useImageUrl(id, true);
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      {url ? <img src={url} alt="Attached" className="h-full w-full rounded-xl object-cover" /> : <div className="h-full w-full animate-pulse rounded-xl bg-ocean-100" />}
      {onRemove && (
        <button type="button" aria-label="Remove image" onClick={onRemove} className="absolute -right-2 -top-2 flex h-7 w-7 items-center justify-center rounded-full bg-bad-500 text-sm font-bold text-white shadow">×</button>
      )}
    </div>
  );
}

export function FullImage({ id }: { id: string }) {
  const url = useImageUrl(id, false);
  return url ? <img src={url} alt="Attached" className="max-h-56 w-full rounded-2xl object-cover" /> : <div className="h-32 animate-pulse rounded-2xl bg-ocean-100" />;
}

/** Gallery upload + camera capture with preview. Calls onChange with the new id list. */
export function ImagePicker({ ids, onChange, max = 4 }: { ids: string[]; onChange: (ids: string[]) => void; max?: number }) {
  const gallery = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const { toast } = useUI();
  const [busy, setBusy] = useState(false);

  const add = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    try {
      const next = [...ids];
      for (const f of Array.from(files)) {
        if (next.length >= max) { toast(`Up to ${max} images`, { tone: 'info' }); break; }
        next.push(await saveImage(f));
      }
      onChange(next);
    } catch (e) {
      toast((e as Error).message, { tone: 'bad' });
    } finally {
      setBusy(false);
      if (gallery.current) gallery.current.value = '';
      if (camera.current) camera.current.value = '';
    }
  };

  return (
    <div className="mb-3">
      <span className="label">Photos (optional)</span>
      {ids.length > 0 && <div className="mb-2 flex flex-wrap gap-3 pt-2">{ids.map((id) => <Thumb key={id} id={id} onRemove={() => onChange(ids.filter((x) => x !== id))} />)}</div>}
      <div className="flex gap-2">
        <Button size="sm" variant="ghost" icon="camera" disabled={busy || ids.length >= max} onClick={() => camera.current?.click()}>Camera</Button>
        <Button size="sm" variant="ghost" icon="upload" disabled={busy || ids.length >= max} onClick={() => gallery.current?.click()}>Gallery</Button>
        {busy && <span className="self-center text-sm text-navy-900/60">Processing…</span>}
      </div>
      <input ref={camera} type="file" accept="image/*" capture="environment" className="hidden" aria-label="Take photo" onChange={(e) => add(e.target.files)} />
      <input ref={gallery} type="file" accept="image/*" multiple className="hidden" aria-label="Choose photos" onChange={(e) => add(e.target.files)} />
    </div>
  );
}
