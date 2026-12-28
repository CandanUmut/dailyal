// Builds a study session as a list of cards (no drawing here, so the 90-day simulation in test/ runs exactly this code).
import { state, isMet, rollDay, given } from './store';
import { items, canonOf, itemById, surah, places, placeOf, TRANSLATORS, type Verse, phrases, type Item, type Place } from './data';
import { dueList, budget, counts, duePassages, passKey } from './memory';
import { nextVerses, newWords, newVerses, toFind, verseChoices, fitsHere, freshIn, lookalikes, sameSense, type New, type NV } from './plan';
import { checkSet, similar } from './trans';
import { WHO } from './grammar';
import { lang } from './i18n';
import { makeQ, listening, setQuiet, mean, clash, look, plainPlace, setPeers, type Q, type Mode } from './ask';
import { dayNum, shuffle } from './util';

/** "Which of these did you hear?": the word i of verse v is in the passage, the other meanings are not. */
export type Ear = { v: number; i: number; opts: string[]; right: string; chosen?: string; heard?: 1; /** asks what a whole verse said; the translator's name */ m?: string; /** only this verse is played, not the whole passage */ one?: 1 };
/** A studied passage that comes back: what did one of its verses say? Four translations; none of the wrong ones is from this passage. */
export async function earVerse(s: number, vs: Verse[]): Promise<Ear | undefined> {
  const V = shuffle(vs.filter((x) => x.t.length >= 3))[0] || vs[0], q = await verseChoices(s, V, new Set(vs.map((x) => `${s}:${x.n}`)));
  return q.opts.length === 4 ? { v: V.n, i: 0, right: q.right, opts: q.opts, m: q.by } : undefined;
}
/** Letters only, without a joined و or ف in front. */
const plainAr = (w: string) => w.normalize('NFD').replace(/[^\u0621-\u064A\u0671]/g, '').replace(/^[وف](?=.{3})/, '');
/** Today's verses by ear: one of them is played, the choices are what the others say. Each verse needs a meaning of its own. */
export async function earToday(s: number, vs: Verse[], V: Verse): Promise<Ear | undefined> {
  const all = await items(), pick = [V], ok = (x: Verse) => { if (pick.some((y) => sameSense(all, x, y)) || (!vs.includes(x) && x.w.some((w) => w[0].some((ix) => all[ix].id === 'l:walad')) /* "they attribute to the Most Merciful a son": what is denied elsewhere is no choice out of its context */)) return false; const t = checkSet([...pick, x]).texts; return !!t[t.length - 1] && t.slice(0, -1).every((y) => similar(y, t[t.length - 1]) < 0.6); };
  for (const x of shuffle(vs)) if (x !== V && ok(x)) pick.push(x);
  for (const [a, v] of await lookalikes(s, V.n)) { if (pick.length >= 4) break; if (a === s && vs.some((x) => x.n === v)) continue; try { const x = (await surah(a))[v - 1]; if (ok(x)) pick.push(x); } catch { /* not on the phone */ } }
  // Too few verses that look alike: others of the same surah, the ones about as long first.
  if (pick.length < 4) for (const x of shuffle((await surah(s)).filter((y) => y.t.length >= 2 && !vs.some((z) => z.n === y.n))).sort((p, q) => Math.abs(p.t.length - V.t.length) - Math.abs(q.t.length - V.t.length))) { if (pick.length >= 4) break; if (!pick.includes(x) && ok(x)) pick.push(x); }
  if (pick.length < 4) return; const set = checkSet(pick.slice(0, 4)); return { v: V.n, i: 0, right: set.texts[0], opts: shuffle(set.texts), m: TRANSLATORS[set.id].name, one: 1 };
}
export async function earOf(vs: Verse[], known: (id: string) => boolean = isMet): Promise<Ear | undefined> {
  const all = await items(), byId = await itemById(), main = (x: Item) => x.k === 'l' && !x.id.includes('#') && !!x.c && !given.has(x.id), here = new Map<string, Item>(), cand: { v: number; i: number; x: Item }[] = [];
  for (const V of vs) V.w.forEach((w, i) => { for (const ix of w[0]) { const x = canonOf(all, all[ix]); here.set(x.id, x); if (main(x) && !w[5] && known(x.id) && fitsHere(x, w)) cand.push({ v: V.n, i, x }); } });
  // Only words already taught: this checks what you can hear, not what you were never told.
  const pick = shuffle(cand)[0]; if (!pick) return;
  const met = shuffle(Object.keys(state.w).map((id) => byId.get(id)!).filter((x) => x && main(x))), out: Item[] = [], inside = [...here.values()];
  for (const y of [...met, ...shuffle(all.slice(0, 200).filter(main))]) { if (out.length === 3) break; if (here.has(y.id) || !mean(y) || inside.some((x) => clash(x, y)) || out.some((o) => clash(o, y))) continue; out.push(y); }
  return out.length === 3 ? { v: pick.v, i: pick.i, right: mean(pick.x), opts: shuffle([mean(pick.x), ...out.map(mean)]) } : undefined;
}
/** A word to look for in a verse: verse v, word i, its meaning there. */
export type Find = { v: number; i: number; g: string; id?: string };
/** Put the meanings in place: verse v, its meanings in mixed order (by word), what was put under each word, and the word that is next. */
export type Puzzle = { v: number; ord: number[]; put: (number | null)[]; at: number; /** right and asked, once checked; only words you were taught count */ res?: [number, number] };
export type Sec = 'remember' | 'verse' | 'words' | 'practice' | 'new';
export type Card = ({ k: 'q'; q: Q } | { k: 'start'; ids: string[]; ps: Place[]; on: number[] } | { k: 'verse'; s: number; v: number; last?: 1; /** every main word was taught: the learner reads it alone first */ solo?: 1; open?: 1 } | { k: 'word'; id: string; p: Place; from: New['from'] | 'ph' | 'again' } | { k: 'find'; key: string; s: number; a: number; b: number; qs: Find[]; at: number; ok: number; ear?: Ear; today?: 1; shown?: 1; tap?: [number, number]; end?: 1; pz?: Puzzle } | { k: 'match'; ids: string[]; ps: Place[]; /** order of the meanings */ r: number[]; got: number[]; sel?: ['a' | 'm', number]; bad?: [number, number] } | { /** the last exercise: today's verses only by ear, one after the other */ k: 'ears'; s: number; e: Ear[]; at: number } | { k: 'forms'; two?: 1 } | { k: 'who'; id: string; p: Place; opts: string[]; right: string; chosen?: string; /** only heard, not shown */ ear?: 1 } | { k: 'nv'; nv: NV; opts?: string[]; right?: string; by?: string; heard?: 1; chosen?: string; read?: 1; finds: Find[]; taps: number[] }) & { sec: Sec };
export type Ses = { /** lessons done that day before this one */ n?: number; kind?: Plan['kind']; d: number; mode: string; cards: Card[]; i: number; rev: number; ok: number; miss: string[]; fresh: string[]; /** new verses today: understood, meaning right, all */ nvN?: [number, number, number]; back?: [number, number]; early?: 1 };

/** Minutes a card takes, as an estimate; the number of reviews fills what is left, so every lesson is about as long. */
const MIN = { q: 0.26, word: 0.9, verse: 1.3, nv: 1.6, back: 1.4, who: 0.3, match: 0.6, /** on top of the passage, whose own listening question it replaces */ ears: 0.15 }, LESSON = 8.8;
/** Two lessons a day: one counts as the day, the second is for whoever wants to go on. */
export const DAILY = 2;
export const lessonsToday = (day = dayNum()) => state.lessonDays[day] || 0;
export type Plan = { kind: 'surah' | 'verses'; V: Awaited<ReturnType<typeof nextVerses>>; back: string[]; /** new words */ N: number; nv: number; who: number; /** words to review, those inside the new verses too */ rev: number; min: number };
/** The two kinds of lesson take turns, also over days, so with one lesson a day nothing is left out:
 *  "surah": reviews, the next verses of the surah, new words. "verses": reviews, a studied passage by ear, who is doing it, verses not studied. */
export async function planLesson(day = dayNum()): Promise<Plan> {
  const due = dueList(await itemById(), day).length, met = Object.keys(state.w).filter((x) => !x.startsWith('ph:')).length, ready2 = met > 12, kind = state.turn && ready2 ? 'verses' : 'surah';
  const wait = duePassages(day), pick = async (k: number) => { const out: string[] = []; for (const key of wait) { if (out.length === k) break; if ((await passageFinds(key)).qs.length) out.push(key); } return out; }, n = budget(due, undefined, day), most = Math.ceil(n * 0.6), next = await nextVerses(), done = Object.values(state.lessonDays).reduce((a, x) => a + x, 0), late = wait.length > 6 && Math.floor(done / 2) % 2 === 1; // very many passages waiting: every other surah lesson goes to them
  const back = await pick(kind === 'verses' ? (wait.length > 3 ? 2 : 1) : late || !next ? 3 : 0), V = kind === 'surah' && !(late && back.length) ? next : null;
  // The words of a verse of Al-Fatiha are all taught with it.
  let own = 0; if (V?.s === 1) { const got = new Set<string>(); for (const x of V.vs) await freshIn(x, got); own = got.size; }
  const N = own > 4 ? own : kind === 'verses' ? n - most : ready2 || lessonsToday(day) ? most : n, nv = kind === 'verses' ? Math.min(2, nvCount()) : 0;
  const verbs = kind === 'verses' ? 2 : 0, rest = MIN.match + (Math.min(2, N) - Math.min(5, N)) * MIN.q /* matching takes the place of the first question on each new word; two are picked out by ear */ + back.length * MIN.back + (V?.vs.length || 0) * (MIN.verse + MIN.ears) + N * MIN.word + nv * MIN.nv + verbs * MIN.who;
  // Matching pairs is not a review: while many words wait, it makes the lesson half a minute longer instead of taking reviews away (in the simulation that cost one remembered word in six).
  const rev = Math.min(due, Math.max(5, Math.round((LESSON + (due > 40 ? MIN.match : 0) - rest) / MIN.q)) + nv * 2);
  return { kind, V, back, N, nv, who: verbs, rev, min: Math.max(3, Math.round(rest + Math.max(0, rev - nv * 2) * MIN.q)) };
}
/** A finished lesson: the day counts from the first one on; the other kind is next. */
export function lessonDone(S: Ses, day = dayNum()) { state.lessonDays[day] = lessonsToday(day) + 1; state.turn = S.kind === 'surah' ? 1 : 0; }
/** A passage and the words to look for in it; none when no word of it was taught yet (then it waits, and does not hold up the others). */
async function passageFinds(key: string) {
  const [s, r] = key.split(':'), [a, b] = r.split('-').map(Number), vs = (await surah(+s)).slice(a - 1, b);
  return { s: +s, a, b, vs, qs: await toFind(vs, vs.reduce((n, V) => n + V.t.length, 0) > 5 ? 2 : 1, { known: isMet }) };
}
/** A short verse whose meanings can be put in place: every word has a meaning of its own that fits it. */
const wordMean = (V: Verse, i: number) => (V.w[i][lang() === 'tr' ? 1 : 2] || '').trim();
export async function puzzleOf(vs: Verse[], taught: (id: string) => boolean, share: number): Promise<Puzzle | undefined> {
  const all = await items(), met = (V: Verse, i: number) => V.w[i][0].some((ix) => taught(canonOf(all, all[ix]).id));
  const fit = vs.filter((V) => V.t.length >= 3 && V.t.length <= 7 && V.w.every((w, i) => wordMean(V, i) && !w[5] && !(lang() === 'tr' && w[6])) && new Set(V.t.map((_, i) => wordMean(V, i).toLocaleLowerCase())).size === V.t.length && V.t.filter((_, i) => met(V, i)).length >= V.t.length * share);
  const V = shuffle(fit).sort((a, b) => b.t.filter((_, i) => met(b, i)).length - a.t.filter((_, i) => met(a, i)).length)[0]; if (!V) return; // the verse with the most words you were taught
  let ord = shuffle(V.t.map((_, i) => i)); for (let k = 0; k < 5 && ord.every((x, i) => x === i); k++) ord = shuffle(ord);
  return { v: V.n, ord, put: V.t.map(() => null), at: 0 };
}
/** Right and asked. Words you were taught count; when there are fewer than two, all of them do. */
export async function puzzleCheck(z: Puzzle, V: Verse): Promise<[number, number]> {
  const all = await items(), met = V.t.map((_, i) => i).filter((i) => V.w[i][0].some((ix) => isMet(canonOf(all, all[ix]).id))), ask = met.length > 1 ? met : V.t.map((_, i) => i);
  return [ask.filter((i) => z.put[i] === i).length, ask.length];
}
/** How much of a passage was right, from 0 to 1: the verse heard, and the words found or put in place. */
export const passageScore = (c: Card & { k: 'find' }) => { const ear = c.ear?.chosen != null ? 1 : 0, w = c.pz ? 2 : c.qs.length; return (((c.pz?.res ? (2 * c.pz.res[0]) / c.pz.res[1] : c.ok) + (ear && c.ear!.chosen === c.ear!.right ? 1 : 0)) / Math.max(1, w + ear)); };
/** Match pairs: today's new words and a few that are not waiting for review, so it does not give away an answer. It never counts as remembering. */
async function matchCard(fresh: string[], not: Set<string>, byId: Map<string, Item>, day: number, sec: Sec): Promise<(Card & { k: 'match' }) | null> {
  const xs: Item[] = [], ps: Place[] = [], old = shuffle(Object.keys(state.w).filter((id) => state.w[id].due > day && !not.has(id) && !fresh.includes(id))).sort((a, b) => state.w[a].b - state.w[b].b).slice(0, 30);
  for (const id of [...fresh, ...old]) {
    if (xs.length === 5) break; const x = byId.get(id); if (!x || x.k !== 'l' || x.hm || !mean(x) || xs.some((y) => y.ar === x.ar || (x.root && x.root === y.root) || clash(x, y) || clash(y, x))) continue;
    const p = await plainPlace(x); if (p) { xs.push(x); ps.push(p); }
  }
  if (xs.length < 4) return null;
  let r = shuffle(xs.map((_, i) => i)); while (r.some((v, i) => v === i)) r = shuffle(r); // no pair stands side by side already
  return { k: 'match', ids: xs.map((x) => x.id), ps, r, got: [], sec };
}
/** Never more than two questions of the same look in a row: the third one is asked in another way, the one used least so far. */
export async function mix(cards: Card[], not = new Set<string>()) {
  const L = (c?: Card) => (c?.k === 'q' ? look(c.q) : ''), used = new Map<string, number>(), asMode: Record<string, string> = { read: 'mean', recall: 'recall', reverse: 'reverse', gap: 'gap' };
  const soon = cards.flatMap((c) => (c.k === 'word' && c.from !== 'again' ? [c.id] : []));
  for (let i = 0; i < cards.length; i++) {
    const c = cards[i]; if (c.k !== 'q') continue; if (c.sec === 'remember') setPeers([], soon); else setPeers(soon);
    if (i > 1 && L(cards[i - 1]) === L(c) && L(cards[i - 2]) === L(c)) {
      const was = L(c), q = c.q;
      if (was !== 'phrase') for (const m of (['read', 'recall', 'reverse', ...((state.w[q.id]?.b || 0) >= 1 && !q.first ? ['gap'] : [])] as Mode[]).filter((m) => asMode[m] !== was).sort((a, b) => (used.get(asMode[a]) || 0) - (used.get(asMode[b]) || 0))) {
        const y = await makeQ(q.id, { mode: m, ...(q.first ? { first: true } : {}) }); if (!y || look(y) === was || not.has(`${y.p.s}:${y.p.v}`)) continue;
        c.q = y; break;
      }
      // Phrases and small words can be asked in one way only: a later question of another look takes this place.
      if (L(c) === was) { const j = cards.findIndex((y, k) => k > i && y.k === 'q' && y.sec === c.sec && L(y) !== was && !cards.slice(i, k).some((w) => w.k === 'word' && w.id === y.q.id)); if (j > 0) [cards[i], cards[j]] = [cards[j], cards[i]]; }
    }
    const l = L(cards[i]); used.set(l, (used.get(l) || 0) + 1);
  }
  return cards;
}
async function backCards(keys: string[]): Promise<(Card & { k: 'find' })[]> {
  const back: (Card & { k: 'find' })[] = [];
  for (const key of keys) {
    const { s, a, b, vs, qs } = await passageFinds(key);
    const pz = back.some((c) => c.pz) ? undefined : await puzzleOf(vs, isMet, 0.6); // once in a lesson
    if (qs.length) back.push({ k: 'find', key, s, a, b, qs: pz ? [] : qs, at: 0, ok: 0, ...(pz ? { pz } : {}), ear: await earOf(vs), sec: 'verse' });
  }
  return back;
}
/** New verses in a lesson: 1 at first, 2 from 50 words. They hold words that wait for review, so they take the place of single questions. */
/** The meaning under the word must name the same person as the verb ("they will hear" under تَسْمَعُ "you hear" would confuse). */
const EN_P: Record<string, RegExp> = { '1S': /\b(I|me)\b/, '1P': /\bwe\b/i, '2': /\byou(r)?\b/i, '3MS': /\b(he|it|who|one)\b/i, '3FS': /\b(she|it)\b/i, '3MP': /\b(they|those|who|people)\b/i };
const TR_P: Record<string, RegExp> = { '1S': /[ıiuü]m$/i, '1P': /([ıiuü]z|k)$/i, '2MS': /(s[ıiuü]n|[dt][ıiuü]n|sen|mı|mi)$/i, '2MP': /[ıiuü]z$/i, '3MP': /(l[ae]r|l[ae]r[ıi]?n?)$/i };
export function fitsPerson(g: [string | null, string | null], per: string) {
  if (lang() === 'tr') { const x = (g[1] || '').replace(/\([^)]*\)/g, '').replace(/[^\p{L}\s]/gu, '').trim(); return !!x && (per === '3MS' || per === '3FS' ? !/(s[ıiuü]n|s[ıiuü]n[ıiuü]z|[dt][ıiuü]n[ıiuü]z|l[ae]r|[ıiuü]m|[ıiuü]z)$/i.test(x) : TR_P[per].test(x) && !(per === '1P' && /(s[ıiuü]n|[dt][ıiuü]n)[ıiuü]z$/i.test(x))); }
  const x = g[0] || '', k = per[0] === '2' ? '2' : per; return EN_P[k].test(x) && !Object.entries(EN_P).some(([o, r]) => o !== k && !(k[0] === '3' && o[0] === '3') && r.test(x.split(/\b(?:that|to|from)\b/)[0]) && !EN_P[k].test(x.split(/\b(?:that|to|from)\b/)[0]));
}
/** A word before the verb can turn its time around (أَلَمْ نَجْعَل "did We not make", إِذَا رَأَوْا۟ "when they see"): such places are not asked. */
function tenseFits(y: Place, T: string, x: Item) {
  const k = y.w - (y.a || 0), prev = y.t[k - 1] || '', en = (y.g[k][0] || '').toLowerCase();
  if (T === 'IMPF') return !/(لَمْ|لَمَّا|كَانُوا۟|كُنتُمْ|كَانَ)$/.test(prev) && !/\b(did|was|were|used to)\b/.test(en);
  return !/(إِذَا|إِذَآ|إِن|مَن|مَنْ|لَوْ|كُلَّمَآ?)$/.test(prev) && !(x.c?.en || '').split(', ').some((m) => new RegExp(`\\b(he|she|it|they|we|you|i) ${m}s?\\b`).test(en));
}
/** تَعْلَمُ is both "you know" and "she knows": the two are never offered together in the present. */
const twins = (f: string, y: string) => f.startsWith('IMPF') && ((f.includes('2MS') && y === '3FS') || (f.includes('3FS') && y === '2MS'));
/** "Who is doing it?" After 12 verbs the table of forms is shown once; from then on two short questions a day on verbs you know. */
async function whoCards(day: number, byId: Map<string, Item>): Promise<Card[]> {
  const verbs = Object.keys(state.w).map((id) => byId.get(id)!).filter((x) => x?.pos === 'V' && x.k === 'l'); if (verbs.length < 12) return [];
  // Two steps: first the past only; after six questions the present too.
  const two = !!state.who[3] || (state.who[1] || 0) >= 6;
  const out: Card[] = !state.who[0] ? [{ k: 'forms', sec: 'practice' }] : two && !state.who[3] ? [{ k: 'forms', two: 1, sec: 'practice' }] : [], got = new Set<string>();
  for (const x of shuffle(verbs)) {
    if (out.filter((c) => c.k === 'who').length === 2) break;
    const p = shuffle((await places(x)).filter((y) => { const [T, per, pas] = (y.f || '').split('|'); return (two ? /PERF|IMPF/ : /PERF/).test(T) && tenseFits(y, T, x) && WHO.includes(per) && pas !== '1' && !(T === 'PERF' && per === '3MS') && !got.has(per) && fitsPerson(y.g[y.w - (y.a || 0)], per); }))[0]; if (!p) continue;
    const per = p.f!.split('|')[1]; got.add(per); const heard = listening() && !!p.c && out.some((c) => c.k === 'who'); // the second one by ear only
    out.push({ k: 'who', id: x.id, p, right: per, ...(heard ? { ear: 1 as const } : {}), opts: shuffle([per, ...shuffle(WHO.filter((y) => y !== per && !twins(p.f!, y))).slice(0, 3)]), sec: 'practice' });
  }
  void day; return out;
}
export const nvCount = () => { const c = counts(), n = c.rem + c.learning; return n >= 50 ? 2 : 1; };
/** A new verse you did not understand comes back after 2 days, then after 10 (at most one a day). */
export const missedVerses = (day: number) => Object.entries(state.nv).filter(([, x]) => !(x[4] ?? x[1]) && (x[3] ?? x[0]) + ((x[5] || 0) ? 10 : 2) <= day && (x[5] || 0) < 3).sort((a, b) => (a[1][3] ?? a[1][0]) - (b[1][3] ?? b[1][0])).map(([k]) => k);
async function nvCards(count: number, not: string[], due: Set<string>, day: number): Promise<(Card & { k: 'nv' })[]> {
  const out: (Card & { k: 'nv' })[] = [], old = count > 1 ? missedVerses(day)[0] : undefined;
  const make = async (nv: NV) => { const V = (await surah(nv.s))[nv.v - 1]; return { k: 'nv' as const, nv, finds: await toFind([V], V.t.length > 4 ? 3 : 2, { due, skip: nv.unknown, known: isMet }), taps: [], sec: 'new' as const }; };
  if (old) { const [s, v] = old.split(':').map(Number); out.push(await make({ s, v, unknown: [], back: 1 })); }
  // "Understood" must mean something: a verse in which only one word can be asked is left out when there is another.
  const thin: (Card & { k: 'nv' })[] = [];
  for (const nv of await newVerses(count - out.length + 4, not, due)) { if (out.length === count) break; const c = await make(nv); if (c.finds.length > 1) out.push(c); else thin.push(c); }
  while (out.length < count && thin.length) out.push(thin.shift()!);
  return out;
}
/** The very first card: which words of Al-Fatiha do you know already? They are not taught again, only checked after 5 days. */
async function startCard(): Promise<Card & { k: 'start' }> {
  const out: { id: string; p: Place }[] = [], got = new Set<string>();
  for (const V of await surah(1)) for (const { x, i } of await freshIn(V, got)) if (!x.id.includes('#') && x.n >= 3) out.push({ id: x.id, p: placeOf(1, V, i) });
  return { k: 'start', ids: out.slice(0, 15).map((o) => o.id), ps: out.slice(0, 15).map((o) => o.p), on: [], sec: 'verse' };
}
export async function buildDay(start = true): Promise<Ses> {
  const byId = await itemById(), day = dayNum(); rollDay();
  const first = start && !Object.keys(state.w).length && !Object.keys(state.lv).length;
  const P = await planLesson(day), due = dueList(byId, day), room = P.rev, cards: Card[] = [];
  const V = P.V, nw = P.N ? await newWords(P.N, V?.s || (await nextVerses())?.s || 1, V?.vs || []) : [], soon = nw.map((w) => w.id);
  setPeers([], soon);
  // New verses first: up to 3 waiting words are reviewed inside each, instead of alone.
  const nvs = P.nv ? await nvCards(P.nv, [], new Set(due.slice(0, 90)), day) : [], inVerse = new Set(nvs.flatMap((c) => c.finds.map((f) => f.id)).filter((id): id is string => !!id && due.includes(id)).slice(0, room)), nvAt = new Set(nvs.map((c) => `${c.nv.s}:${c.nv.v}`));
  // A word missed four times or more needs help, not one more test: its card first (with other verses), the question a few cards later.
  const hard: { at: number; c: Card }[] = [];
  for (const id of due.filter((x) => !inVerse.has(x)).slice(0, room - inVerse.size)) {
    let q = await makeQ(id); for (let k = 1; q && k < 5 && nvAt.has(`${q.p.s}:${q.p.v}`); k++) q = await makeQ(id, { salt: k }); // not the verse that is tested as new later
    const m = state.w[id]; if (q && m.x && m.m >= 4 && hard.length < 1) { const ps = await places(byId.get(id)!); cards.push({ k: 'word', id, p: ps.find((y) => y.s !== q!.p.s || y.v !== q!.p.v) || q.p, from: 'again', sec: 'remember' }); hard.push({ at: cards.length + 4, c: { k: 'q', q, sec: 'remember' } }); continue; }
    if (q) cards.push({ k: 'q', q, sec: 'remember' });
  }
  hard.forEach((x) => cards.splice(Math.min(x.at, cards.length), 0, x.c));
  // Studied verses come back between the reviews, so the first part is not one long row of single words.
  const back = await backCards(P.back), rev = cards.length;
  back.forEach((c, i) => cards.splice(rev < 6 ? cards.length : Math.round((rev * (i + 1)) / (back.length + 1)) + i, 0, { ...c, sec: 'remember' }));
  setPeers(soon);
  // Small steps: a verse, then its own new words, then one question on them. A verse whose words were all taught is read alone first.
  const all = await items(), now = new Set<string>(), checked: string[] = [], card = (w: New, sec: Sec): Card => ({ k: 'word', id: w.id, p: w.p, from: w.from, sec });
  for (const [i, x] of (V?.vs || []).entries()) {
    const mine = nw.filter((w) => w.from === 'surah' && w.p.s === V!.s && w.p.v === x.n), main = x.w.flatMap((w) => w[0]).map((ix) => canonOf(all, all[ix])).filter((y) => y.k === 'l' && !given.has(y.id));
    cards.push({ k: 'verse', s: V!.s, v: x.n, sec: 'verse', ...(main.length && main.every((y) => isMet(y.id) || now.has(y.id)) ? { solo: 1 as const } : {}), ...(i === V!.vs.length - 1 ? { last: 1 as const } : {}) });
    mine.forEach((w) => { cards.push(card(w, 'verse')); now.add(w.id); });
    if (mine.length > 1) {
      setPeers([...now].filter((id) => nw.some((w) => w.id === id))); const q = await makeQ(mine[0].id, checked.length ? { mode: 'reverse', first: true } : { mode: 'read', place: mine[0].p, first: true });
      // Only words taught so far are choices, even if that leaves three.
      if (q?.mode === 'read' && Object.keys(state.w).length < 8) { const ok = new Set([...now, ...Object.keys(state.w)].map((id) => byId.get(id)).filter((y) => !!y).map((y) => mean(y!))), few = q.opts.filter((o) => o === q.right || ok.has(o)); if (few.length >= 3) q.opts = few; } if (q) { cards.push({ k: 'q', q, sec: 'verse' }); checked.push(mine[0].id); } }
  }
  setPeers(nw.map((w) => w.id));
  nw.filter((w) => !now.has(w.id)).forEach((w) => cards.push(card(w, 'words')));
  const asked = new Set([...cards.flatMap((c) => (c.k === 'q' ? [c.q.id] : [])), ...nvs.flatMap((c) => c.finds.flatMap((f) => (f.id ? [f.id] : [])))]), pairs = await matchCard(nw.map((w) => w.id), asked, byId, day, nw.length ? 'practice' : 'remember');
  if (pairs) { if (nw.length) cards.push(pairs); else cards.unshift(pairs); }
  cards.push(...(await practice(nw.map((w) => w.id), new Map(nw.map((w) => [w.id, w.p])), nw.length ? [...(pairs?.ids || []), ...checked] : [])));
  if (P.who) cards.push(...(await whoCards(day, byId)));
  if (V) {
    const taught = (id: string) => isMet(id) || nw.some((w) => w.id === id), a = V.vs[0].n, z = V.vs[V.vs.length - 1].n, pz = await puzzleOf(V.vs, taught, 0);
    cards.push({ k: 'find', key: passKey(V.s, a, z), s: V.s, a, b: z, qs: pz ? [] : await toFind(V.vs, 2, { known: taught }), at: 0, ok: 0, ...(pz ? { pz } : {}), today: 1, shown: 1, sec: 'practice' });
    // The goal of the lesson, last: the same verses once more, only by ear.
    const e: Ear[] = []; let ord = shuffle(V.vs); while (ord.length > 1 && ord.every((x, i) => x === V.vs[i])) ord = shuffle(ord); // never in the order just studied
    if (listening()) for (const x of ord) { const y = await earToday(V.s, V.vs, x); if (y) e.push(y); }
    if (e.length) cards.push({ k: 'ears', s: V.s, e, at: 0, sec: 'practice' });
    // "In a verse you have not studied" is not said where it is nearly one of today's verses (37:182 is 1:2 with "and").
    for (const c of cards) if (c.k === 'q' && !V.vs.some((x) => x.n === (c as Card & { k: 'q' }).q.p.v && V.s === (c as Card & { k: 'q' }).q.p.s)) { const T = new Set(c.q.p.t.map(plainAr)); if (V.vs.some((x) => { const m = new Set(x.t.map(plainAr)); return [...T].filter((w) => m.has(w)).length / T.size >= 0.7; })) c.q.near = 1; }
  }
  cards.push(...nvs); await mix(cards, nvAt); if (first) cards.unshift(await startCard());
  return { d: day, n: lessonsToday(day), kind: P.kind, mode: 'day', cards, i: 0, rev: 0, ok: 0, miss: [], fresh: [] };
}
/** Words just taught: matched with their meanings already, or asked once each; then two are picked out by ear; then (after all the others) each is asked again. */
export async function practice(ids: string[], at: Map<string, Place>, matched: string[] = []): Promise<Card[]> {
  const out: Card[] = [];
  for (const id of shuffle(ids.filter((x) => !matched.includes(x)))) { const q = await makeQ(id, { mode: 'read', place: at.get(id), first: true }); if (q) out.push({ k: 'q', q, sec: 'practice' }); }
  let heard = 0; const last = shuffle(ids);
  if (matched.length) for (const id of [...last].reverse()) { if (heard === (out.length + last.length < 14 && last.length >= 5 ? 2 : 1)) break; const q = await makeQ(id, { mode: 'listen', first: true }); if (q?.mode === 'listen') { out.push({ k: 'q', q, sec: 'practice' }); heard++; } }
  // "Which word do you hear?" asks the meaning too: that word is not asked once more right after it.
  const did = new Set(out.flatMap((c) => (c.k === 'q' && c.q.mode === 'listen' ? [c.q.id] : [])));
  for (const id of last.filter((x) => !did.has(x))) { const q = await makeQ(id, { mode: 'ear', first: true, salt: 1 }); if (q) out.push({ k: 'q', q, sec: 'practice' }); }
  return out;
}
export async function buildExtra(mode: string): Promise<Ses> {
  const byId = await itemById();
  const day = dayNum(), cards: Card[] = []; let early: 1 | undefined;
  if (mode === 'review') {
    let ids = dueList(byId, day).slice(0, 20);
    if (!ids.length) { early = 1; ids = Object.entries(state.w).filter(([id]) => byId.has(id)).sort((a, b) => a[1].b - b[1].b || a[1].l - b[1].l).slice(0, 15).map(([id]) => id); }
    for (const id of shuffle(ids)) { const q = await makeQ(id, { salt: early ? 2 : 0 }); if (q) cards.push({ k: 'q', q, sec: 'remember' }); }
  } else if (mode === 'ear') {
    early = 1; setQuiet(false);
    for (const id of shuffle(Object.keys(state.w).filter((x) => x.startsWith('l:')))) { if (cards.length >= 12) break; const m = cards.length % 3 === 2 ? 'listen' : 'ear', q = await makeQ(id, { mode: m, salt: Math.floor(Math.random() * 5) }); if (q?.mode === m) cards.push({ k: 'q', q, sec: 'remember' }); }
  } else if (mode === 'verses') cards.push(...(await nvCards(4, [], new Set(dueList(byId, day)), day)));
  else if (mode === 'phrases') {
    for (const id of dueList(byId, day).filter((x) => x.startsWith('ph:')).slice(0, 12)) { const q = await makeQ(id); if (q) cards.push({ k: 'q', q, sec: 'remember' }); }
    const fresh = (await phrases()).filter((x) => x.nat && !state.w[x.id]).slice(0, 3);
    for (const x of fresh) cards.push({ k: 'word', id: x.id, p: (await places(byId.get(x.id)!))[0], from: 'ph', sec: 'words' });
    for (const x of shuffle(fresh)) { const q = await makeQ(x.id, { mode: 'read', first: true }); if (q) cards.push({ k: 'q', q, sec: 'practice' }); }
  }
  if (mode === 'review') await mix(cards);
  return { d: day, mode, cards, i: 0, rev: 0, ok: 0, miss: [], fresh: [], ...(early ? { early } : {}) };
}

/** "I know this already" on a new-word card: its practice goes, and the next useful word takes its place. */
export async function replaceWord(S: Ses, id: string) {
  const at = S.i, left = S.cards.flatMap((c) => (c.k === 'word' ? [c.id] : [])); S.cards = S.cards.filter((c, i) => i < at || !((c.k === 'word' && c.id === id) || (c.k === 'q' && c.q.first && c.q.id === id)));
  if (S.cards[at]?.sec === 'verse') return; // a word of a verse: the verse goes on, no other word takes its place
  const s = S.cards.find((c) => c.k === 'verse') as (Card & { k: 'verse' }) | undefined, w = (await newWords(1, s?.s || 1, [], left))[0]; if (!w) return;
  let e = at; while (S.cards[e]?.k === 'word') e++; S.cards.splice(e, 0, { k: 'word', id: w.id, p: w.p, from: w.from, sec: 'words' });
  let z = -1; S.cards.forEach((c, i) => { if (i > at && c.k === 'q' && c.sec === 'practice') z = i; }); if (z < 0) z = e; S.cards.splice(z + 1, 0, ...(await practice([w.id], new Map([[w.id, w.p]]))));
}
/** A missed word is asked again after a few other cards (at most twice), never at once: then only the last screen would be remembered. Returns false when it is not asked again today. */
export function askAgain(S: Ses, c: Card & { k: 'q' }, byId: Map<string, Item>): boolean {
  const q = c.q; if (S.cards.filter((x) => x.k === 'q' && x.q.id === q.id && x.q.again).length >= 2) return false;
  const last = S.cards.findIndex((c, i) => i > S.i && c.k === 'ears'), at = Math.min(last < 0 ? S.cards.length : last, S.i + 5), K = (k: number) => { const y = S.cards[k]; return y?.k === 'q' ? look(y.q) : ''; }, row = (l: string) => (K(at - 1) === l && K(at - 2) === l) || (K(at - 1) === l && K(at) === l) || (K(at) === l && K(at + 1) === l);
  const one = byId.get(q.id)!.hm || /^(p|pr):/.test(q.id), mode: Mode = q.mode === 'reverse' || q.mode === 'gap' ? q.mode : one || (row('mean') && !row('recall')) || (at - S.i < 3 && q.mode !== 'recall') ? 'recall' : 'read';
  S.cards.splice(at, 0, { k: 'q', sec: c.sec, q: { ...q, mode, hear: undefined, os: q.mode === 'listen' ? undefined : q.os, opts: shuffle(q.opts), again: 1, chosen: undefined, ready: undefined, ...(q.first ? { first: 1 as const } : {}) } });
  return true;
}
