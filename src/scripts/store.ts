// Progress, kept in this browser only. Export/import in Settings.
import { dayNum, toast } from './util';
export const KEY = 'fahm-v1';
/** A review record: box b (0 = learning), due day, number of reviews n, misses m. */
/** f: the day it was first seen; c: confirmed = recalled correctly on a later day than f (only then does it count as known). */
export type Rec = { b: number; due: number; n: number; m?: number; p?: 1; f?: number; c?: 1 };
/** A listened verse: times heard, last day, next day to hear again, listening-check results [ok, total]. */
export type Heard = { n: number; last: number; due: number; ok: number; tot: number };
/** What you remember of one word, part or phrase (v4). b: box (gap = INTERVALS[b]); f: day taught; l: last asked; n: times asked; m: misses; x: right answers (on different days) still needed after a miss; g: longest gap in days it was remembered over. */
export type Mem = { b: number; due: number; f: number; l: number; n: number; m: number; x?: number; g?: number };
export type State = {
  v: 1;
  /** v3 records, kept as they were (never changed after the move to w). */
  r: Record<string, Rec>;
  /** v4: one record per dictionary form / part / phrase. mig = 4 once v3 progress has been moved here. */
  w: Record<string, Mem>;
  mig: number;
  /** New verses: s:v → [day, 1 understood / 0 not, 1 heard / 0 read] of the first time; then, if it came back, [last day, 1/0, how often]. */
  /** 7th: the meaning alone was chosen right that first time (1/0); not kept before December 2026. */
  nv: Record<string, number[]>;
  /** Passages you studied, to hear again: 's:from-to' → [step, next day]. */
  pas: Record<string, number[]>;
  /** "Who is doing it?": day the verb table was shown, questions asked, answered right. */
  who: number[];
  /** Verses shown on any card (s:v → day), so they are never used as "a verse you have not seen". */
  sv: Record<string, number>;
  /** Day → [remembered, being learned], for the growth line. */
  grow: Record<string, number[]>;
  heard: Record<string, Heard>;
  day: { d: number; nw: number; done: number; heard: number; np?: number; hp?: number; rv?: number; done4?: number };
  set: { newPerDay: number; theme: string; lang: string; reciter: string; en: number; tr?: number; speed?: number; pace?: number; quiet?: number; gloss?: number; /** pronunciation in Latin letters: 0 = hidden */ say?: number };
  my: number[];
  /** Surah units (round 2): day the Meet step was done, day the surah was followed by ear. */
  units: Record<string, { meet?: number; follow?: number }>;
  /** Daily lessons (v3): dictionary forms taught (id → day), verses finished (s:v → day), days with a lesson. */
  met: Record<string, number>;
  lv: Record<string, number>;
  lessonDays: Record<string, number>;
  /** which kind of lesson is next (build.ts): 0 the surah, 1 verses not studied */ turn: number;
  /** Discover suggestions shown (key → day), so the same one is not repeated every day. */
  disc: Record<string, number>;
  placed: number;
  /** hist[day] = [first-try answers, first-try misses, listening checks ok, listening checks total, self-report sum, self-report count] */
  hist: Record<string, number[]>;
  updated: number;
};
export const MY_DEFAULT = [1, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114];
export const blank = (): State => ({ v: 1, r: {}, w: {}, mig: 0, nv: {}, pas: {}, sv: {}, who: [], grow: {}, heard: {}, day: { d: 0, nw: 0, done: 0, heard: 0 }, set: { newPerDay: 8, theme: 'auto', lang: 'auto', reciter: 'Alafasy_128kbps', en: 32 }, my: MY_DEFAULT.slice(), units: {}, met: {}, lv: {}, lessonDays: {}, turn: 0, disc: {}, placed: 0, hist: {}, updated: 0 });
export function normalize(s: unknown): State {
  const b = blank() as Record<string, unknown>;
  if (s && typeof s === 'object') for (const k in b) { const v = (s as Record<string, unknown>)[k]; if (v !== undefined && v !== null && typeof v === typeof b[k] && Array.isArray(v) === Array.isArray(b[k])) b[k] = k === 'set' ? { ...(b[k] as object), ...(v as object) } : v; }
  return b as State;
}
export let state: State = blank();
try { const raw = localStorage.getItem(KEY); if (raw) state = normalize(JSON.parse(raw)); } catch { /* private mode: start blank */ }
export function replace(s: State) { state = s; }
export function save() {
  state.updated = Date.now();
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { toast('Could not save on this device'); }
}
export function rollDay() { const t = dayNum(); if (state.day.d !== t) state.day = { d: t, nw: 0, done: 0, heard: 0 }; }
export function bump(i: number, k = 1) { const t = dayNum(), h = state.hist[t] || (state.hist[t] = [0, 0, 0, 0, 0, 0]); h[i] = (h[i] || 0) + k; }
/** Remembered = answered right on three different days, over at least a week, and after a miss right on two more days. Shown words and a few lucky guesses do not count. */
/** Remembered. After a long break a word that waits much longer than its own gap is not counted until it is answered again. */
export const known = (m: Mem | undefined) => !!m && m.b >= 3 && !m.x && m.n - m.m >= 3 && dayNum() - m.due <= Math.max(7, m.due - m.l);
/** Names (Allah, Musa, Ibrahim …): whoever reads the letters knows them, so they are never taught or asked, and count as known. Filled when the word list loads. */
export const given = new Set<string>(['l:{ll~ah']);
export const isKnown = (id: string) => given.has(id) || known(state.w[id]);
export const sawVerse = (s: number, v: number) => { state.sv[`${s}:${v}`] ||= dayNum(); };
export const isMet = (id: string) => given.has(id) || !!state.w[id];
