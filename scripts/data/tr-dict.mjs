// Turkish dictionary forms chosen by hand (data/review/tr-dict.txt), each checked against the sources: the same word, with any ending,
// must stand in the word-by-word meanings of that dictionary form, or in a Turkish translation of a quarter of its verses.
import { readFileSync, existsSync } from 'node:fs';
const low = (s) => (s || '').toLocaleLowerCase('tr-TR').replace(/['’`]/g, '').replace(/â/g, 'a').replace(/î/g, 'i').replace(/û/g, 'u');
const soft = { p: '[pb]', b: '[pb]', ç: '[çc]', c: '[çc]', t: '[td]', d: '[td]', k: '[kğg]', ğ: '[kğg]' };
/** The beginning of the word without its own ending: kavuşma → kavuş, cimrilik → cimri, boğazlamak → boğazla. */
const stem = (w) => { const x = w.replace(/m[ae]k$/, '').replace(/(l[ae]r[ıi]?|l[ıiuü]k|m[ae]|[ae]n|sı|si)$/, (m) => (w.length - m.length >= 3 ? '' : m)); return x.length > 5 ? x.slice(0, 5) : x; };
/** izin → izni, ömür → ömrü: the last vowel can fall out. */
const drop = (w) => (w.length <= 5 ? w.replace(/^(.+)[ıiuü]([^aeıioöuü])$/, '$1$2') : w);
const re = (w) => { const s = stem(w); return new RegExp(`(^|[^\\p{L}])(${s.slice(0, -1)}${soft[s.slice(-1)] || s.slice(-1)}|${drop(s)})`, 'u'); };
export function readTrDict(file = 'data/review/tr-dict.txt') {
  const out = new Map(); if (!existsSync(file)) return out;
  for (const l of readFileSync(file, 'utf8').split('\n')) { if (!l.trim() || /^# |^#$/.test(l)) continue; const [id, f] = l.split(' ; '); if (out.has('l:' + id)) throw new Error('tr-dict: twice ' + id); out.set('l:' + id, f.trim().split(', ')); }
  return out;
}
/** glosses: Turkish word meanings of the form; verses: per verse, the Turkish translations joined. Returns the forms not found. */
export function checkTr(formsOf, glosses, verses) {
  const G = glosses.map(low), V = verses.map(low), bad = [], from = [];
  for (const f of formsOf) {
    const ws = low(f).split(' ').filter((w) => !/^(etmek|vermek|olmak|daha|çok|yer|yeri|kadınlar|iki)$/.test(w)), every = (t) => ws.every((w) => re(w).test(t));
    if (G.some(every)) from.push('gloss'); else if (V.filter(every).length >= Math.max(1, V.length / 4)) from.push('translation'); else bad.push(f);
  }
  return { bad, from };
}
