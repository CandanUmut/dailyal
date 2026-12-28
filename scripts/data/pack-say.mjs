// Packs Açık Kuran's pronunciation of every word (Turkish and English spelling) into data/acikkuran/say.json:
// { "1:1": [["bismi", "bis'mi"], …] }. Copied as given, nothing is reworded. Licence: CC BY-NC-SA 4.0, source acikkuran.com.
// Input: the word files of https://github.com/hamzasahin/quran-reflections (Açık Kuran's data, one file for each surah).
//   node scripts/data/pack-say.mjs /path/to/quran-reflections
import { readFileSync, writeFileSync } from 'node:fs';
const P = `${process.argv[2]}/packages/quran-data/data/verseparts`, D = 'data/acikkuran', words = JSON.parse(readFileSync(`${D}/words.json`, 'utf8'));
const out = {}, bad = []; let n = 0;
for (let s = 1; s <= 114; s++) for (const w of JSON.parse(readFileSync(`${P}/surah_${s}.json`, 'utf8'))) {
  const key = `${s}:${w.verse_number}`, k = `${key}:${w.sort_number}`, p = [w.transcription_tr?.trim(), w.transcription_en?.trim()];
  if (words[k]?.ar !== w.arabic || !p[0] || !p[1] || p.some((x) => /[|<>]/.test(x))) { bad.push(k); continue; } // the pronunciation must belong to exactly this word
  (out[key] ||= [])[w.sort_number - 1] = p; n++;
}
if (bad.length || n !== Object.keys(words).length) { console.error('not packed: words that do not match', bad.slice(0, 20), n); process.exit(1); }
writeFileSync(`${D}/say.json`, JSON.stringify(out));
console.log(`pronunciation: ${n} words in ${Object.keys(out).length} verses`);
