import type { WeightUnit, DistanceUnit } from '../types';

export const uid = (): string =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : 'id-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);

export const nowISO = () => new Date().toISOString();

export function round(n: number, dp = 0): number {
  const f = 10 ** dp;
  return Math.round((n + Number.EPSILON) * f) / f;
}

export function fmt(n: number | null | undefined, dp = 0, fallback = '—'): string {
  if (n === null || n === undefined || Number.isNaN(n)) return fallback;
  return round(n, dp).toLocaleString(undefined, { maximumFractionDigits: dp, minimumFractionDigits: 0 });
}

export const KG_PER_LB = 0.45359237;
export const kgToLb = (kg: number) => kg / KG_PER_LB;
export const lbToKg = (lb: number) => lb * KG_PER_LB;
export const KM_PER_MI = 1.609344;

export function weightToDisplay(kg: number, unit: WeightUnit): number {
  return unit === 'lb' ? kgToLb(kg) : kg;
}
export function weightFromDisplay(v: number, unit: WeightUnit): number {
  return unit === 'lb' ? lbToKg(v) : v;
}
export function distToDisplay(km: number, unit: DistanceUnit): number {
  return unit === 'mi' ? km / KM_PER_MI : km;
}
export function distFromDisplay(v: number, unit: DistanceUnit): number {
  return unit === 'mi' ? v * KM_PER_MI : v;
}

export function fmtWeight(kg: number | null | undefined, unit: WeightUnit, dp = 1): string {
  if (kg === null || kg === undefined) return '—';
  return `${fmt(weightToDisplay(kg, unit), dp)} ${unit}`;
}

export function fmtDuration(min: number): string {
  if (min < 60) return `${Math.round(min)} min`;
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  return m ? `${h} h ${m} min` : `${h} h`;
}

export function fmtMl(ml: number): string {
  return ml >= 1000 ? `${round(ml / 1000, 2)} L` : `${Math.round(ml)} ml`;
}

export const clamp = (n: number, lo: number, hi: number) => Math.min(Math.max(n, lo), hi);

export function parseNum(s: string): number | null {
  if (s === '' || s === null || s === undefined) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

export function sum(arr: number[]): number {
  return arr.reduce((a, b) => a + b, 0);
}

export function avg(arr: number[]): number | null {
  return arr.length ? sum(arr) / arr.length : null;
}

export function cx(...c: (string | false | null | undefined)[]): string {
  return c.filter(Boolean).join(' ');
}
