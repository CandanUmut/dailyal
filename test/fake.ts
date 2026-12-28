// @ts-nocheck
// Lets the app's own modules run in Node: data files are read from public/data, days are moved by hand.
import { readFileSync } from 'node:fs';
import { vi } from 'vitest';
export function setup() {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.stubGlobal('document', { body: { dataset: { base: '/' } }, documentElement: { lang: 'en', dataset: {} }, querySelector: () => null, querySelectorAll: () => [] });
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} });
  vi.stubGlobal('fetch', async (u: string) => ({ ok: true, json: async () => JSON.parse(readFileSync(new URL('../public' + u, import.meta.url), 'utf8')) }));
}
export const goto = (day: number) => vi.setSystemTime(new Date(day * 86400000 + 43200000));
/** Repeatable random numbers. */
export const rng = (s: number) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
