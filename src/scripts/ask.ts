// Builds one question about a word you were taught. The way of asking changes as the word gets stronger:
//  read / ear (see and hear the word) → recall (in another verse, think before the choices) → gap (which word is missing in this verse?) → reverse (meaning to Arabic).
//  listen (which of four written words do you hear?) trains the ear only: it never counts as remembering.
import { agreesTr } from './agree.mjs';
import { state, given } from './store';
import { items, itemById, places, surah, canonOf, type Item, type Place } from './data';
import { lang } from './i18n';
import { shuffle } from './util';
export type Mode = 'read' | 'ear' | 'recall' | 'reverse' | 'gap' | 'listen';
/** The choices are Arabic words ("which word do you hear?": only in its first step, then its meaning is asked). */
export const arabicQ = (q: Q) => q.mode === 'reverse' || q.mode === 'gap' || (q.mode === 'listen' && q.hear!.chosen == null);
export type Q = { id: string; mode: Mode; p: Place; opts: string[]; right: string; again?: 1; first?: 1; chosen?: string; ready?: 1; back?: 1; mixed?: 1; /** by ear: the whole verse is played, because the word alone could mean two things */ whole?: 1; /** pronunciation of the Arabic choices, [English, Turkish] */ os?: Record<string, [string, string]>; /** the word it was mixed up with, a choice again when the question comes back */ conf?: string; /** nearly a verse of today */ near?: 1; /** first step of "which word do you hear?" */ hear?: { opts: string[]; right: string; chosen?: string } };
export const mean = (x: Item) => (x.c ? (lang() === 'tr' ? x.c.tr || x.c.en : x.c.en || x.c.tr) : '');
/** The Arabic shown on a card: for pronouns the attached form, which is what you hear most. */
export const face = (x: Item) => x.ar;
const RUNG: Mode[] = ['read', 'ear', 'recall', 'gap', 'reverse', 'ear', 'gap', 'recall'];
const kindOf = (x: Item) => (x.k !== 'l' ? x.k : x.id.includes('#') ? 'fn' : x.pos === 'V' ? 'v' : x.pos === 'PN' ? 'pn' : 'n');
const words = (g: string) => g.toLocaleLowerCase().replace(/\([^)]*\)/g, ' ').split(/[^\p{L}']+/u).filter((w) => w.length > 2 && !/^(the|and|for|ile|bir|you|not)$/.test(w)).map((w) => w.slice(0, 5));
/** Meanings that could also be right are never offered as wrong choices. */
const small = (x: Item) => x.k !== 'l' || x.id.includes('#');
/** Small words are compared whole: "not" and "did not", or "in" and "by, in", could both be right. */
const whole = (x: Item) => mean(x).toLocaleLowerCase().replace(/\([^)]*\)/g, ' ').split(/[^\p{L}'-]+/u).filter((w) => w && !/^(the|a|of|bir)$/.test(w));
/** Translators use "deny", "reject" and "disbelieve" for all three, so one is never a wrong answer to another. */
const SAME = new Set(['l:kafara', 'l:ka*~aba', 'l:jaHadu']);
export const clash = (x: Item, y: Item) => {
  if (x.k === 'ph' && y.k === 'ph') { // the same phrase in other words: "Göklerde ve yerde ne varsa" / "göklerde ne varsa"
    const a = mean(x).toLocaleLowerCase(), b = mean(y).toLocaleLowerCase(), A = new Set(words(a)), B = new Set(words(b)), both = [...A].filter((w) => B.has(w)).length;
    return a.includes(b) || b.includes(a) || both / Math.max(1, A.size + B.size - both) > 0.7;
  }
  if (SAME.has(x.id) && SAME.has(y.id)) return true;
  if (small(x) || small(y)) { const W = new Set(whole(x)); if (whole(y).some((w) => W.has(w))) return true; }
  const A = new Set(words(mean(x))), sens = (lang() === 'tr' ? x.senses?.tr : x.senses?.en)?.flatMap(([g]) => words(g)) || []; sens.forEach((w) => A.add(w)); return mean(x) === mean(y) || words(mean(y)).some((w) => A.has(w) || (w.length > 2 && w.length < 5 && [...A].some((z) => z.length < 6 && (z.startsWith(w) || w.startsWith(z))))); };

const bones = (s: string) => s.normalize('NFD').replace(/[^\u0621-\u064A]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ت').replace(/ا/g, '');
/** How alike two words look and sound: shared letters in the same order (عمل / علم, أنزل / أرسل). */
const alike = (a: string, b: string) => { const p = bones(a), q = bones(b); if (p.length < 2 || q.length < 2) return 0; let c = 0; const r = [...q]; for (const x of p) { const i = r.indexOf(x); if (i >= 0) { c++; r.splice(i, 1); } } return c / Math.max(p.length, q.length); };
/** The words of the lesson being made: they are the best wrong choices, because only knowing them tells them apart. */
/** Two words of one verse that are easy to mix up. Once both were taught, each is a choice when the other is asked. */
export const PAIR: Record<string, string> = { 'l:r~aHoma`n': 'l:r~aHiym', 'l:r~aHiym': 'l:r~aHoma`n' };
let peers: string[] = [];
/** soon: words that are new later in this lesson; before their card they are never a choice. */
let soon = new Set<string>();
export const setPeers = (ids: string[], later: string[] = []) => { peers = ids; soon = new Set(later); };
const big = (x: Item) => (x.k === 'l' && !x.id.includes('#') ? 'main' : x.k === 'ph' ? 'ph' : 'small');
async function wrong(x: Item, n: number, not = new Set<string>()): Promise<Item[]> {
  const all = await items(), byId = await itemById(), k = kindOf(x);
  // Choices come first from words you are learning (you must tell them apart), then from words about as frequent.
  const known = shuffle(Object.keys(state.w).map((id) => byId.get(id)).filter((y): y is Item => !!y && kindOf(y) === k));
  const own = shuffle(peers.map((id) => byId.get(id)).filter((y): y is Item => !!y && big(y) === big(x)));
  // Of the first few words any kind of word will do: a choice nobody taught gives the answer away.
  const more = known.length < 8 ? shuffle(Object.keys(state.w).map((id) => byId.get(id)).filter((y): y is Item => !!y && big(y) === big(x))) : [];
  const mine = [...own.slice(0, 2), ...known.slice(0, 40), ...own.slice(2), ...more], out: Item[] = [], share = x.k === 'ph' ? new Set(words(mean(x))) : null; // phrases: wrong choices that share a word come first
  // مَا "not" or "what": the other meaning of the same letters is the best wrong choice, because only the verse tells them apart.
  const same = x.hm ? all.filter((y) => y.id !== x.id && y.al == null && y.ar === x.ar && y.pos !== 'PN' && !(x.root && y.root === x.root) && mean(y) && !clash(x, y)).slice(0, 2) : [];
  const pair = byId.get(PAIR[x.id] || ''); if (pair && !not.has(pair.id) && (state.w[pair.id] || peers.includes(pair.id))) out.push(pair);
  out.push(...same.filter((y, i) => !same.slice(0, i).some((o) => clash(o, y))));
  const r0 = Math.max(0, (x.k === 'ph' ? 0 : x.r) - 60), near = x.k === 'ph' ? shuffle([...byId.values()].filter((y) => y.k === 'ph' && y.nat)).sort((p, q) => Math.min(3, Math.abs(mean(p).length - mean(x).length) / 8) - Math.min(3, Math.abs(mean(q).length - mean(x).length) / 8) + 1.5 * (Number(words(mean(q)).some((w) => share!.has(w))) - Number(words(mean(p)).some((w) => share!.has(w))))) : shuffle(all.slice(r0, r0 + 220).filter((y) => kindOf(y) === k));
  const any = shuffle(all.slice(0, 200).filter((y) => y.k === (x.k === 'ph' ? 'l' : x.k)));
  // One choice sounds like the right word, so you have to know it, not half-recognise it.
  const twin = x.k === 'l' && state.w[x.id]?.b ? shuffle(all.slice(0, 900).filter((y) => kindOf(y) === k && y.ar !== x.ar && alike(x.ar, y.ar) >= 0.66)).sort((a, b) => Number(!!state.w[b.id]) - Number(!!state.w[a.id])).slice(0, 4) : [];
  for (const y of [...twin.slice(0, 1), ...(share ? [] : mine), ...near, ...any]) { if (out.length === n) break; if (y.id === x.id || not.has(y.id) || soon.has(y.id) || given.has(y.id) || y.al != null || !mean(y) || y.ar === x.ar || (x.root && y.root === x.root) /* "Malik" beside مَٰلِك "sahip" */ || clash(x, y) || out.some((o) => (PAIR[o.id] !== y.id && clash(o, y)) || o.ar === y.ar)) continue; out.push(y); }
  return out;
}
const tok = (p: Place) => p.t[p.w - (p.a || 0)];
const sayTok = (p: Place): [string, string] => { const k = p.w - (p.a || 0); return [p.p?.[0].split('|')[k] || '', p.p?.[1].split('|')[k] || '']; };
const front = (t: string, ar: string) => (/^ٱل/.test(t) ? 'al' : /^[وفبلك]/.test(t) && t[0] !== ar[0] ? t[0] : ''), tail = (t: string) => t.match(/[\u064B-\u0652](?=[^\u0621-\u064A]*$)/)?.[0] || '';
/** The place of y whose written form is most like the one asked, so that the ending or a joined "and" does not give the answer away. */
async function formLike(y: Item, x: Item, p: Place): Promise<Place | undefined> {
  const T = tok(p), cost = (z: Place) => (front(tok(z), y.ar) === front(T, x.ar) ? 0 : 2) + (tail(tok(z)) === tail(T) ? 0 : 1) + ((z.f || '') === (p.f || '') ? 0 : 2);
  return shuffle(await places(y)).sort((m, n) => cost(m) - cost(n))[0];
}
let heardMeans: string[] = [];
/** Three wrong Arabic words as the Quran writes them, beside the right one. */
async function arabicChoices(x: Item, p: Place, mode: 'gap' | 'listen'): Promise<Record<string, [string, string]> | null> {
  const all = await items(), byId = await itemById(), T = tok(p), os: Record<string, [string, string]> = { [T]: sayTok(p) }, inside = new Set<string>(); let cand: Item[];
  if (mode === 'gap') { // no word that is in this verse anyway
    try { for (const w of (await surah(p.s))[p.v - 1].w) for (const ix of w[0]) inside.add(canonOf(all, all[ix]).id); } catch { /* not on the phone: the words of the verse are compared below */ }
    cand = await wrong(x, 9, inside);
  } else cand = shuffle([...new Set([...peers, ...Object.keys(state.w)])].map((id) => byId.get(id)).filter((y): y is Item => !!y && y.k === 'l' && !y.hm && y.id !== x.id && !given.has(y.id) && !!mean(y) && !(x.root && x.root === y.root) && !clash(x, y) && !clash(y, x))).sort((m, n) => alike(x.ar, n.ar) - alike(x.ar, m.ar)).slice(0, 12); // only words you were taught
  const got: { t: string; s: [string, string]; c: number; y: Item }[] = [];
  for (const y of cand) { const z = await formLike(y, x, p); if (!z) continue; const t = tok(z); if (p.t.includes(t) || bones(t) === bones(T) || got.some((g) => bones(g.t) === bones(t) || (mode === 'listen' && clash(g.y, y)))) continue; got.push({ t, y, s: sayTok(z), c: (front(t, y.ar) === front(T, x.ar) ? 0 : 2) + (tail(t) === tail(T) ? 0 : 1) }); }
  if (got.length < 3) return null;
  if (mode === 'gap') got.sort((m, n) => m.c - n.c);
  for (const g of got.slice(0, 3)) os[g.t] = g.s;
  if (mode === 'listen') heardMeans = [mean(x), ...got.slice(0, 3).map((g) => mean(g.y))];
  return os;
}
/** The form of a word shown when it has to be matched: as it is recited, without a joined "and" or "so", verbs as "he did" when possible. */
export async function plainPlace(x: Item): Promise<Place | undefined> { return (await places(x)).filter((p) => (x.len || 1) === 1 && p.t.length).map((p) => ({ p, c: (p.c ? 0 : 1) + (front(tok(p), x.ar).replace('al', '') ? 4 : 0) + (p.f && !p.f.startsWith('PERF|3MS') ? 2 : 0) })).sort((m, n) => m.c - n.c)[0]?.p; }
/** What a question looks like to the learner; no more than two of the same look in a row. */
export const look = (q: Q) => (q.id.startsWith('ph:') ? 'phrase' : arabicQ(q) ? q.mode : q.mode === 'recall' || q.whole ? 'recall' : 'mean');
export const listening = () => state.set.quiet !== dayQuiet();
const dayQuiet = () => { const d = new Date(); return Math.floor((d.getTime() - d.getTimezoneOffset() * 60000) / 86400000); };
export const setQuiet = (on: boolean) => { state.set.quiet = on ? dayQuiet() : 0; };

/** "he said", "saw" → say, see: another form of the verb is not another meaning. */
const FORM = new Map('said=say saw=see seen=see came=come gave=give given=give knew=know known=know took=take taken=take made=make went=go gone=go found=find sent=send thought=think taught=teach left=leave forgot=forget stood=stand threw=throw became=become spoke=speak spoken=speak lost=lose met=meet sat=sit fell=fall fallen=fall chose=choose chosen=choose built=build ate=eat brought=bring sought=seek heard=hear did=do done=do does=do fought=fight told=tell swore=swear bore=bear wrote=write written=write drank=drink kept=keep held=hold struck=strike died=die dies=die led=lead'.split(' ').map((x) => x.split('=') as [string, string]));
const AUX = /^(he|she|it|they|we|you|i|him|them|us|will|would|has|have|had|is|are|was|were|be|been|surely|may)$/;
/** Other meanings the word has in the Quran (counted in the source), so you are not surprised by them: غَيْر also "not". At most two. */
export function also(x: Item): string[] {
  if (x.id === 'l:balaY`#ANS') return []; // بَلَىٰ "yes, it is so" after a "not": the source's "nay" beside "yes" would only confuse
  const sen = (lang() === 'tr' ? x.senses?.tr : x.senses?.en) || [], tot = sen.reduce((n, [, c]) => n + c, 0), verb = x.pos === 'V' && lang() !== 'tr', W = new Set([...whole(x), ...mean(x).toLocaleLowerCase().split(/[ ,]+/).filter(Boolean), ...(x.c?.m || '').toLowerCase().split(/[^a-z'-]+/).filter(Boolean)]), out: string[] = [];
  for (const [g, c] of sen) { let ws = g.toLocaleLowerCase().split(/[^\p{L}'-]+/u).filter(Boolean); if (verb) { ws = ws.filter((w) => !AUX.test(w)).map((w) => FORM.get(w) || w); if (!ws.length) continue; } if (c < 4 || c < tot * 0.06 || /[(]/.test(g) || (lang() === 'tr' && agreesTr(x.c?.tr, g)) /* adını is only a case of ad */ || ws.length > 2 || ws.some((w) => [...W].some((y) => y.slice(0, 4) === w.slice(0, 4) || (Math.min(y.length, w.length) > 2 && (y.startsWith(w) || w.startsWith(y)))))) continue; out.push(g); ws.forEach((w) => W.add(w)); if (out.length === 2) break; }
  return out;
}
export async function makeQ(id: string, o: { mode?: Mode; place?: Place; first?: boolean; again?: boolean; salt?: number } = {}): Promise<Q | null> {
  const x0 = (await itemById()).get(id); if (!x0) return null;
  const x = x0.k === 'ph' ? x0 : canonOf(await items(), x0), ps = await places(x); if (!ps.length || !mean(x) || given.has(x.id)) return null;
  const m = state.w[id], b = m?.b || 0, i = (m?.n || 0) + (o.salt || 0);
  // Verbs: the past form first (it is the one taught); after one right answer every other question uses a present form or a command, as in the Quran.
  const past = ps.filter((y) => !y.f || y.f.startsWith('PERF')), other = ps.filter((y) => y.f && !y.f.startsWith('PERF')), set = past.length && other.length ? (b >= 1 && i % 2 ? other : past) : ps;
  let mode = o.mode || RUNG[Math.min(b, RUNG.length - 1)], p = o.place || set[((past.length && other.length ? i >> 1 : i) + 1) % set.length]; // + 1: not first in the verse it was taught with
  if (mode === 'listen' || mode === 'gap') {
    const main = x.k === 'l' && !x.hm && x.al == null, one = (y: Place) => y.a == null && y.t.length === y.n && y.n >= 4 && y.n <= 12 && !!y.en && !!y.tr && y.t.filter((t) => t === tok(y)).length === 1 && !y.x;
    const fit = mode === 'listen' ? (listening() && main && bones(x.ar).length > 1 ? ps.filter((y) => y.c) : []) : main && !x.id.includes('#') ? (set.some(one) ? set : ps).filter(one) : [];
    const y = fit[(i + 1) % (fit.length || 1)], os = y && (await arabicChoices(x, y, mode));
    if (os && mode === 'listen') return { id, mode, p: y, right: mean(x), opts: shuffle(heardMeans), os, hear: { opts: shuffle(Object.keys(os)), right: tok(y) }, ...(o.first ? { first: 1 } : {}) };
    if (os) return { id, mode, p: y, right: tok(y), opts: shuffle(Object.keys(os)), os, ...(o.first ? { first: 1 } : {}) };
    mode = mode === 'gap' ? 'reverse' : 'read';
  }
  // A word with two meanings is heard inside a short verse, in which these letters come only once.
  let whole: 1 | undefined;
  if (mode === 'ear' && x.hm && listening() && !o.place) { const all = await items(); for (const y of [...ps.slice(i % ps.length), ...ps]) { if (y.a != null || y.n > 9) continue; try { if ((await surah(y.s))[y.v - 1].w.filter((w) => w[0].some((ix) => all[ix].ar === x.ar)).length === 1) { p = y; whole = 1; break; } } catch { break; } } }
  if (mode === 'ear' && !whole && (x.hm || !listening() || (x.k !== 'ph' && !p.c && (x.k !== 'l' || !o.place)))) mode = b >= 3 ? 'reverse' : 'recall';
  if (mode === 'reverse' && (x.hm || x.k !== 'l')) mode = 'recall';
  if (mode === 'read' && (x.hm || x.k !== 'l') && x.k !== 'ph') mode = 'recall';
  // A joined part by ear: the other parts of the same word are heard too, so they are not offered.
  const inside = new Set<string>(); if (mode === 'ear' && (x.k === 'p' || x.k === 'pr')) { const all = await items(); try { for (const ix of (await surah(p.s))[p.v - 1].w[p.w][0]) inside.add(all[ix].id); } catch { mode = 'recall'; } }
  const w = await wrong(x, 3, inside), val = (y: Item) => (mode === 'reverse' ? face(y) : mean(y));
  return { id, mode, p, right: val(x), opts: shuffle([val(x), ...w.map(val)]), ...(o.first ? { first: 1 } : {}), ...(o.again ? { again: 1 } : {}), ...(whole && mode === 'ear' ? { whole } : {}) };
}
