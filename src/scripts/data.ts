// Loads the generated data files (public/data/, built by scripts/data/build-data.mjs). Cached per page.
import { given } from './store';
import { base } from './util';

export type Item = { id: string; k: 'l' | 'p' | 'pr' | 'ph'; len?: number; n: number; r: number; ar: string; root?: string | null; pos: string; person?: string; gl?: { tr: string | null; en: string | null; pure: boolean }; senses?: { tr: [string, number][]; en: [string, number][] }; ex: string[]; /** pronunciation of the dictionary form, where the Quran has exactly this form: [English, Turkish spelling] */ say?: [string, string]; c?: { en: string; tr: string; /** the English form found in the source, for comparing */ m?: string }; al?: number; hm?: 1; /** a phrase with a natural meaning from a named translation */ nat?: 1; /** set when the form shown is not "he did" */ fl?: string };
export type Surah = { n: number; ar: string; tname: string; en: string; tr: string; trMean: string | null; enMean: string | null; ayas: number; type: string; order: number; rukus: number; start: number };
/** A word in a verse: [item indexes, Turkish meaning here, English meaning here, root, grammar: 'ASPECT|PERSON|PASSIVE' for verbs, else the part of speech] */
/** [5], when present: a review flag on the Turkish meaning of this place (shifted | voice | person | wrong). */
/** The last one: the Turkish meaning holds a "not" that is not in this word (1: it belongs to a word just before, لَا يُحِبُّ "sevmez"; 2: from elsewhere in the sentence). */
export type Word = [number[], string | null, string | null, string | null, string, string?, (1 | 2)?];
/** b/bt: the verse opens the surah with the Basmala, bt is Tanzil's text of it (it differs in 95 and 97). */
export type Verse = { n: number; b: 0 | 1; bt?: string; t: string[]; /** pronunciation of the words (Açık Kuran), joined with |: [English spelling, Turkish spelling] */ p?: [string, string]; w: Word[]; tr: string | null; en: string | null; t15?: string | null; t27?: string | null; e113?: string | null; ruku: 0 | 1 };
/** tw: Turkish words derived from this root, as listed by Açık Kuran ('Türkçe'ye girmiş türevler'). */
export type Root = { ar: string; n: number; items: number[]; akCount?: number; mean?: 1; tw?: string };

/** A place to teach or ask a word: verse words t (from word a on, if the verse is long), meanings under them g [en, tr], translations when the whole verse is shown
 *  (en Sahih, r Abdel Haleem, tr Diyanet), c: [start, end] of the word in ms for the four reciters, and f: tense and person of a verb ('IMPF|3MP|0'). */
export type Place = { s: number; v: number; w: number; n: number; a?: number; t: string[]; /** pronunciation of the words in t, as in Verse */ p?: [string, string]; g: [string | null, string | null][]; en?: string | null; tr?: string | null; r?: string | null; c?: number[]; f?: string; /** the source's Turkish meaning here is not the meaning of this word */ x?: 1 };

const cache: Record<string, Promise<unknown>> = {};
const load = <T>(f: string): Promise<T> => (cache[f] ||= fetch(base() + 'data/' + f).then((r) => { if (!r.ok) throw new Error(f + ' ' + r.status); return r.json(); }).catch((e) => { delete cache[f]; throw e; /* tried again next time */ })) as Promise<T>;
export const items = () => load<Item[]>('items.json').then((all) => { if (given.size < 2) for (const x of all) if (x.pos === 'PN') given.add(x.id); return all; });
const tidy = (g: string) => g.replace(/[()[\]]/g, '');
/** Phrases: the most repeated runs of words (built from Tanzil), shaped like items so the review deck can use them. */
export const phrases = () => load<{ id: string; ar: string; n: number; len: number; at: string[]; gl: { tr: string; en: string } | null; c?: { en: string; tr: string } }[]>('phrases.json').then((ps) => ps.map((p, i) => ({ id: p.id, k: 'ph' as const, n: p.n, r: i + 1, ar: p.ar, pos: 'PH', len: p.len, gl: p.gl ? { ...p.gl, pure: false } : undefined, nat: p.c ? (1 as const) : undefined, c: p.c || (p.gl ? { en: tidy(p.gl.en), tr: tidy(p.gl.tr) } : undefined), ex: p.at })));
export const places = async (it: Item): Promise<Place[]> => (it.k === 'ph' ? phrasePlaces(it) : (await load<Record<string, Place[]>>(`x/${Math.floor((it.r - 1) / 25)}.json`))[it.r - 1] || []);
export const times = (rec: string, s: number) => load<number[][]>(`t/${rec}/${s}.json`);
async function phrasePlaces(it: Item): Promise<Place[]> {
  const out: Place[] = [];
  for (const ref of it.ex) { const [s, v, w] = ref.split(':').map(Number), V = (await surah(s))[v - 1], n = V.t.length, a = n > 18 ? Math.max(0, Math.min(w - 4, n - 14)) : 0, z = n > 18 ? Math.min(n, a + 14) : n; out.push({ s, v, w: w - 1, n, ...(z - a < n ? { a } : {}), t: V.t.slice(a, z), ...(V.p ? { p: V.p.map((y) => y.split('|').slice(a, z).join('|')) as [string, string] } : {}), g: V.w.slice(a, z).map((x) => [x[2], x[1]]), ...(z - a === n ? { en: V.en, tr: V.tr, r: V.e113 } : {}) }); }
  return out;
}
/** A verse of the surah you are studying, as a place. */
export const placeOf = (s: number, V: Verse, w: number): Place => ({ s, v: V.n, w, n: V.t.length, t: V.t, p: V.p, g: under(V), en: V.en, tr: V.tr, r: V.e113 });
export const surahs = () => load<Surah[]>('surahs.json');
/** Meanings under the words of a verse; a doubtful Turkish one gets a mark (explained by flagNote). */
export const under = (V: Verse) => V.w.map((w) => [w[2], w[1] ? w[1] + (w[5] ? ' ⁎' : '') : w[1]] as [string | null, string | null]);
/** Twelve real forms of one verb: 'PERF|3MS' → [word, surah, verse]. */
export const verbTable = () => load<{ id: string; f: Record<string, [string, number, number, number]> }>('forms.json');
export const tlen = () => load<[number, number][]>('tlen.json');
export const vreq = () => load<number[][][]>('vreq.json');
export const surah = (n: number) => load<Verse[]>(`s/${n}.json`);
export const roots = () => load<Record<string, Root>>('roots.json');
export const rootMeans = () => load<Record<string, { tr: string | null; en: string | null }>>('rootmeans.json');
export const translationsEn = (id: number) => (id === 32 ? null : load<Record<string, string>>(`en-${id}.json`));

let byId: Map<string, Item> | null = null;
export async function itemById() { if (!byId) byId = new Map([...(await items()), ...(await phrases())].map((x) => [x.id, x])); return byId; }
/** One word can be listed under two grammar roles; progress is kept on the more frequent one. */
export const canonOf = (all: Item[], x: Item) => (x.al != null ? all[x.al] : x);

/** Global verse index (0-based) from surah and verse, using Tanzil's surah start offsets. */
export async function vIndex(s: number, v: number) { return (await surahs())[s - 1].start + v - 1; }
export async function vKey(i: number) { const ss = await surahs(); let s = ss.length - 1; while (ss[s].start > i) s--; return { s: s + 1, v: i - ss[s].start + 1 }; }

/** Translators, all via Açık Kuran. Diyanet sometimes gives one text for several verses, marked like "(2-4)". */
export const TRANSLATORS: Record<string, { name: string; lang: 'tr' | 'en'; field: 'tr' | 'en' | 't15' | 't27' | 'e113' }> = {
  '11': { name: 'Diyanet İşleri', lang: 'tr', field: 'tr' }, '15': { name: 'Elmalılı Hamdi Yazır (sadeleştirilmiş)', lang: 'tr', field: 't15' }, '27': { name: 'Süleyman Ateş', lang: 'tr', field: 't27' },
  '32': { name: 'Sahih International', lang: 'en', field: 'en' }, '113': { name: 'M. A. S. Abdel Haleem', lang: 'en', field: 'e113' },
};
export const isRange = (s: string | null | undefined) => !!s && /^\(\d+\s*-\s*\d+\)/.test(s.trim());
