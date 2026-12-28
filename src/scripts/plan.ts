// What to study today (v4). About 12 minutes: review, the next verses of your surah, a few new words, and one verse you have never seen.
import { state, isMet, isKnown } from './store';
import { items, surahs, surah, vreq, places, placeOf, canonOf, type Item, type Verse, type Place } from './data';
import { dayNum } from './util';
import { lang } from './i18n';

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
 *  About half are small (joined parts and linking words); with one new word a day, small and main words take turns. */
export async function newWords(N: number, s: number, vs: Verse[], skip: string[] = []): Promise<New[]> {
  const all = await items(), out: New[] = [], taken = new Set<string>(skip);
  const free = (x: Item) => !!x.c && !isMet(x.id) && !taken.has(x.id);
  const add = (x: Item, p: Place, from: New['from']) => { out.push({ id: x.id, p, from }); taken.add(x.id); };
  const here: { x: Item; p: Place }[] = [];
  for (const V of vs) V.w.forEach((w, i) => { for (const ix of w[0]) { const x = canonOf(all, all[ix]); if (x.k === 'l' && x.n >= USEFUL && !w[5] && agrees(x, w[2])) here.push({ x, p: placeOf(s, V, i) }); } });
  here.sort((a, b) => b.x.n - a.x.n);
  // On days with only one or two new words, a surah word must be a frequent one too.
  const room = Math.max(1, Math.floor(N * 0.34)), least = N < 3 ? 60 : USEFUL;
  for (const { x, p } of here) { if (out.length >= Math.min(room, N)) break; if (free(x) && x.n >= least) add(x, p, 'surah'); }
  // Nothing useful left in today's verses: words that come back in the verses you already studied.
  if (out.length < Math.min(room, N)) {
    const vr = await vreq(), ss = await surahs(), seen = new Map<number, [number, string, number]>();
    for (const key of Object.keys(state.lv)) { const [a, v] = key.split(':').map(Number); vr[ss[a - 1].start + v - 1]?.forEach((w, i) => { for (const ix of w) { const k = all.indexOf(canonOf(all, all[ix])), e = seen.get(k); if (e) e[0]++; else seen.set(k, [1, key, i]); } }); }
    for (const [ix, [c, key, i]] of [...seen].sort((a, b) => b[1][0] - a[1][0])) {
      if (out.length >= Math.min(room, N)) break; const x = all[ix]; if (c < 2 || x.k !== 'l' || isFn(x) || x.n < least || !free(x)) continue;
      const [a, v] = key.split(':').map(Number), V = (await surah(a))[v - 1]; if (!V.w[i][5] && agrees(x, V.w[i][2])) add(x, placeOf(a, V, i), 'surah');
    }
  }
  // The very frequent small words (مِن, فِى, و …) are in almost every verse: while any with 1,000+ places is left, more of them.
  const big = all.some((y) => y.al == null && y.n >= 1000 && free(y) && (y.k !== 'l' || isFn(y)));
  let small = out.filter((o) => o.id.includes('#')).length; const most = Math.max(1, Math.floor(N / 2) + (big && N > 2 ? 1 : 0));
  // Joined parts (ٱل, وَ) and separate small words (مِن, فِى) are mixed: joined ones take at most half, rounded up.
  let joined = 0; const mostJ = Math.ceil(most / 2);
  for (const y of all) {
    if (out.length >= N) break;
    if (y.al != null || !free(y) || y.n < 3) continue;
    const sm = y.k !== 'l' || isFn(y); if (sm && (small >= most || (N === 1 && !skip.length && dayNum() % 2))) continue;
    if (y.k !== 'l' && joined >= mostJ && !skip.length) continue;
    const ps = await places(y); if (!ps.length) continue;
    add(y, ps[0], 'freq'); if (sm) small++; if (y.k !== 'l') joined++;
  }
  return out;
}
const stem = (x: string) => x.replace(/(ies|es|s|ed|e|y)$/, '');
/** The meaning at this place matches the meaning the word is taught with. */
export function agrees(x: Item, en: string | null) { if (!x.c || !en) return false; const g = ' ' + en.toLowerCase().replace(/[^\p{L}' -]/gu, ' ').replace(/\s+/g, ' ') + ' '; return x.c.en.toLowerCase().split(', ').some((m) => g.includes(' ' + stem(m))); }

export type NV = { s: number; v: number; unknown: number[] };
/** Verses you have never seen in the app, built almost only from words you have already been taught. Newest words first. */
export async function newVerses(count: number, not: string[] = []): Promise<NV[]> {
  const [all, vr, ss] = await Promise.all([items(), vreq(), surahs()]), day = dayNum();
  const met = new Uint8Array(all.length), val = new Float32Array(all.length);
  all.forEach((x, i) => { const y = canonOf(all, x), m = state.w[y.id]; if (m && m.f < day) { met[i] = 1; val[i] = isKnown(y.id) ? 0.3 : m.b < 1 || m.x ? -0.3 : 1; } else if (y.k !== 'l') met[i] = 2; });
  // Verses with the same words (a refrain, 26:109 and 26:127) count as one: seen once, seen.
  const same = (i: number) => vr[i].join('|'), at = (k: string) => { const [s, v] = k.split(':').map(Number); return ss[s - 1].start + v - 1; };
  const seen = new Set([...Object.keys(state.lv), ...Object.keys(state.nv)].map((k) => same(at(k))));
  const out: (NV & { sc: number })[] = [];
  for (const S of ss) for (let i = S.start; i < S.start + S.ayas; i++) {
    const V = vr[i]; if (V.length < 3 || V.length > 12) continue; const v = i - S.start + 1, key = `${S.n}:${v}`;
    if (state.lv[key] || state.nv[key] || state.sv[key] || not.includes(key) || seen.has(same(i))) continue;
    const unknown: number[] = []; let use = 0;
    V.forEach((w, k) => { if (!w.length || w.some((x) => !met[x])) unknown.push(k); else for (const x of w) if (all[x].k === 'l') use += val[x]; });
    if (unknown.length > 1 || (unknown.length === 1 && V.length < 5)) continue;
    out.push({ s: S.n, v, unknown, sc: use / Math.sqrt(V.length) - unknown.length * 0.8 + V.length * 0.12 });
  }
  out.sort((a, b) => b.sc - a.sc);
  const pick: NV[] = [], su = new Set<number>(); for (const x of out) { if (pick.length >= count) break; const text = same(ss[x.s - 1].start + x.v - 1); if (su.has(x.s) || seen.has(text)) continue; su.add(x.s); seen.add(text); pick.push({ s: x.s, v: x.v, unknown: x.unknown }); }
  return pick;
}

/** Wrong choices for a new verse: other verses with as many of the same words as possible and about the same length,
 *  so one known word is not enough to find the right meaning. */
export async function lookalikes(s: number, v: number): Promise<[number, number][]> {
  const [all, vr, ss] = await Promise.all([items(), vreq(), surahs()]), at = ss[s - 1].start + v - 1, main = (x: number) => all[x].k === 'l' && !isFn(all[x]);
  const mine = new Set(vr[at].flat().map((x) => all.indexOf(canonOf(all, all[x])))), n = vr[at].length, text = vr[at].join('|'), out: [number, number, number][] = [], used = new Set([text]);
  for (const S of ss) for (let i = S.start; i < S.start + S.ayas; i++) {
    const V = vr[i], k = V.length; if (k < 3 || k < n * 0.6 || k > n * 1.6 + 1 || used.has(V.join('|'))) continue;
    let sc = 0; const got = new Set<number>(); for (const w of V) for (const x of w) { const y = all[x].al ?? x; if (mine.has(y) && !got.has(y)) { got.add(y); sc += main(y) ? (state.w[all[y].id] ? 3 : 2) : 0.4; } }
    if (sc >= 2) { used.add(V.join('|')); out.push([sc - Math.abs(k - n) * 0.15, S.n, i - S.start + 1]); }
  }
  return out.sort((a, b) => b[0] - a[0]).slice(0, 14).map(([, a, b]) => [a, b]);
}
const SMALL = new Set('the and most who whom which that those they them their will have has had was were are his her your our you for from with not this then those çok ile için olan onlar onların onları sizin sizi bizim kimse kimseler şey var'.split(' '));
/** Words to look for in a verse: main words with a meaning of their own here. The ones you do not remember yet come first. */
export async function toFind(vs: Verse[], count: number): Promise<{ v: number; i: number; g: string }[]> {
  const all = await items(), L = lang() === 'tr' ? 1 : 2, out: { v: number; i: number; g: string; sc: number }[] = [], tidy = (g: string) => g.replace(/\([^)]*\)|\[[^\]]*\]/g, ' ').replace(/\s+/g, ' ').trim(), n = new Map<string, number>();
  const cut = (g: string) => new Set(g.toLocaleLowerCase().split(/[^\p{L}']+/u).filter((x) => x.length > 2 && !SMALL.has(x)).map((x) => x.slice(0, 5)));
  for (const V of vs) V.w.forEach((w) => { const g = tidy(w[L] || ''); for (const k of cut(g)) n.set(k, (n.get(k) || 0) + 1); });
  for (const V of vs) V.w.forEach((w, i) => { const g = tidy(w[L] || ''), x = w[0].map((y) => all[y]).find((y) => y.k === 'l' && !isFn(y)); if (!x || !g || w[5] || ![...cut(g)].length || [...cut(g)].some((k) => n.get(k)! > 1)) return; const id = canonOf(all, x).id; out.push({ v: V.n, i, g, sc: (isMet(id) ? (isKnown(id) ? 1 : 2) : 0.6) + Math.min(1, x.n / 100) + Math.random() * 0.8 - (x.ar.startsWith('ٱللَّه') || x.id === 'l:{ll~ah' ? 3 : 0) }); });
  out.sort((a, b) => b.sc - a.sc); const pick: typeof out = []; for (const o of out) if (pick.length < count && !pick.some((p) => p.v === o.v && Math.abs(p.i - o.i) < 2)) pick.push(o);
  return pick.map(({ v, i, g }) => ({ v, i, g }));
}
