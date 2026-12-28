// How much of the Quran your words cover. Counted on whole words: a word counts only when every part of it is remembered.
import { state, isKnown, isMet, given } from './store';
import { items, vreq, surahs, surah, canonOf } from './data';

const idx = async (f: (id: string) => boolean) => { const all = await items(), k = new Uint8Array(all.length); all.forEach((x, i) => { if (f(canonOf(all, x).id)) k[i] = 1; }); return k; };
export const knownIdx = () => idx(isKnown);
export const metIdx = () => idx(isMet);
export const wordKnown = (w: number[], k: Uint8Array) => w.length > 0 && w.every((i) => k[i] === 1);
/** Nouns, verbs and adjectives: the words that carry the meaning. Names (Allah, Musa …) are left out: nobody learned them here. */
export async function mainIdx() { const all = await items(), k = new Uint8Array(all.length); all.forEach((x, i) => { if (x.k === 'l' && !x.id.includes('#') && !given.has(canonOf(all, x).id)) k[i] = 1; }); return k; }
export async function overview() {
  const [vr, ss, k, main] = await Promise.all([vreq(), surahs(), knownIdx(), mainIdx()]);
  let words = 0, kw = 0, mw = 0, mk = 0, clear = 0;
  const per: number[] = [];
  for (const S of ss) { let m = 0, mm = 0; for (let i = S.start; i < S.start + S.ayas; i++) { let n = 0, g = 0; for (const w of vr[i]) { if (!w.length) continue; n++; const all = wordKnown(w, k), l = w.find((x) => main[x]); if (all) g++; if (l != null) { m++; if (k[l]) mm++; } } words += n; kw += g; if (n && g / n >= 0.9) clear++; } per.push(m ? mm / m : 0); mw += m; mk += mm; }
  return { all: kw / words, main: mk / mw, clear, verses: vr.length, per };
}
/** Al-Fatiha, said in every prayer: how many of its different words were taught (names and small joined parts left out). */
export async function fatiha() { const all = await items(), ids = new Set<string>(); for (const V of await surah(1)) for (const w of V.w) for (const ix of w[0]) { const x = canonOf(all, all[ix]); if (x.k === 'l' && x.c && !given.has(x.id)) ids.add(x.id); } return { all: ids.size, met: [...ids].filter(isMet).length }; }
export const studied = (s: number, ayas: number) => { let n = 0; for (let v = 1; v <= ayas; v++) if (state.lv[`${s}:${v}`]) n++; return n; };
