// Memory (v4): one record per word, reviewed with growing gaps. Rules, and why, in docs/PLAN.md:
//  - Reviews come before new words, at most CAP a day; the freshest and the most useful words first.
//  - Right: the gap grows. Wrong: back two boxes, again tomorrow (and again in the same session, see session.ts).
//  - New words slow down while many reviews are waiting, so the pile shrinks instead of growing.
import { state, save, rollDay, bump, known, type Mem, type State } from './store';
import type { Item } from './data';
import { dayNum } from './util';
export const INTERVALS = [1, 2, 5, 12, 30, 75, 180, 300];
export const CAP = 30;
/** The gaps used before v4, to read the day of the last answer out of old records. */
const OLD_GAPS = [1, 2, 4, 8, 16, 32, 64, 120];
export const PACES = [3, 5, 7];
export const pace = () => state.set.pace || 5;

/** Moves v3 progress into state.w, once. tokItem gives the dictionary form taught at a place "s:v:i". Returns how many words were carried over. */
export function migrate(st: State, tokItem: (s: number, v: number, i: number) => string | undefined, canon: (id: string) => string, day: number) {
  if (st.mig === 4) return 0;
  const put = (id: string, m: Mem, how: 'token' | 'met' | 'old') => {
    id = canon(id); const old = st.w[id]; if (!old) { st.w[id] = m; from.set(id, how); return; }
    // Two records for one word: the one answered more recently wins; the first day is the earlier one.
    if (from.get(id) === 'token' && how !== 'token') return;
    st.w[id] = { ...(m.l > old.l || (m.l === old.l && m.b > old.b) ? m : old), f: Math.min(m.f, old.f), n: old.n + m.n, m: old.m + m.m };
  };
  const from = new Map<string, string>();
  for (const [k, r] of Object.entries(st.r)) if (k.startsWith('t:')) {
    const [, s, v, i] = k.split(':').map(Number), id = tokItem(s, v, i); if (!id) continue;
    const b = Math.min(r.b, INTERVALS.length - 1), l = Math.max(r.f ?? 0, r.due - (r.b === 0 ? 1 : OLD_GAPS[b]));
    put(id, { b, due: r.due, f: r.f ?? Math.min(day, l), l, n: r.n, m: r.m || 0, ...(r.b === 0 && (r.m || 0) > 0 ? { x: 1 as const } : {}) }, 'token');
  }
  for (const [id, d] of Object.entries(st.met)) if (!st.w[canon(id)]) put(id, { b: 0, due: day, f: d, l: d, n: 1, m: 0 }, 'met');
  // Words, parts and phrases from the older card decks and from "I already know this" (placement).
  for (const [id, r] of Object.entries(st.r)) if (/^(l|p|pr|ph):/.test(id) && !from.has(canon(id))) {
    const b = Math.min(r.b, INTERVALS.length - 1), l = Math.max(r.f ?? 0, r.due - (r.b === 0 ? 1 : OLD_GAPS[b]));
    put(id, { b, due: r.due, f: r.f ?? l, l, n: r.n, m: r.m || 0, ...(r.b === 0 && (r.m || 0) > 0 ? { x: 1 as const } : {}) }, 'old');
  }
  st.mig = 4;
  return Object.keys(st.w).length;
}

/** Words waiting today, in the order they are asked: yesterday's new words and misses first, then the most overdue and the most frequent. */
export function dueList(byId: Map<string, Item>, day: number, st = state): string[] {
  const out: [string, number][] = [];
  for (const [id, m] of Object.entries(st.w)) {
    if (m.due > day || m.l >= day) continue; const it = byId.get(id); if (!it) continue;
    const fresh = m.b <= 1 && day - m.l <= 3 ? 10 : 0;
    out.push([id, fresh + Math.min(3, (day - m.due) / INTERVALS[m.b]) + Math.log10(it.n + 1)]);
  }
  return out.sort((a, b) => b[1] - a[1]).map(([id]) => id);
}
/** How many new words today: 1 to 3 while reviews pile up (chosen by simulation, test/days.test.ts), but never none. */
export function budget(due: number, p = pace(), day = dayNum()) { const over = due - CAP, n = Math.min(p, over > 20 ? 1 : over > 10 ? 2 : over > 0 ? 3 : p); return hardDay(day) ? Math.max(1, Math.min(n, p - 2)) : n; }
/** After a study day with fewer than 65% right (at least 12 answers) the next one brings two new words fewer. */
export function hardDay(day: number) { for (let d = day - 1; d > day - 8; d--) { const h = state.hist[d]; if (h?.[0]) return h[0] >= 12 && (h[0] - (h[1] || 0)) / h[0] < 0.65; } return false; }
/** Weeks until the pile is gone (6 study days a week), from simulations: with 87% right it shrinks by about 11 a day, with 72% by about 3.
 *  Your own rate of the last 7 days counts more and more as answers come in, so the estimate narrows without jumping. */
export function weeksLeft(due: number, r: { a: number; r: number }): [number, number] {
  const over = Math.max(0, due - CAP), net = (x: number) => Math.min(12, Math.max(2, 3 + ((x - 0.72) / 0.15) * 8)), wk = (n: number) => over / n / 6;
  const w = Math.min(1, r.a / 200), x = net((0.78 * 80 + r.r * r.a) / (80 + r.a)), [lo, hi] = [wk(x) * (0.5 + 0.25 * w), wk(x) * (2.6 - 1.05 * w)]; // the more answers, the narrower
  const a = Math.max(1, Math.round(lo)); return [a, Math.max(a + 1, Math.round(hi))];
}

/** First answer to a word on a day. */
export function answer(id: string, ok: boolean, day: number, st = state) {
  const m = st.w[id]; if (!m) return;
  if (ok) {
    // Remembered after a long gap: jump to the gap you already managed (at most 3 boxes up).
    const gap = day - m.l; let b = m.b + 1; while (b < m.b + 3 && b < INTERVALS.length - 1 && INTERVALS[b] <= gap && !m.x) b++;
    b = Math.min(INTERVALS.length - 1, b);
    st.w[id] = { b, due: day + INTERVALS[b], f: m.f, l: day, n: m.n + 1, m: m.m, g: Math.max(m.g || 0, gap), ...(m.x && m.x > 1 ? { x: m.x - 1 } : {}) };
  } else st.w[id] = { b: Math.max(0, m.b - 2), due: day + 1, f: m.f, l: day, n: m.n + 1, m: m.m + 1, x: 2 };
}
/** Same, on the live state: counts the answer and saves. early: asked before it was due (extra practice) — a right answer does not change the plan. */
export function review(id: string, ok: boolean, day: number, early = false) {
  rollDay(); if (!(early && ok)) answer(id, ok, day);
  state.day.rv = (state.day.rv || 0) + 1; bump(0); if (!ok) bump(1); save();
}
/** "I know this already": no first lesson; the word is checked in 5 days and counts as remembered only after three right answers. */
export function claim(id: string, day: number, st = state) { if (!st.w[id]) st.w[id] = { b: 2, due: day + INTERVALS[2], f: day, l: day, n: 0, m: 0 }; }
export function learn(id: string, day: number, st = state) { if (!st.w[id]) st.w[id] = { b: 0, due: day + 1, f: day, l: day, n: 0, m: 0 }; }

/** Studied verses come back by ear: after 2 days, 10 days, 45 days, then twice a year. One missed word: back to the start. */
const PGAPS = [2, 10, 45, 180];
export const passKey = (s: number, a: number, b: number) => `${s}:${a}-${b}`;
export function studiedPassage(s: number, a: number, b: number, day: number) { state.pas[passKey(s, a, b)] ||= [0, day + PGAPS[0]]; }
/** share: how much of it was right. All: the next, longer gap. Most of it (2 of 3): the next step too, but after about half that gap. Less: one step back.
 *  One slip does not send a whole passage back to the start; the missed word itself comes back in its own review. */
export function heardPassage(key: string, share: number, day: number) {
  const p = state.pas[key] || [0, day], last = PGAPS.length - 1;
  if (share >= 0.6) { const n = Math.min(last, p[0] + 1); state.pas[key] = [n, day + Math.round(PGAPS[n] * (share >= 1 ? 1 : 0.55))]; }
  else { const n = Math.max(0, p[0] - 1); state.pas[key] = [n, day + PGAPS[n]]; }
}
export const duePassages = (day: number) => Object.entries(state.pas).filter(([, p]) => p[1] <= day).sort((a, b) => a[1][1] - b[1][1] || a[1][0] - b[1][0]).map(([k]) => k);
/** Verses studied before passages were kept: up to 3 in a row, spread over the next weeks (two every three days). */
export function passagesFromVerses(day: number) {
  if (Object.keys(state.pas).length) return; let n = 0; const by = Object.entries(state.lv).map(([k, d]) => [...k.split(':').map(Number), d]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  for (let i = 0; i < by.length;) { let j = i; while (j + 1 < by.length && by[j + 1][0] === by[i][0] && by[j + 1][1] === by[j][1] + 1 && by[j + 1][2] < day && j - i < 2) j++; if (by[i][2] < day) state.pas[passKey(by[i][0], by[i][1], by[j][1])] = [0, Math.max(by[j][2] + 2, day + Math.floor(n++ * 1.5))]; i = j + 1; }
}

/** Solid: remembered over a gap of a month or more, and not missed since. */
const solid = (m: Mem) => known(m) && (m.g ?? (m.b >= 5 ? 30 : 0)) >= 30;
export const strength = (m: Mem | undefined) => (!m ? 0 : m.x || m.b < 1 ? 1 : !known(m) ? 2 : !solid(m) ? 3 : 4);
export function counts(st = state) { let rem = 0, learning = 0, sol = 0, phrases = 0; for (const [id, m] of Object.entries(st.w)) { if (id.startsWith('ph:')) { phrases++; continue; } if (known(m)) { rem++; if (solid(m)) sol++; } else learning++; } return { rem, learning, solid: sol, phrases }; }
export function right7(day: number) { let a = 0, m = 0; for (let d = day - 6; d <= day; d++) { const h = state.hist[d]; if (h) { a += h[0] || 0; m += h[1] || 0; } } return { a, r: a ? (a - m) / a : 0 }; }
