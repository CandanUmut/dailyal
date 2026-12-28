// What to study today (v4). About 12 minutes: review, the next verses of your surah, a few new words, and one verse you have never seen.
import { state, isMet, isKnown } from './store';
import { items, surahs, surah, vreq, places, placeOf, canonOf, type Item, type Verse, type Place } from './data';
import { dayNum } from './util';

/** The course: Al-Fatiha, the short surahs most often recited, the rest of Juz 30 from shortest, then Juz 29 and the other surahs from shortest. */
const FIRST = [1, 112, 113, 114, 108, 103, 110, 106, 105, 107, 109, 111, 102, 104, 101, 100, 99, 97, 95, 94, 93];
export async function course() {
  const ss = await surahs(), rest = ss.filter((s) => !FIRST.includes(s.n)), by = (a: typeof ss) => a.sort((x, y) => x.ayas - y.ayas).map((s) => s.n);
  return [...FIRST, ...by(rest.filter((s) => s.n >= 78)), ...by(rest.filter((s) => s.n >= 67 && s.n < 78)), ...by(rest.filter((s) => s.n < 67))];
}
export const VERSE_WORDS = 12, MAX_VERSES = 3, USEFUL = 8;
export const readV = (s: number, v: number) => !!state.lv[`${s}:${v}`];

/** The next verses of the surah you are in: up to 3, stopping at about 12 words. */
export async function nextVerses(): Promise<{ s: number; vs: Verse[] } | null> {
  for (const s of await course()) {
    const all = await surah(s), i = all.findIndex((V) => !readV(s, V.n)); if (i < 0) continue;
    const vs: Verse[] = []; let w = 0;
    for (const V of all.slice(i)) { if (readV(s, V.n) || vs.length === MAX_VERSES || (vs.length && w + V.t.length > VERSE_WORDS)) break; vs.push(V); w += V.t.length; }
    return { s, vs };
  }
  return null;
}
export type New = { id: string; p: Place; from: 'surah' | 'freq' };
const isFn = (x: Item) => x.k === 'l' && x.id.includes('#');
/** New words: about a third from today's verses (only words that come 8+ times in the Quran), the rest the most frequent you do not know yet.
 *  At most half are small (joined parts and linking words): nouns and verbs carry the meaning, so they come every day too. */
export async function newWords(N: number, s: number, vs: Verse[]): Promise<New[]> {
  const all = await items(), out: New[] = [], taken = new Set<string>();
  const free = (x: Item) => !!x.c && !isMet(x.id) && !taken.has(x.id);
  const add = (x: Item, p: Place, from: New['from']) => { out.push({ id: x.id, p, from }); taken.add(x.id); };
  const here: { x: Item; p: Place }[] = [];
  for (const V of vs) V.w.forEach((w, i) => { for (const ix of w[0]) { const x = canonOf(all, all[ix]); if (x.k === 'l' && x.n >= USEFUL && !w[5] && agrees(x, w[2])) here.push({ x, p: placeOf(s, V, i) }); } });
  here.sort((a, b) => b.x.n - a.x.n);
  // On days with only one or two new words, a surah word must be a frequent one too.
  const room = Math.max(1, Math.floor(N * 0.34)), least = N < 3 ? 60 : USEFUL;
  for (const { x, p } of here) { if (out.length >= Math.min(room, N)) break; if (free(x) && x.n >= least) add(x, p, 'surah'); }
  let small = out.filter((o) => o.id.includes('#')).length; const most = Math.max(1, Math.floor(N / 2));
  for (const y of all) {
    if (out.length >= N) break;
    if (y.al != null || !free(y) || y.n < 3) continue;
    const sm = y.k !== 'l' || isFn(y); if (sm && small >= most) continue;
    const ps = await places(y); if (!ps.length) continue;
    add(y, ps[0], 'freq'); if (sm) small++;
  }
  return out;
}
const stem = (x: string) => x.replace(/(ies|es|s|ed|e|y)$/, '');
/** The meaning at this place matches the meaning the word is taught with. */
export function agrees(x: Item, en: string | null) { if (!x.c || !en) return false; const g = ' ' + en.toLowerCase().replace(/[^\p{L}' -]/gu, ' ').replace(/\s+/g, ' ') + ' '; return x.c.en.toLowerCase().split(', ').some((m) => g.includes(' ' + stem(m))); }

export type NV = { s: number; v: number; unknown: number[] };
/** Verses you have never seen in the app, built almost only from words you have already been taught. Newest words first. */
export async function newVerses(count: number): Promise<NV[]> {
  const [all, vr, ss] = await Promise.all([items(), vreq(), surahs()]), day = dayNum();
  const met = new Uint8Array(all.length), val = new Float32Array(all.length);
  all.forEach((x, i) => { const y = canonOf(all, x), m = state.w[y.id]; if (m && m.f < day) { met[i] = 1; val[i] = isKnown(y.id) ? 0.3 : m.b < 1 || m.x ? -0.3 : 1; } else if (y.k !== 'l') met[i] = 2; });
  const out: (NV & { sc: number })[] = [];
  for (const S of ss) for (let i = S.start; i < S.start + S.ayas; i++) {
    const V = vr[i]; if (V.length < 3 || V.length > 12) continue; const v = i - S.start + 1, key = `${S.n}:${v}`;
    if (state.lv[key] || state.nv[key]) continue;
    const unknown: number[] = []; let use = 0;
    V.forEach((w, k) => { if (!w.length || w.some((x) => !met[x])) unknown.push(k); else for (const x of w) if (all[x].k === 'l') use += val[x]; });
    if (unknown.length > 1 || (unknown.length === 1 && V.length < 5)) continue;
    out.push({ s: S.n, v, unknown, sc: use / Math.sqrt(V.length) - unknown.length * 0.8 + V.length * 0.12 });
  }
  out.sort((a, b) => b.sc - a.sc);
  const pick: NV[] = [], su = new Set<number>(); for (const x of out) { if (pick.length >= count) break; if (su.has(x.s)) continue; su.add(x.s); pick.push({ s: x.s, v: x.v, unknown: x.unknown }); }
  return pick;
}
