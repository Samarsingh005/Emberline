import type { ISODate, HHmm } from '../types';

// The logical day rolls over at `dayStartHour` (default 4am) so late-night meals
// count towards the previous day. Updated from profile settings.
let dayStartHour = 4;
export function setDayStartHour(h: number) {
  dayStartHour = Number.isFinite(h) ? Math.min(Math.max(Math.floor(h), 0), 12) : 4;
}
export function getDayStartHour() {
  return dayStartHour;
}

const p2 = (n: number) => String(n).padStart(2, '0');

export function toISODate(d: Date): ISODate {
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
}

export function parseISODate(s: ISODate): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d, 12, 0, 0); // noon avoids DST edge cases
}

export function logicalToday(now: Date = new Date(), startHour = dayStartHour): ISODate {
  const d = new Date(now.getTime() - startHour * 3600_000);
  return toISODate(d);
}

export function nowTime(now: Date = new Date()): HHmm {
  return `${p2(now.getHours())}:${p2(now.getMinutes())}`;
}

export function addDays(date: ISODate, n: number): ISODate {
  const d = parseISODate(date);
  d.setDate(d.getDate() + n);
  return toISODate(d);
}

export function dayOfWeek(date: ISODate): number {
  return parseISODate(date).getDay(); // 0 = Sunday
}

export function daysBetween(a: ISODate, b: ISODate): number {
  return Math.round((parseISODate(b).getTime() - parseISODate(a).getTime()) / 86_400_000);
}

export function dateRange(from: ISODate, to: ISODate): ISODate[] {
  const out: ISODate[] = [];
  const n = daysBetween(from, to);
  for (let i = 0; i <= n; i++) out.push(addDays(from, i));
  return out;
}

export function startOfWeek(date: ISODate): ISODate {
  // Monday-based week
  const dow = dayOfWeek(date);
  return addDays(date, -((dow + 6) % 7));
}

export function startOfMonth(date: ISODate): ISODate {
  return date.slice(0, 8) + '01';
}

export function endOfMonth(date: ISODate): ISODate {
  const d = parseISODate(date);
  return toISODate(new Date(d.getFullYear(), d.getMonth() + 1, 0, 12));
}

export function greeting(now: Date = new Date()): string {
  const h = now.getHours();
  if (h < 5) return 'Burning the midnight oil';
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  if (h < 21) return 'Good evening';
  return 'Good night';
}

export function formatDateLong(date: ISODate): string {
  return parseISODate(date).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
}

export function formatDateShort(date: ISODate): string {
  return parseISODate(date).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

export function formatTime12(t: HHmm): string {
  const [h, m] = t.split(':').map(Number);
  const ap = h >= 12 ? 'pm' : 'am';
  return `${h % 12 || 12}:${p2(m)} ${ap}`;
}

export function isValidDate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = parseISODate(s);
  return !Number.isNaN(d.getTime()) && toISODate(d) === s;
}

export function minutesBetween(start: HHmm, end: HHmm): number {
  const [sh, sm] = start.split(':').map(Number);
  const [eh, em] = end.split(':').map(Number);
  let diff = eh * 60 + em - (sh * 60 + sm);
  if (diff < 0) diff += 24 * 60;
  return diff;
}
