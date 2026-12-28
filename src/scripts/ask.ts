// Builds one question about a word you were taught. The way of asking changes as the word gets stronger:
//  read (see the word) → ear (hear only this word, cut from the recitation) → recall (in another verse, think before the choices) → reverse (meaning to Arabic).
import { agreesTr } from './agree.mjs';
import { state } from './store';
import { items, itemById, places, surah, canonOf, type Item, type Place } from './data';
import { lang } from './i18n';
import { shuffle } from './util';
export type Mode = 'read' | 'ear' | 'recall' | 'reverse';
export type Q = { id: string; mode: Mode; p: Place; opts: string[]; right: string; again?: 1; first?: 1; chosen?: string; ready?: 1; back?: 1; mixed?: 1; /** by ear: the whole verse is played, because the word alone could mean two things */ whole?: 1 };
export const mean = (x: Item) => (x.c ? (lang() === 'tr' ? x.c.tr || x.c.en : x.c.en || x.c.tr) : '');
/** The Arabic shown on a card: for pronouns the attached form, which is what you hear most. */
export const face = (x: Item) => x.ar;
const RUNG: Mode[] = ['read', 'ear', 'recall', 'ear', 'reverse', 'ear', 'recall', 'ear'];
const kindOf = (x: Item) => (x.k !== 'l' ? x.k : x.id.includes('#') ? 'fn' : x.pos === 'V' ? 'v' : x.pos === 'PN' ? 'pn' : 'n');
const words = (g: string) => g.toLocaleLowerCase().replace(/\([^)]*\)/g, ' ').split(/[^\p{L}']+/u).filter((w) => w.length > 2 && !/^(the|and|for|ile|bir|you|not)$/.test(w)).map((w) => w.slice(0, 5));
/** Meanings that could also be right are never offered as wrong choices. */
const small = (x: Item) => x.k !== 'l' || x.id.includes('#');
/** Small words are compared whole: "not" and "did not", or "in" and "by, in", could both be right. */
const whole = (x: Item) => mean(x).toLocaleLowerCase().replace(/\([^)]*\)/g, ' ').split(/[^\p{L}'-]+/u).filter((w) => w && !/^(the|a|of|bir)$/.test(w));
export const clash = (x: Item, y: Item) => {
  if (x.k === 'ph' && y.k === 'ph') { // the same phrase in other words: "Göklerde ve yerde ne varsa" / "göklerde ne varsa"
    const a = mean(x).toLocaleLowerCase(), b = mean(y).toLocaleLowerCase(), A = new Set(words(a)), B = new Set(words(b)), both = [...A].filter((w) => B.has(w)).length;
    return a.includes(b) || b.includes(a) || both / Math.max(1, A.size + B.size - both) > 0.7;
  }
  if (small(x) || small(y)) { const W = new Set(whole(x)); if (whole(y).some((w) => W.has(w))) return true; }
  const A = new Set(words(mean(x))), sens = (lang() === 'tr' ? x.senses?.tr : x.senses?.en)?.flatMap(([g]) => words(g)) || []; sens.forEach((w) => A.add(w)); return mean(x) === mean(y) || words(mean(y)).some((w) => A.has(w) || (w.length > 2 && w.length < 5 && [...A].some((z) => z.length < 6 && (z.startsWith(w) || w.startsWith(z))))); };

const bones = (s: string) => s.normalize('NFD').replace(/[^\u0621-\u064A]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ت').replace(/ا/g, '');
/** How alike two words look and sound: shared letters in the same order (عمل / علم, أنزل / أرسل). */
const alike = (a: string, b: string) => { const p = bones(a), q = bones(b); if (p.length < 2 || q.length < 2) return 0; let c = 0; const r = [...q]; for (const x of p) { const i = r.indexOf(x); if (i >= 0) { c++; r.splice(i, 1); } } return c / Math.max(p.length, q.length); };
async function wrong(x: Item, n: number, not = new Set<string>()): Promise<Item[]> {
  const all = await items(), byId = await itemById(), k = kindOf(x);
  // Choices come first from words you are learning (you must tell them apart), then from words about as frequent.
  const known = shuffle(Object.keys(state.w).map((id) => byId.get(id)).filter((y): y is Item => !!y && kindOf(y) === k));
  const mine = known.slice(0, known.length < 15 ? 1 : 40), out: Item[] = [], share = x.k === 'ph' ? new Set(words(mean(x))) : null; // phrases: wrong choices that share a word come first
  // مَا "not" or "what": the other meaning of the same letters is the best wrong choice, because only the verse tells them apart.
  const same = x.hm ? all.filter((y) => y.id !== x.id && y.al == null && y.ar === x.ar && y.pos !== 'PN' && !(x.root && y.root === x.root) && mean(y) && !clash(x, y)).slice(0, 2) : [];
  out.push(...same.filter((y, i) => !same.slice(0, i).some((o) => clash(o, y))));
  const r0 = Math.max(0, (x.k === 'ph' ? 0 : x.r) - 60), near = x.k === 'ph' ? shuffle([...byId.values()].filter((y) => y.k === 'ph' && y.nat)).sort((p, q) => Math.min(3, Math.abs(mean(p).length - mean(x).length) / 8) - Math.min(3, Math.abs(mean(q).length - mean(x).length) / 8) + 1.5 * (Number(words(mean(q)).some((w) => share!.has(w))) - Number(words(mean(p)).some((w) => share!.has(w))))) : shuffle(all.slice(r0, r0 + 220).filter((y) => kindOf(y) === k));
  const any = shuffle(all.slice(0, 200).filter((y) => y.k === (x.k === 'ph' ? 'l' : x.k)));
  // One choice sounds like the right word, so you have to know it, not half-recognise it.
  const twin = x.k === 'l' && state.w[x.id]?.b ? shuffle(all.slice(0, 900).filter((y) => kindOf(y) === k && y.ar !== x.ar && alike(x.ar, y.ar) >= 0.66)).sort((a, b) => Number(!!state.w[b.id]) - Number(!!state.w[a.id])).slice(0, 4) : [];
  for (const y of [...twin.slice(0, 1), ...(share ? [] : mine), ...near, ...any]) { if (out.length === n) break; if (y.id === x.id || not.has(y.id) || y.al != null || !mean(y) || y.ar === x.ar || (x.root && y.root === x.root) /* "Malik" beside مَٰلِك "sahip" */ || clash(x, y) || out.some((o) => clash(o, y) || o.ar === y.ar)) continue; out.push(y); }
  return out;
}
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
  const x = x0.k === 'ph' ? x0 : canonOf(await items(), x0), ps = await places(x); if (!ps.length || !mean(x)) return null;
  const m = state.w[id], b = m?.b || 0, i = (m?.n || 0) + (o.salt || 0);
  // Verbs: the past form first (it is the one taught); after one right answer every other question uses a present form or a command, as in the Quran.
  const past = ps.filter((y) => !y.f || y.f.startsWith('PERF')), other = ps.filter((y) => y.f && !y.f.startsWith('PERF')), set = past.length && other.length ? (b >= 1 && i % 2 ? other : past) : ps;
  let mode = o.mode || RUNG[Math.min(b, RUNG.length - 1)], p = o.place || set[((past.length && other.length ? i >> 1 : i) + 1) % set.length]; // + 1: not first in the verse it was taught with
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
