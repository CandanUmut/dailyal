// Packs word timings (cpfair/quran-align, CC BY 4.0, © 2016 Collin Fair) into data/timings/<reciter>.json.
// Input: the project's original JSON files (one per reciter), unchanged. Output: { "s:v": [start0, end0, start1, end1, …] } in ms,
// one pair per Tanzil word; 0,0 where the aligner has no time. Words it could not separate share one pair.
// Usage: node scripts/data/pack-timings.mjs <folder with the original files>
import { readFileSync, writeFileSync } from 'node:fs';
// timing file → reciter folder on everyayah.com used by the app (same recording, other bit rate; lengths checked on 15 verses each)
const FILES = { Alafasy_128kbps: 'Alafasy_128kbps', Husary_64kbps: 'Husary_128kbps', Minshawy_Murattal_128kbps: 'Minshawy_Murattal_128kbps', Abdul_Basit_Murattal_64kbps: 'Abdul_Basit_Murattal_192kbps' };
for (const [src, out] of Object.entries(FILES)) {
  const o = {};
  for (const x of JSON.parse(readFileSync(`${process.argv[2]}/${src}.json`, 'utf8'))) {
    const n = Math.max(0, ...x.segments.map((g) => g[1])), a = new Array(n * 2).fill(0);
    for (const [i, j, s, e] of x.segments) for (let k = i; k < j; k++) { a[k * 2] = s; a[k * 2 + 1] = e; }
    o[`${x.surah}:${x.ayah}`] = a;
  }
  writeFileSync(`data/timings/${out}.json`, JSON.stringify(o).replace(/\],/g, '],\n'));
}
