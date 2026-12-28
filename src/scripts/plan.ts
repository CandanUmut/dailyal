// What to study today (v4). About 15 minutes: review, the next verses of your surah, a few new words, and one verse you have never seen.
import { state, isMet, isKnown, given } from './store';
import { items, surahs, surah, vreq, tlen, places, placeOf, canonOf, TRANSLATORS, type Item, type Verse, type Place, type Word } from './data';
import { dayNum, shuffle } from './util';
import { checkSet, similar } from './trans';
import { lang } from './i18n';
import { agreesTr } from './agree.mjs';

/** The course: Al-Fatiha, the short surahs most often recited, the rest of Juz 30 from shortest, then Juz 29 and the other surahs from shortest. */
const FIRST = [1, 112, 113, 114, 108, 103, 110, 106, 105, 107, 109, 111, 102, 104, 101, 100, 99, 97, 95, 94, 93];
export async function course() {
  const ss = await surahs(), rest = ss.filter((s) => !FIRST.includes(s.n)), by = (a: typeof ss) => a.sort((x, y) => x.ayas - y.ayas).map((s) => s.n);
  return [...FIRST, ...by(rest.filter((s) => s.n >= 78)), ...by(rest.filter((s) => s.n >= 67 && s.n < 78)), ...by(rest.filter((s) => s.n < 67))];
}
export const VERSE_WORDS = 12, MAX_VERSES = 3, USEFUL = 5;
export const readV = (s: number, v: number) => !!state.lv[`${s}:${v}`];

/** Main and linking words of a verse that were not taught yet, in order (Al-Fatiha: all of them are taught, so that its verses are really understood). */
export async function freshIn(V: Verse, not = new Set<string>()) { const all = await items(), out: { x: Item; i: number }[] = []; V.w.forEach((w, i) => { for (const ix of w[0]) { const x = canonOf(all, all[ix]); if (x.k === 'l' && !!x.c && !isMet(x.id) && !w[5] && !not.has(x.id)) { not.add(x.id); out.push({ x, i }); } } }); return out; }
/** At most this many new words with the verses of Al-Fatiha in one lesson: 1:1-3, 1:4-5, 1:6, 1:7. */
export const FATIHA = 6;
/** The next verses of the surah you are in: up to 3, stopping at about 12 words. */
export async function nextVerses(): Promise<{ s: number; vs: Verse[] } | null> {
  for (const s of await course()) {
    const all = await surah(s), i = all.findIndex((V) => !readV(s, V.n)); if (i < 0) continue;
    const vs: Verse[] = [], got = new Set<string>(); let w = 0;
    for (const V of all.slice(i)) { if (readV(s, V.n) || vs.length === MAX_VERSES || (vs.length && w + V.t.length > VERSE_WORDS)) break; if (s === 1) { await freshIn(V, got); if (vs.length && got.size > FATIHA) break; } vs.push(V); w += V.t.length; }
    return { s, vs };
  }
  return null;
}
export type New = { id: string; p: Place; from: 'surah' | 'freq' };
/** How often each word comes in Al-Fatiha and Juz 30, the surahs this course goes through first. */
let nearP: Promise<Map<string, number>> | undefined;
const nearCount = () => (nearP ||= (async () => { const [all, vr, ss] = await Promise.all([items(), vreq(), surahs()]), m = new Map<string, number>(); for (const S of ss) if (S.n === 1 || S.n >= 78) for (let i = S.start; i < S.start + S.ayas; i++) for (const ix of vr[i].flat()) { const id = canonOf(all, all[ix]).id; m.set(id, (m.get(id) || 0) + 1); } return m; })());
const isFn = (x: Item) => x.k === 'l' && x.id.includes('#');
/** New words: first every word of Al-Fatiha, then about 2 in 5 from the verses you study; the rest are the most frequent you do not know yet.
 *  About half are small (joined parts and linking words); with one new word a day, small and main words take turns. */
export async function newWords(N: number, s: number, vs: Verse[], skip: string[] = []): Promise<New[]> {
  const all = await items(), out: New[] = [], taken = new Set<string>(skip);
  const free = (x: Item) => !!x.c && !isMet(x.id) && !taken.has(x.id);
  // Words that are easily mixed up (هُوَ and هُمْ, the two مَا) keep some days between them.
  const day = dayNum(), prs = all.filter((x) => x.k === 'pr'), tooNear = (y: Item) => (y.k === 'pr' ? prs : y.hm ? all.filter((x) => x.hm && x.ar === y.ar) : []).some((x) => x.id !== y.id && (taken.has(x.id) || (state.w[x.id]?.f ?? -99) > day - (y.k === 'pr' ? 3 : 6)));
  const add = (x: Item, p: Place, from: New['from']) => { out.push({ id: x.id, p, from }); taken.add(x.id); };
  // 1. Al-Fatiha completely first (said in every prayer), however rare a word is. 2. Then words of the verses you study, today's and earlier ones:
  // those that come back most in the short surahs that follow, and in the Quran.
  const vr = await vreq(), ss = await surahs(), near = await nearCount(), here = new Map<string, { x: Item; s: number; v: number; i: number; c: number }>();
  const look = async (a: number, V: Verse, c: number) => V.w.forEach((w, i) => { for (const ix of w[0]) { const x = canonOf(all, all[ix]); if (x.k !== 'l' || !free(x) || w[5] || (isFn(x) && a !== 1)) continue; const e = here.get(x.id); if (!e && (a === 1 || fitsHere(x, w))) here.set(x.id, { x, s: a, v: V.n, i, c }); } });
  for (const V of vs) await look(s, V, 6);
  const today = new Set(vs.map((V) => `${s}:${V.n}`)), done = Object.keys(state.lv).filter((k) => !today.has(k)).map((k) => k.split(':').map(Number)).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  for (const [a, v] of done) if (a === 1) await look(1, (await surah(1))[v - 1], 0);
  const fat = [...here.values()].filter((o) => o.s === 1).sort((a, b) => b.x.n - a.x.n); // the most frequent of them first: Allah, Lord
  for (const [a, v] of done) if (!fat.length || (a >= 108 && a <= 114)) { if (vr[ss[a - 1].start + v - 1].flat().some((ix) => free(canonOf(all, all[ix])))) await look(a, (await surah(a))[v - 1], 0); }
  const worth = (x: Item) => (near.get(x.id) || 0) * 1.2 + Math.log2(x.n) * 1.5;
  // One new word a day (while you catch up): the most frequent one there is. A main word and a small word take turns; a rare word of your surah waits.
  // The last seven surahs are said in most prayers: every main word of theirs is taught, however rare.
  const prayed = (o: { s: number }) => o.s >= 108;
  const words = [...here.values()].filter((o) => o.s !== 1 && (prayed(o) && (o.x.n >= 20 || Object.keys(state.w).length >= 40) || (N < 3 ? o.x.n >= 60 || (near.get(o.x.id) || 0) >= 3 : o.x.n >= USEFUL || (near.get(o.x.id) || 0) >= 3))).sort((a, b) => worth(b.x) + b.c - worth(a.x) - a.c);
  // Their rare words would always lose against frequent ones, so one place a day is kept for them.
  const start = Object.keys(state.w).length < 40, rare = start ? [] : words.filter((o) => prayed(o) && o.x.n < 60), sur = rare.length ? [rare[0], ...words.filter((o) => o !== rare[0] && !rare.includes(o)), ...rare.slice(1)] : words;
  // While words of Al-Fatiha are left and you already study another surah: one of the first, two of the second, so that surah is not read without its words.
  const both = fat.length > 0 && sur.length > 0 && N >= 4, room = both ? 3 : Math.max(1, Math.round(N * (fat.length ? 0.6 : 0.4)));
  // Verses of Al-Fatiha: all their words, in the order of the verse, so that at the end the whole verse is understood.
  if (s === 1) { const got = new Set<string>(skip); for (const V of vs) for (const { x, i } of await freshIn(V, got)) if (out.length < N) add(x, placeOf(1, V, i), 'surah'); }
  const list = s === 1 && vs.length ? [] : N === 1 ? [] : both ? [...fat.slice(0, 1), ...sur.slice(0, 2), ...fat.slice(1)] : fat.length ? fat : sur;
  for (const o of list) { if (out.length >= Math.min(room, N)) break; const V = (await surah(o.s))[o.v - 1]; if (free(o.x)) add(o.x, placeOf(o.s, V, o.i), 'surah'); }
  // The very frequent small words (مِن, فِى, و …) are in almost every verse: while any with 1,000+ places is left, more of them.
  const big = all.some((y) => y.al == null && y.n >= 1000 && free(y) && (y.k !== 'l' || isFn(y)));
  let small = s === 1 ? 0 : out.filter((o) => o.id.includes('#')).length; const most = Math.max(1, Math.floor(N / 2) + (big && N > 1 ? 1 : 0));
  // Joined parts (ٱل, وَ) and separate small words (مِن, فِى) are mixed: joined ones take at most half, rounded up.
  // With one place left they take turns.
  const metJ = Object.keys(state.w).filter((x) => /^(p|pr):/.test(x)).length, metS = Object.keys(state.w).filter((x) => x.startsWith('l:') && x.includes('#')).length;
  let joined = 0; const mostJ = N > 1 && N - out.length === 1 && metJ >= metS ? 0 : Math.min(Math.ceil(most / 2), Math.ceil((N - out.length) / 2));
  for (const y of all) {
    if (out.length >= N) break;
    if (y.al != null || !free(y) || y.n < 3 || tooNear(y)) continue;
    const sm = y.k !== 'l' || isFn(y); if (sm && (small >= most || (N === 1 && !skip.length && (dayNum() % 2 || y.id === 'p:al')))) continue;
    if (N === 1 && !skip.length && !sm && !(dayNum() % 2) && all.some((z) => z.al == null && z.n >= 300 && z.id !== 'p:al' && free(z) && (z.k !== 'l' || isFn(z)))) continue;
    if (y.k !== 'l' && joined >= mostJ && !skip.length) continue;
    const ps = await places(y); if (!ps.length) continue;
    add(y, ps[0], 'freq'); if (sm) small++; if (y.k !== 'l') joined++;
  }
  return out;
}
const stem = (x: string) => x.replace(/(ies|es|s|ed|e|y)$/, '');
/** The meaning at this place matches the meaning the word is taught with. */
export function agrees(x: Item, en: string | null) { if (!x.c || !en) return false; const g = ' ' + en.toLowerCase().replace(/[^\p{L}' -]/gu, ' ').replace(/\s+/g, ' ') + ' '; return (x.c.m || x.c.en).toLowerCase().split(', ').some((m) => g.includes(' ' + stem(m))); }

/** The same, in the language you study in: in Turkish both the English and the Turkish meaning of this place must fit. */
export const fitsHere = (x: Item, w: Word) => agrees(x, w[2]) && (lang() !== 'tr' || (!w[6] && agreesTr(x.c?.tr, w[1])));

export type NV = { s: number; v: number; unknown: number[]; back?: 1 };
/** Verses you have never seen in the app, built almost only from words you have already been taught. Verses that hold words waiting for review come first, then the newest words. */
export async function newVerses(count: number, not: string[] = [], due = new Set<string>()): Promise<NV[]> {
  const [all, vr, ss] = await Promise.all([items(), vreq(), surahs()]), day = dayNum();
  const met = new Uint8Array(all.length), val = new Float32Array(all.length);
  all.forEach((x, i) => { const y = canonOf(all, x), m = state.w[y.id]; if (given.has(y.id)) met[i] = 2; else if (m && m.f < day) { met[i] = 1; val[i] = due.has(y.id) ? 2.2 : isKnown(y.id) ? 0.3 : m.b < 1 || m.x ? -0.3 : 1; } else if (y.k !== 'l') met[i] = 2; });
  // Verses with the same words (a refrain, 26:109 and 26:127) count as one: seen once, seen.
  const same = (i: number) => vr[i].join('|'), at = (k: string) => { const [s, v] = k.split(':').map(Number); return ss[s - 1].start + v - 1; };
  const seen = new Set([...Object.keys(state.lv), ...Object.keys(state.nv)].map((k) => same(at(k))));
  // Nearly the same as a verse you have seen (19:36 is 3:51 with "and") is not new: more than 60% of the same words, or all its main words in one seen verse.
  const setOf = (i: number) => new Set(vr[i].flat().map((x) => all[x].al ?? x)), old = [...Object.keys(state.lv), ...Object.keys(state.nv), ...Object.keys(state.sv), ...not].map((k) => setOf(at(k)));
  const close = (i: number) => { const A = setOf(i), M = [...A].filter((x) => all[x].k === 'l' && !isFn(all[x])); return old.some((B) => { let c = 0; for (const x of A) if (B.has(x)) c++; return c / (A.size + B.size - c) > 0.6 || M.every((x) => B.has(x)); }); };
  const out: (NV & { sc: number })[] = [];
  for (const S of ss) for (let i = S.start; i < S.start + S.ayas; i++) {
    const V = vr[i]; if (V.length < 3 || V.length > 12) continue; const v = i - S.start + 1, key = `${S.n}:${v}`;
    if (state.lv[key] || state.nv[key] || state.sv[key] || not.includes(key) || seen.has(same(i))) continue;
    const unknown: number[] = []; let use = 0;
    V.forEach((w, k) => { if (!w.length || w.some((x) => !met[x])) unknown.push(k); else for (const x of w) if (all[x].k === 'l') use += val[x]; });
    // At least two different main words you were taught (Allah does not count): fewer say nothing about understanding.
    if (new Set(V.flat().filter((x) => met[x] === 1 && all[x].k === 'l' && !isFn(all[x]) && all[x].id !== 'l:{ll~ah').map((x) => all[x].al ?? x)).size < 2) continue;
    if (unknown.length > 1 || (unknown.length === 1 && V.length < 5)) continue;
    out.push({ s: S.n, v, unknown, sc: use / Math.sqrt(V.length) - unknown.length * 2 + V.length * 0.12 });
  }
  out.sort((a, b) => b.sc - a.sc);
  const pick: NV[] = [], su = new Set<number>(); for (const x of out) { if (pick.length >= count) break; const text = same(ss[x.s - 1].start + x.v - 1); const g = ss[x.s - 1].start + x.v - 1; if (su.has(x.s) || seen.has(text) || close(g)) continue; old.push(setOf(g)); su.add(x.s); seen.add(text); pick.push({ s: x.s, v: x.v, unknown: x.unknown }); }
  return pick;
}

/** Two verses with nearly the same main words (90:20 and 104:8, both "closed in" upon them) say nearly the same: never two choices of one question. Names do not count. */
export function sameSense(all: Item[], a: Verse, b: Verse): boolean {
  const m = (V: Verse) => new Set(V.w.flatMap((w) => w[0]).map((i) => canonOf(all, all[i])).filter((x) => x.k === 'l' && !isFn(x) && !given.has(x.id)).map((x) => x.id)), A = m(a), B = m(b), least = Math.min(A.size, B.size);
  return least > 0 && [...A].filter((x) => B.has(x)).length / least >= 0.75;
}
/** Wrong choices for a new verse: other verses with as many of the same words as possible and about the same length,
 *  so one known word is not enough to find the right meaning. */
export async function lookalikes(s: number, v: number): Promise<[number, number][]> {
  const [all, vr, ss, tl] = await Promise.all([items(), vreq(), surahs(), tlen()]), at = ss[s - 1].start + v - 1, L = lang() === 'tr' ? 1 : 0, far = (i: number) => Math.abs(Math.log((tl[i][L] || 1) / (tl[at][L] || 1))), main = (x: number) => all[x].k === 'l' && !isFn(all[x]);
  const mine = new Set(vr[at].flat().map((x) => all.indexOf(canonOf(all, all[x])))), n = vr[at].length, text = vr[at].join('|'), out: [number, number, number][] = [], used = new Set([text]);
  for (const S of ss) for (let i = S.start; i < S.start + S.ayas; i++) {
    const V = vr[i], k = V.length; if (k < 2 || k < n * 0.5 || k > n * 1.8 + 1 || far(i) > 0.34 || used.has(V.join('|'))) continue;
    let sc = 0; const got = new Set<number>(); for (const w of V) for (const x of w) { const y = all[x].al ?? x; if (mine.has(y) && !got.has(y)) { got.add(y); sc += main(y) ? (state.w[all[y].id] ? 3 : 2) : 0.4; } }
    if (sc >= 2) { used.add(V.join('|')); out.push([sc - far(i) * 4, S.n, i - S.start + 1]); }
  }
  // Greedy: together the choices should hold every main word of the verse, so that no single known word gives the answer away.
  const size = (o: [number, number, number]) => Math.sign(tl[ss[o[1] - 1].start + o[2] - 1][L] - tl[at][L]), sorted = out.sort((a, b) => b[0] - a[0]), top = [...sorted.filter((o) => size(o) < 0).slice(0, 40), ...sorted.filter((o) => size(o) >= 0).slice(0, 50)], left = new Set([...mine].filter(main)), res: [number, number][] = [];
  while (top.length && res.length < 18) {
    let bi = 0, bs = -1; const want = res.length % 2 ? -1 : 1, has = top.some((o) => (size(o) < 0 ? -1 : 1) === want); // one shorter, one longer in turn
    top.forEach((o, i) => { const [sc, a, b] = o; if (has && (size(o) < 0 ? -1 : 1) !== want) return; const g = vr[ss[a - 1].start + b - 1].flat().filter((x) => left.has(all[x].al ?? x)).length * 4 + sc; if (g > bs) { bs = g; bi = i; } });
    const [, a, b] = top.splice(bi, 1)[0]; res.push([a, b]); if (res.length < 3) for (const x of vr[ss[a - 1].start + b - 1].flat()) left.delete(all[x].al ?? x);
  }
  return res;
}
/** The question "what does this verse say?": its translation and three others that share its words. The right one is as often the shortest
 *  or the longest as any other, so its length says nothing. */
export async function verseChoices(s: number, V: Verse, avoid = new Set<string>(), /** asked before: other choices than the first time, where there are enough */ again = false): Promise<{ right: string; opts: string[]; by: string }> {
  const its = await items(), R = checkSet([V]).texts[0], pool: { V: Verse; y: string }[] = [], top: Verse[] = [];
  const take = (x: Verse | undefined) => { if (!x) return; const y = checkSet([x]).texts[0]; if (y && similar(y, R) < 0.6 && !sameSense(its, x, V) && !pool.some((o) => similar(o.y, y) > 0.6)) pool.push({ V: x, y }); };
  const near = await lookalikes(s, V.n); let miss = 0; for (const [a, v] of near) { if (pool.length === 10 || miss > 2) break; if (avoid.has(`${a}:${v}`)) continue; try { take((await surah(a))[v - 1]); } catch { miss++; /* offline */ } }
  const n = V.t.length; if (pool.length < 3) for (const x of shuffle((await surah(s)).filter((y) => y.n !== V.n && y.t.length >= 2 && !avoid.has(`${s}:${y.n}`))).sort((a, b) => Math.abs(a.t.length - n) - Math.abs(b.t.length - n))) { if (pool.length >= 5) break; take(x); }
  const shorter = pool.filter((o) => o.y.length < R.length), longer = pool.filter((o) => o.y.length >= R.length); let k = Math.floor(Math.random() * 4);
  k = Math.max(3 - longer.length, Math.min(k, shorter.length));
  // Of all sets of three with that many shorter ones: the set in which knowing one word of the verse helps least (its words stand in the wrong choices too).
  const all = await items(), main = (y: Verse) => new Set(y.w.flatMap((w) => w[0]).map((i) => all[i].al ?? i).filter((i) => all[i].k === 'l' && !isFn(all[i]) && all[i].id !== 'l:{ll~ah')), mine = [...main(V)].filter((i) => isMet(all[i].id)), set3 = (a: typeof pool, m: number): (typeof pool)[] => (m === 0 ? [[]] : a.flatMap((o, i) => set3(a.slice(i + 1), m - 1).map((r) => [o, ...r])));
  const inn = new Map(pool.map((o) => [o, main(o.V)])); let best: typeof pool = [...shorter.slice(0, k), ...longer.slice(0, 3 - k)], low = Infinity;
  const best3 = () => { low = Infinity; if (pool.length >= 3) for (const a of set3(shorter, k)) for (const b of set3(longer, 3 - k)) { const c = [...a, ...b], x = mine.reduce((n, i) => n + 1 / (1 + c.filter((o) => inn.get(o)!.has(i)).length), 0); if (x < low - 1e-9) { low = x; best = c; } } };
  best3(); if (again && pool.length >= 7) { const first = new Set(best); for (const a of [shorter, longer]) for (let i = a.length - 1; i >= 0; i--) if (first.has(a[i])) a.splice(i, 1); if (shorter.length + longer.length >= 3) { k = Math.max(3 - longer.length, Math.min(k, shorter.length)); best3(); } }
  top.push(...best.map((o) => o.V));
  const set = checkSet([V, ...top]); return { right: set.texts[0], opts: shuffle(set.texts), by: TRANSLATORS[set.id].name };
}
const SMALL = new Set('the and most who whom which that those they them their will have has had was were are his her your our you for from with not this then those çok ile için olan onlar onların onları sizin sizi bizim kimse kimseler şey var'.split(' '));
/** Words to look for in a verse: main words with a meaning of their own here. The ones you do not remember yet come first. */
export async function toFind(vs: Verse[], count: number, o: { due?: Set<string>; skip?: number[]; /** ask only these words; others only when there is none */ known?: (id: string) => boolean } = {}): Promise<{ v: number; i: number; g: string; id?: string }[]> {
  const all = await items(), L = lang() === 'tr' ? 1 : 2, out: { v: number; i: number; g: string; id: string; fit: boolean; sc: number }[] = [], tidy = (g: string) => g.replace(/\((the|a|an|of|of the|is|are|in)\)/gi, '$1').replace(/\([^)]*\)|\[[^\]]*\]/g, ' ').replace(/\s+/g, ' ').trim(), n = new Map<string, number>();
  const cut = (g: string) => new Set(g.toLocaleLowerCase().split(/[^\p{L}']+/u).filter((x) => x.length > 2 && !SMALL.has(x)).map((x) => x.slice(0, 5)));
  for (const V of vs) V.w.forEach((w) => { const g = tidy(w[L] || ''); for (const k of cut(g)) n.set(k, (n.get(k) || 0) + 1); });
  for (const V of vs) V.w.forEach((w, i) => {
    const g = tidy(w[L] || ''), x0 = w[0].map((y) => all[y]).find((y) => y.k === 'l' && !isFn(y)); if (!x0 || !g || w[5] || (L === 1 && w[6]) || o.skip?.includes(i) || ![...cut(g)].length || [...cut(g)].some((k) => n.get(k)! > 1)) return;
    const x = canonOf(all, x0), fit = fitsHere(x, w); out.push({ v: V.n, i, g, id: x.id, fit, sc: (o.due?.has(x.id) && fit ? 4 : 0) + (isMet(x.id) ? (isKnown(x.id) ? 1 : 2) : 0.6) + Math.min(1, x.n / 100) + Math.random() * 0.8 - (x.id === 'l:{ll~ah' ? 3 : 0) });
  });
  if (o.known && out.some((y) => o.known!(y.id))) out.splice(0, out.length, ...out.filter((y) => o.known!(y.id)));
  out.sort((a, b) => b.sc - a.sc); const pick: typeof out = []; for (const y of out) if (pick.length < count && !pick.some((p) => p.id === y.id || (p.v === y.v && Math.abs(p.i - y.i) < (count > 2 ? 1 : 2)))) pick.push(y);
  // id only where the meaning here is the one that was taught: then the tap counts as a review of that word.
  return pick.map(({ v, i, g, id, fit }) => ({ v, i, g, ...(fit && isMet(id) ? { id } : {}) }));
}
