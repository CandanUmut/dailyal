// The natural meaning of a repeated phrase ("O you who have believed"), taken word for word from a named translation: data/review/phrases.txt,
// chosen by hand from the runs of words that the verses with the phrase share. Nothing is written by us; a wording that is not there stops the build.
import { readFileSync } from 'node:fs';
const toks = (s) => (s || '').replace(/[[\](){}"“”«»*]/g, ' ').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
const key = (w) => w.toLocaleLowerCase('tr-TR').replace(/i̇/g, 'i').replace(/ı/g, 'i').replace(/[^\p{L}'’-]/gu, '');
const flat = (s) => ' ' + toks(typeof s === 'string' ? s : '').map(key).filter(Boolean).join(' ') + ' ';
export function readPhrases(file = 'data/review/phrases.txt') {
  const out = new Map(); for (const l of readFileSync(file, 'utf8').split('\n')) { const m = /^(\d+) ; (.+) ; (.+)$/.exec(l); if (m) out.set(+m[1], { en: m[2], tr: m[3] }); } return out;
}
/** In how many of the verses the wording stands, in the translation that has it most. */
export const standsIn = (text, keys, translations) => { const q = flat(text); return Math.max(...translations.map((T) => keys.filter((k) => flat(T[k]).includes(q)).length)); };
export const enough = (n, all) => n >= 3 || n >= all / 4;
