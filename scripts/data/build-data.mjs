// Builds the app's data files in public/data/ from the sources in data/sources/ (all used unchanged):
//  - Tanzil Quran text (CC BY 3.0) and metadata
//  - Quranic Arabic Corpus morphology v0.4 (GNU GPL)
//  - Word timings of four recitations (cpfair/quran-align, CC BY 4.0), read from data/timings/
//  - Açık Kuran word-by-word meanings, roots and translations (CC BY-NC-SA 4.0), read from data/acikkuran/ (see pack-acikkuran.mjs)
// Prints an alignment report and fails if the Tanzil text and the corpus do not line up word for word.
import { readFileSync, writeFileSync, mkdirSync, existsSync, rmSync } from 'node:fs';
import { readTrDict, checkTr } from './tr-dict.mjs';
import { readCorpus, PREFIX_FORM, PRONOUN_FORM } from './morph.mjs';
import { readChoices, coreMeaning, clean } from './core.mjs';
import { PART_MEANING } from './parts.mjs';
import { readPhrases, standsIn, enough } from './phrase-tr.mjs';
import { agreesTr } from '../../src/scripts/agree.mjs';

const SRC = 'data/sources', AK = 'data/acikkuran', OUT = 'public/data';
const BASMALA_WORDS = 4;
const JOINED = [['بَعْدَ', 'مَا'], ['إِلْ', 'يَاسِينَ']];

// ---------- Tanzil ----------
const text = new Map();
for (const line of readFileSync(`${SRC}/tanzil-quran-uthmani.txt`, 'utf8').split('\n')) {
  if (!line || line.startsWith('#')) continue;
  const [s, v, t] = line.split('|'); text.set(`${s}:${v}`, t);
}
const meta = readFileSync(`${SRC}/tanzil-quran-data.js`, 'utf8');
const suraRows = [...meta.slice(meta.indexOf('QuranData.Sura'), meta.indexOf('];', meta.indexOf('QuranData.Sura'))).matchAll(/\[(\d+), (\d+), (\d+), (\d+), '([^']+)', "([^"]+)", '([^']+)', '(\w+)'\]/g)]
  .map((m) => ({ start: +m[1], ayas: +m[2], order: +m[3], rukus: +m[4], ar: m[5], tname: m[6], en: m[7], type: m[8] }));
if (suraRows.length !== 114) throw new Error('Tanzil metadata: expected 114 surahs, got ' + suraRows.length);
const rukuStarts = [...meta.slice(meta.indexOf('QuranData.Ruku'), meta.indexOf('];', meta.indexOf('QuranData.Ruku'))).matchAll(/\[(\d+), (\d+)\]/g)].map((m) => `${m[1]}:${m[2]}`);

// ---------- Corpus ----------
const { words, lemmaForm, lemmaRoot, lemmaPos } = readCorpus(`${SRC}/quranic-corpus-morphology-0.4.txt`);
const tags = JSON.parse(readFileSync(`${SRC}/qac-tagset.json`, 'utf8')).tags;

// ---------- Açık Kuran (optional while downloading) ----------
const akWords = existsSync(`${AK}/words.json`) ? JSON.parse(readFileSync(`${AK}/words.json`, 'utf8')) : {};
// Pronunciation of every word, as given by Açık Kuran: [Turkish spelling, English spelling].
const akSay = existsSync(`${AK}/say.json`) ? JSON.parse(readFileSync(`${AK}/say.json`, 'utf8')) : {};
const sayOf = (key, a = 0, z = 1e9) => { const p = akSay[key]?.slice(a, z); return p?.length ? { p: [p.map((x) => x[1]).join('|'), p.map((x) => x[0]).join('|')] } : {}; };
const akRoots = existsSync(`${AK}/roots.json`) ? JSON.parse(readFileSync(`${AK}/roots.json`, 'utf8')) : {};
const akTr = (a) => (existsSync(`${AK}/translation-${a}.json`) ? JSON.parse(readFileSync(`${AK}/translation-${a}.json`, 'utf8')) : {});
const trTR = akTr(11), trEN = akTr(32), trElm = akTr(15), trAtes = akTr(27), trHaleem = akTr(113);
const akSurahs = existsSync(`${AK}/surahs.json`) ? JSON.parse(readFileSync(`${AK}/surahs.json`, 'utf8')) : [];

// ---------- Verses and alignment ----------
const verses = []; // global order
const problems = [];
for (let s = 1; s <= 114; s++) for (let v = 1; v <= suraRows[s - 1].ayas; v++) {
  const key = `${s}:${v}`, t = text.get(key).split(' ');
  const corpusWords = []; for (let w = 1; words.has(`${key}:${w}`); w++) corpusWords.push(words.get(`${key}:${w}`));
  let basmala = null, tw = t;
  if (v === 1 && s !== 1 && s !== 9 && t.length === corpusWords.length + BASMALA_WORDS) { basmala = t.slice(0, BASMALA_WORDS).join(' '); tw = t.slice(BASMALA_WORDS); }
  // The corpus counts بَعْدَ مَا (2:181, 8:6, 13:37) and إِلْ يَاسِينَ (37:130) as one word; Tanzil writes two.
  // Join the two tokens for display (the text itself is unchanged, the space is kept).
  if (tw.length === corpusWords.length + 1) for (const [a, b] of JOINED) { const i = tw.findIndex((x, k) => x === a && tw[k + 1] === b); if (i >= 0) { tw = [...tw.slice(0, i), a + ' ' + b, ...tw.slice(i + 2)]; break; } }
  if (tw.length !== corpusWords.length) problems.push(`${key}: Tanzil ${tw.length} words, corpus ${corpusWords.length}`);
  verses.push({ s, v, key, t: tw, basmala, cw: corpusWords });
}
const verseMap = new Map(verses.map((V) => [V.key, V]));
// Açık Kuran must have the same number of words as the corpus in every verse it covers.
const akCount = new Map(); for (const k of Object.keys(akWords)) { const vk = k.slice(0, k.lastIndexOf(':')); akCount.set(vk, (akCount.get(vk) || 0) + 1); }
for (const [vk, n] of akCount) if (n !== verseMap.get(vk).cw.length) problems.push(`${vk}: Açık Kuran ${n} words, corpus ${verseMap.get(vk).cw.length}`);
console.log(`verses ${verses.length}; alignment problems ${problems.length}`); if (problems.length) { console.log(problems.slice(0, 20).join('\n')); }

// ---------- Items (what a learner must know), ranked by frequency ----------
const count = new Map(), occ = new Map();
for (const V of verses) for (const W of V.cw) for (const i of W.items) { count.set(i, (count.get(i) || 0) + 1); (occ.get(i) || occ.set(i, []).get(i)).push(W); }
const ranked = [...count.keys()].sort((a, b) => count.get(b) - count.get(a) || (a < b ? -1 : 1));
const idx = new Map(ranked.map((id, i) => [id, i]));

// Reviewed flags (data/review/tr-flags.json): places where Açık Kuran's Turkish does not fit the word (shifted, voice, person, wrong).
const trFlags = existsSync('data/review/tr-flags.json') ? JSON.parse(readFileSync('data/review/tr-flags.json', 'utf8')).flags : {};
// Misspelt in the source: shown as they are where you read the surah, but such a place is not chosen as an example.
const QUOTED = new Set(['2:116', '3:181', '5:17', '5:64', '5:72', '5:73', '9:30', '10:68', '19:88', '21:26', '37:152', '72:3']);
const TYPO = /(^|[^\p{L}])(etttiğinde|lmasın|nnunu|ndekinden|afftmesini|bşüphesiz|ndolsun|adde|ayerleri|dimseye|girmdiler|kütülüktür|mefaattir|müyüz|oludu|peypambere|süphesiz|sından|undan|yunuz|üzeine|şeayet|öncemiz|işyer|memmun)(?![\p{L}])/iu;
// The corpus names the wrong person here: 48:25 (its subject is مَعَرَّة, "it") and 4:113 ("you did not know"). Not used for "who is doing it?".
const PERSON_NO = new Set(['48:25:22', '4:113:28']);
const isFlagged = (W) => { const f = trFlags[`${W.s}:${W.v}:${W.w}`]; return f && f.why !== 'missing'; };
// A hyphen left at the end of a meaning ("görüyor-") only shows that the source's sentence goes on: it is not shown.
for (const k in akWords) for (const L of ['tr', 'en']) if (/\S\s*-+$/.test(akWords[k][L] || '')) akWords[k][L] = akWords[k][L].replace(/\s*-+$/, '');
// Al-Fatiha 7 has عَلَيْهِمْ twice; the source is right once in each language, so each place takes the right one of the two (English "on them", Turkish "kendilerine").
if (akWords['1:7:4']?.en === 'on them' && akWords['1:7:7']?.tr === 'kendilerine') { akWords['1:7:4'].tr = akWords['1:7:7'].tr; akWords['1:7:7'].en = akWords['1:7:4'].en; delete trFlags['1:7:4']; }
const rawGloss = (W) => akWords[`${W.s}:${W.v}:${W.w}`];
/** For choosing dictionary meanings, a flagged Turkish gloss is not used. */
const gloss = (W) => { const g = rawGloss(W); return g && isFlagged(W) ? { ...g, tr: null } : g; };
const NEG_EN = /\b(not|n't|never|nor|no)\b/i, NEG_TR = /(değil|\b\w+(m[ae]z|m[ae]d[ıi]|m[ae]y[ıi]n|m[ae]s[ıi]n|m[ae]m[ıi]ş)\b)/i;
const PAST_TR = /(d|t)[ıiuü](lar|ler)?$/i;
const prevWord = (W) => words.get(`${W.s}:${W.v}:${W.w - 1}`);
/** The gloss carries a negation from the context (a preceding negative particle, or 'not' in the English gloss). */
const negated = (W, g) => prevWord(W)?.pos === 'NEG' || NEG_EN.test(g.en || '');
function baseScore(W, lem) {
  let s = W.items.length === 1 ? 1 : 0;
  if (W.pos === 'V') { s += W.f.asp === 'PERF' ? 3 : W.f.asp === 'IMPF' ? 1 : -2; if (W.f.per === '3MS') s += 2; if (W.f.pass) s -= 2; if (W.f.pfx) s -= 1; if (W.f.asp === 'PERF' && W.f.per === '3MS' && W.f.sfx) s -= 1; }
  else { if (!W.f.pfx) s += 1; if (!W.f.sfx) s += 1; if (W.f.kase === 'NOM') s += 1; }
  return s;
}
const mostCommon = (arr) => { const m = new Map(); for (const x of arr) if (x) m.set(x, (m.get(x) || 0) + 1); let best = null, n = 0; for (const [k, c] of m) if (c > n) { best = k; n = c; } return best ? { text: best, n, of: arr.filter(Boolean).length } : null; };
const verseLen = new Map(verses.map((V) => [V.key, V.cw.length]));
const top500 = new Set(ranked.slice(0, 500));

/** The form a verb is taught in, always a real one: "he did" (past, active) where the Quran has it, as a whole word or before an ending (بَشَّرَ in فَبَشَّرَهُ);
 *  else the nearest form that stands in the Quran, with a label that says who and when (عُذْتُ: past, I). Returns [form, label]. */
const tidy = (t) => t.replace(/[\u06D6-\u06DC]/g, '').replace(/^([\u0621-\u064A])\u0651/, '$1').replace(/\u0653$/, '');
// Chosen by hand where the dictionary form misleads; each must stand in the text letter for letter (checked below).
const SHOW = { 'l:bunaY~': ['بَنِينَ', ''], 'l:talaY`': ['يَتْلُوا۟', 'IMPF|3MS|0'], 'l:v~aqalaAn': ['أَثْقَالًا', ''], 'l:Eu*o': ['أَعُوذُ', 'IMPF|1S|0'], 'l:>aHobabo': ['يُحِبُّ', 'IMPF|3MS|0'], 'l:ya*ara': ['ذَرُوا۟', 'IMPV|2MP|0'], 'l:tawaASa': ['تَوَاصَوْا۟', 'PERF|3MP|0'], 'l:{l~a*iY#REL': ['ٱلَّذِى ٱلَّذِينَ', ''] };
// The letters are taken from the text itself, not from this file.
{ const bare = (x) => x.normalize('NFC').replace(/[\u06D6-\u06ED]/g, ''), own = new Map(); for (const V of verses) for (const t of V.t) if (!own.has(bare(t))) own.set(bare(t), tidy(t));
  for (const [id, e] of Object.entries(SHOW)) e[0] = e[0].split(' ').map((w) => { const f = own.get(bare(w)) || [...own].find(([k]) => k.endsWith(bare(w)))?.[0]; if (!f) { console.error('form not in the text:', id, w); process.exit(1); } let y = f; while (bare(y) !== bare(w) && y.length) y = y.slice(1); return y || f; }).join(' '); }
const realForm = (id) => {
  if (SHOW[id]) return SHOW[id];
  const lem = tidy(lemmaForm.get(id)); if (lemmaPos.get(id) !== 'V') return [lem, ''];
  const text = (W) => tidy(verseMap.get(`${W.s}:${W.v}`).t[W.w - 1]), top = (l, f) => { const m = new Map(); for (const W of l) m.set(f(W), (m.get(f(W)) || 0) + 1); return [...m].sort((a, b) => b[1] - a[1])[0]?.[0]; };
  const he = occ.get(id).filter((W) => W.f.asp === 'PERF' && W.f.per === '3MS' && !W.f.pass), whole = (W) => W.items.length === 1 && !W.f.pfx && !W.f.sfx;
  if (he.length) { const own = he.filter(whole).map(text), f = own.length ? (own.includes(lem) ? lem : top(he.filter(whole), text)) : /[\u064E\u0627\u0649\u0670]$/.test(tidy(top(he, (W) => W.f.stem))) ? tidy(top(he, (W) => W.f.stem)) : null; if (f) return [f, '']; }
  const bare = occ.get(id).filter((W) => W.items.length === 1 && !W.f.pfx), m = new Map(), score = { PERF: 3, IMPF: 2.2, IMPV: 1 };
  for (const W of bare.length ? bare : []) { const k = text(W), e = m.get(k) || m.set(k, { n: 0, W, s: (score[W.f.asp] || 0) + (W.f.per === '3MS' ? 0.6 : W.f.per === '3MP' ? 0.5 : 0) - (W.f.pass ? 1.5 : 0) - (/SUBJ|JUS/.test(W.f.mood) ? 0.7 : 0) }).get(k); e.n++; }
  const best = [...m].sort((a, b) => b[1].s - a[1].s || b[1].n - a[1].n)[0]; if (!best) return [lem, ''];
  const f = best[1].W.f; return [best[0], `${f.asp}|${f.per}|${f.pass}`];
};
const trDict = readTrDict(), dictBad = [], dictFrom = {};
const choices = readChoices(), badChoices = [];
for (const id of choices.keys()) if (!idx.has(id)) badChoices.push(id + ': no such dictionary form');
const items = ranked.map((id, rank) => {
  const kind = id.slice(0, id.indexOf(':')), code = id.slice(id.indexOf(':') + 1), list = occ.get(id);
  const it = { id, k: kind, n: count.get(id), r: rank + 1 };
  if (kind === 'l') { const [ar, fl] = realForm(id); it.ar = ar; if (fl) it.fl = fl; it.root = lemmaRoot.get(id) || null; it.pos = lemmaPos.get(id); }
  else if (kind === 'p') { it.ar = PREFIX_FORM[code]; it.pos = 'PFX'; }
  else { it.ar = PRONOUN_FORM[code]; it.pos = 'PRON'; it.person = code; }
  // Meaning (fixed after the Phase 1 review): Açık Kuran glosses a word in its context, so the same dictionary form
  // appears as "does not guide", "We sent", "do not kill". We pick the gloss from places where the word is in its
  // base form: verbs in the past tense, 3rd person masculine singular ("he did"), active, not after a negation;
  // nouns without prefixes or endings. Then the most common gloss in that pool.
  if (kind === 'l') {
    const fn = code.includes('#');
    const scored = list.map((W) => ({ W, g: gloss(W), sc: baseScore(W, code) })).filter((x) => x.g && (fn || !negated(x.W, x.g)));
    const best = Math.max(-9, ...scored.map((x) => x.sc));
    const pool = scored.filter((x) => x.sc === best);
    // Turkish: prefer a "clean" dictionary-like form found anywhere in the word's places (Phase 2 review: 88 of 154 top verbs
    // were still relative, conditional or personal forms). Verbs: one word ending in the plain 3rd-person past (…dı/di/du/dü/tı/ti/tu/tü)
    // or present (…ar/er/ır/ir/ur/ür); nouns: no "-dır" ending, no "bir " in front, no possessive word. Fall back to the base pool.
    const isVerb = list[0].pos === 'V';
    const PRON_START = /^(fakat|ama|hem|yine|bunun|böylece|sonra|işte|artık|hani|nitekim|çünkü|eğer|de|da|ve|ki|ne|siz|biz|ben|sen|o|onlar|onları|onu|seni|sizi|bizi|beni|bana|sana|ona|onlara|size|bize|kendilerini|kendini|onun|onların|bizim|senin|sizin)\b/i;
    const pastTr = (s) => !!s && !/[()]/.test(s) && !PRON_START.test(s.trim()) && /^(\S+\s){0,2}\S+(d|t)[ıiuü]$/i.test(s.trim()) && !/l[ae]rd[ıi]$/i.test(s.trim()) && !/[ıiuü]l(d|t)[ıiuü]$/i.test(s.trim());
    const presTr = (s) => !!s && !/[()]/.test(s) && !PRON_START.test(s.trim()) && /^(\S+\s){0,2}\S+(a|e|ı|i|u|ü)r$/i.test(s.trim());
    const nounTr = (s) => !!s && !/[()]/.test(s) && !PRON_START.test(s.trim()) && !/(d|t)[ıiuü]r$/i.test(s.trim()) && !/([ıiuü]z|[ıiuü]m[ıiuü]z[ıiuü]?|s[ıiuü]n[ıiuü]z)$/i.test(s.trim()) && !/^bir /i.test(s.trim()) && s.trim().split(/\s+/).length <= 3;
    const pick1 = (f) => { const c = scored.filter((x) => f(x.g.tr)); return c.length ? c.filter((x) => x.sc >= Math.max(...c.map((y) => y.sc)) - 2) : null; };
    const trPool = (isVerb ? pick1(pastTr) || pick1(presTr) : pick1(nounTr)) || pool;
    let tr = mostCommon(trPool.map((x) => x.g.tr));
    const en = mostCommon(pool.map((x) => x.g.en));
    // Nouns: if a shorter plain form of the chosen gloss also occurs (günü → gün, şeyi → şey), use it (Phase 4 review).
    if (!isVerb && tr) { const counts = new Map(); for (const x of scored) if (nounTr(x.g.tr)) counts.set(x.g.tr.trim(), (counts.get(x.g.tr.trim()) || 0) + 1); const base = [...counts].filter(([g, c]) => c >= 3 && g.length >= 2 && tr.text.trim().startsWith(g) && g.length < tr.text.trim().length).sort((a, b) => b[1] - a[1])[0]; if (base) tr = { text: base[0], n: base[1], of: tr.of }; }
    if (tr || en) it.gl = { tr: tr?.text ?? null, en: en?.text ?? null, base: best };
    // Other meanings: from near-base places only, counted.
    // Function words (split by role) have no base form: count their meanings across all places.
    const alone = scored.filter((x) => x.W.items.length === 1);
    const near = code.includes('#') ? (alone.length >= 5 ? alone : scored) : scored.filter((x) => x.sc >= best - 1);
    // "Not" and "not" are one meaning; a meaning written only once is often a shifted entry in the source (فِى = "go" in 105:2) and is not listed.
    const senses = (lang) => { const m = new Map(); for (const x of near) { const g = x.g[lang]?.trim(); if (!g) continue; const k = g.toLocaleLowerCase(lang === 'tr' ? 'tr-TR' : 'en-GB').replace(/[()[\].,;:!?]/g, '').trim(); if (!k) continue; const e = m.get(k) || m.set(k, [g[0] === g[0].toUpperCase() && it.pos !== 'PN' && !/^(Allah|God)/.test(g) ? k : g, 0]).get(k); e[1]++; } return [...m.values()].filter(([, n], i) => i === 0 || n > 1).sort((a, b) => b[1] - a[1]).slice(0, 4); };
    const st = senses('tr'), se = senses('en'); if (st.length > 1 || se.length > 1) it.senses = { tr: st, en: se };
  }
  // Core meaning: the one meaning the word is taught and asked with (reviewed list first, see core.mjs). Parts: from parts.mjs.
  if (kind === 'l') { const c = coreMeaning(id, list.map((W) => ({ ...(gloss(W) || {}), w: W.items.length === 1 ? 3 : 1 })), choices.get(id), it.gl?.tr, list[0].pos === 'V'); badChoices.push(...c.bad); if (c.en || c.tr) it.c = { en: c.en, tr: c.tr }; if (PART_MEANING[id]) it.c = { en: PART_MEANING[id][0], tr: PART_MEANING[id][1] };
    const d = trDict.get(id); if (d && it.c) { const r = checkTr(d, list.map((W) => rawGloss(W)?.tr).filter(Boolean), [...new Set(list.map((W) => `${W.s}:${W.v}`))].map((k) => [trTR[k], trElm[k], trAtes[k]].join(' '))); if (r.bad.length) dictBad.push(`${id} ${it.ar}: ${r.bad.join(', ')} | ${[...new Set(list.slice(0, 6).map((W) => rawGloss(W)?.tr))].join(' / ')}`); r.from.forEach((k) => { dictFrom[k] = (dictFrom[k] || 0) + 1; }); it.c.tr = d.join(', '); } }
  else { const m = PART_MEANING[id]; it.c = { en: m[0], tr: m[1] }; }
  // Examples: up to 3 short verses, preferring ones made of common words.
  const seen = new Set(), ex = [];
  const cands = list.map((W) => ({ W, vk: `${W.s}:${W.v}`, score: 0 })).filter((c) => !seen.has(c.vk) && seen.add(c.vk));
  for (const c of cands) { const V = verseMap.get(c.vk); c.score = V.cw.filter((W) => W.items.every((i) => top500.has(i))).length / V.cw.length - verseLen.get(c.vk) / 200; }
  cands.sort((a, b) => b.score - a.score);
  for (const c of cands.slice(0, 3)) ex.push(`${c.W.s}:${c.W.v}:${c.W.w}`);
  it.ex = ex;
  return it;
});

for (const id of trDict.keys()) if (!idx.has(id)) dictBad.push(id + ': no such word');
console.log('Turkish dictionary forms: from', JSON.stringify(dictFrom)); if (dictBad.length) { console.error('Turkish forms not found in the sources:\n' + dictBad.join('\n')); process.exit(1); }
if (badChoices.length) { console.error('Core meanings not found in the source:\n' + badChoices.join('\n')); process.exit(1); }

// The word-by-word source leaves "salat" untranslated. The English translation (Sahih International) writes "prayer" where the word stands.
{ const it = items.find((x) => x.id === 'l:Salaw`p'), vs = [...new Set(occ.get(it.id).map((W) => `${W.s}:${W.v}`))], hit = vs.filter((k) => /prayer/i.test(trEN[k] || '')).length;
  console.log('salat = prayer in the translation:', hit, 'of', vs.length); if (hit < vs.length * 0.9) { console.error('"prayer" is not the usual translation of salat'); process.exit(1); } it.c.en = 'prayer, salat'; }

// "heart, hearts" says the same thing twice: a second English meaning with the same stem is dropped.
const stemEn = (x) => x.toLowerCase().split(' ').map((w) => (w.length > 3 ? w.replace(/(ies|es|s|ed|d|ing|e|y)$/, '') : w)).join(' ');
for (const it of items) if (it.c?.en) { const seen = new Set(); it.c.en = it.c.en.split(', ').filter((x) => { const k = stemEn(x); return !seen.has(k) && seen.add(k); }).join(', '); }
// "covered them" → "covered": the object belongs to the verse, not to the verb. After a preposition it stays ("part with them").
for (const it of items) if (it.pos === 'V' && it.c?.en) it.c.en = it.c.en.split(', ').map((x) => x.replace(/^((?!.*\b(not|you|them|him|her)\b.*\b(it|them|him|her|you|me)$).*\b(?!(?:concerning|of|to|for|from|with|on|in|at|by|seek|named)\b)[a-z']+) (them|him|her|you|me|it)$/i, '$1')).join(', ');
// Names as the English translation writes them ("Nuh (Noah)"): taken from the translation itself, and only if it stands in most of the verses with that name.
const NAMES = { Musa: 'Moses', Firaun: 'Pharaoh', Ibrahim: 'Abraham', Nuh: 'Noah', Maryam: 'Mary', Lut: 'Lot', Yusuf: 'Joseph', Isa: 'Jesus', Harun: 'Aaron', Taurat: 'Torah', Sulaiman: 'Solomon', Dawood: 'David', Yaqub: 'Jacob', Injeel: 'Gospel', Zakariya: 'Zechariah', Yahya: 'John', Ayyub: 'Job', Yunus: 'Jonah' };
for (const it of items) { const o = it.pos === 'PN' && NAMES[it.c?.en]; if (!o) continue; const vs = [...new Set(occ.get(it.id).map((W) => `${W.s}:${W.v}`))], hit = vs.filter((k) => (trEN[k] || "").includes(o)).length; if (hit / vs.length >= 0.7) it.c.en = `${it.c.en} (${o})`; else console.log('name not in the translation often enough:', it.c.en, hit, vs.length); }
// A capital from the start of a verse is not part of the meaning ("Seek help"); names and the names of Allah keep theirs.
const LOWER_N = new Set('Words|Mount|Judgment|Scriptures|Reclining|Night|Promise|Messages|Message|Providers|Threat|Alone|Eternity|Miserly|Judges|Prophethood|Decree|Symbols|Reckoners|Fair ones|Confused|Racing ahead|Honor|Approaching|Forbid|Repentance|Freedom from obligations|Far|Seat|Burning Fire|O you'.split('|'));
for (const it of items) if (it.k === 'l' && it.pos !== 'PN' && it.c?.en) it.c.en = it.c.en.split(', ').map((x) => (/^[A-Z]/.test(x) && !/^(Allah|God|Lord)\b/.test(x) && (/^(V|INTG|ANS|T|ACC)$/.test(it.pos) && !/^Jews/.test(x) || (it.pos === 'ADJ' && /^(Straight|Greatest|Marked|Ancient)$/.test(x)) || LOWER_N.has(x)) ? x[0].toLowerCase() + x.slice(1) : x)).join(', ');
// The corpus splits some words by grammar role (قَبْل as noun and as time word). When the meaning is the same, it is one thing to learn:
// al = index of the more frequent twin, whose progress counts for both.
const byBase = new Map();
items.forEach((it, i) => { if (it.k !== 'l' || !it.c?.en) return; const b = it.id.slice(2).replace(/#.*$/, ''), g = byBase.get(b) || byBase.set(b, []).get(b);
  const twin = g.find((j) => { const A = new Set(items[j].c.en.split(', ').map(stemEn)); return it.c.en.split(', ').some((x) => A.has(stemEn(x))); });
  const same = { 'l~aEal~#ACC': 'l:laEal~#ACC', 'maE2#P': 'l:maE#LOC' }[it.id.slice(2)]; // the same word written with another first letter or ending
  if (same) it.al = items.findIndex((x) => x.id === same); else if (twin != null) it.al = twin; else g.push(i); });
// Negation endings (parts.mjs) checked: the Turkish translations of the verses with the word must negate.
{ const NEG = /m[ae](z|d[ıi]|y|s[ıi]n|m[ae]k|k|$|[^\p{L}])|m[ıi]y|değil|yok|asla|hiç|hayır/iu; for (const id of ['l:laA#NEG', 'l:laA#PRO', 'l:maA#NEG', 'l:lan#NEG', 'l:lam#NEG']) { const vs = [...new Set(occ.get(id).map((W) => `${W.s}:${W.v}`))], k = vs.filter((v) => [trTR[v], trElm[v], trAtes[v]].filter((x) => NEG.test(x || '')).length >= 2).length / vs.length; console.log(`negation ${id}: ${(100 * k).toFixed(0)}% of its verses are negated in Turkish`); if (k < 0.85) { console.error('too few'); process.exit(1); } } }
// hm: written the same as another item with a different meaning (مَا = what / not): it is always asked inside a verse.
const byForm = new Map(); for (const it of items) if (it.al == null) byForm.set(it.ar, (byForm.get(it.ar) || 0) + 1);
{ const names = new Set(items.filter((x) => x.pos === 'PN').map((x) => x.id)), plain = new Map(); for (const it of items) if (it.k === 'l' && !names.has(it.id) && it.al == null) plain.set(it.ar, (plain.get(it.ar) || 0) + 1);
  for (const it of items) if (byForm.get(it.ar) > 1 && (it.k !== 'l' || names.has(it.id) || plain.get(it.ar) > 1)) it.hm = 1; } // a name written the same (Malik, مَٰلِك) is no second meaning of the word
console.log('one meaning, two roles:', items.filter((x) => x.al != null).length, items.filter((x) => x.al != null && x.r < 400).map((x) => `${x.ar} ${x.id.split('#')[1] || x.pos}=${x.c.en}`).join(' | '));

// ---------- Verb forms: who is doing it ----------
// One verb whose forms (he, she, they, you, you all, we, I; past and present) all stand in the Quran as whole words. The words are copied from there.
let verbForms;
{ const WHO = ['3MS', '3FS', '3MP', '2MS', '2MP', '1P', '1S'], best = [];
  for (const it of items) if (it.pos === 'V' && it.r <= 800) { const f = {}; for (const W of occ.get(it.id)) { const k = `${W.f.asp}|${W.f.per}`; if (PERSON_NO.has(`${W.s}:${W.v}:${W.w}`) || W.f.pass || !WHO.includes(W.f.per) || !/PERF|IMPF/.test(W.f.asp) || W.items.length !== 1 || W.f.pfx) continue; (f[k] ||= []).push(W); }
    best.push({ it, f, n: Object.keys(f).length }); }
  // عَلِمَ keeps its three letters in every form, so the edges stand out (قَالَ and كَانَ change inside).
  const plain = (x) => /^[^\u0627\u0648\u064A\u0649]*$/.test(x.it.ar); best.sort((a, b) => b.n - a.n || Number(plain(b)) - Number(plain(a)) || a.it.r - b.it.r);
  const B = best[0], pickW = (a) => { const m = new Map(); for (const W of a) { const t = verseMap.get(`${W.s}:${W.v}`).t[W.w - 1].replace(/[\u06D6-\u06DC]/g, ''), e = m.get(t) || m.set(t, [0, W]).get(t); e[0]++; } const plainEnd = ([t, [, W]]) => (/SUBJ|JUS/.test(W.f.mood) || /تُمُ$/.test(t) ? 0 : 1); // the everyday form: تَعْلَمُ, not تَعْلَمْ after لَمْ; عَلِمْتُمْ, not عَلِمْتُمُ before ٱل
    const [t, [, W]] = [...m].sort((x, y) => plainEnd(y) - plainEnd(x) || y[1][0] - x[1][0])[0]; return [t, W.s, W.v, W.w - 1]; };
  console.log('verb forms:', best.slice(0, 5).map((x) => `${x.it.ar} ${x.n}/12`).join(' | '), '→', Object.values(B.f).map((a) => pickW(a)[0]).join(' '));
  verbForms = { id: B.it.id, f: Object.fromEntries(Object.entries(B.f).map(([k, a]) => [k, pickW(a)])) }; }

// ---------- Word timings ----------
// One [start, end] pair in ms per displayed word; [0,0] where the aligner has no time. 10:1, 13:1 and 50:34 are split differently there.
const RECITERS = { Alafasy_128kbps: 'a', Husary_128kbps: 'h', Minshawy_Murattal_128kbps: 'm', Abdul_Basit_Murattal_192kbps: 'b' };
const times = {};
for (const [r, k] of Object.entries(RECITERS)) {
  const raw = JSON.parse(readFileSync(`data/timings/${r}.json`, 'utf8')); times[k] = new Map();
  for (const V of verses) { let a = raw[V.key] || []; const n = V.t.length;
    if (a.length / 2 !== n) { const at = V.t.findIndex((x) => x.includes(' ')); // a joined word (إِلْ يَاسِينَ) or letters read one by one (الٓر): one pair for both
      const i = at >= 0 ? at : V.v === 1 ? 0 : -1; a = a.length / 2 === n + 1 && i >= 0 ? [...a.slice(0, i * 2 + 1), ...a.slice(i * 2 + 3)] : new Array(n * 2).fill(0); }
    times[k].set(V.key, a); }
}
/** A word can be played alone when all four reciters have a time of its own for it, at least 0.25 s long. */
const clip = (vk, i) => { const o = []; for (const k of Object.values(RECITERS)) { const a = times[k].get(vk), s = a[i * 2], e = a[i * 2 + 1]; if (!e || e - s < 250 || a[i * 2 - 2] === s || a[i * 2 + 2] === s) return null; o.push(s, e); } return o; };

// ---------- Practice places: where each item is taught and asked (short verses in which the meaning there agrees with the core meaning) ----------
const known500 = new Set(ranked.slice(0, 300));
const wordsOf = (s, L) => (s || '').toLocaleLowerCase(L === 'tr' ? 'tr-TR' : 'en-GB').split(/,\s*/).filter(Boolean);
const PART_RE = { 'p:wa': /\band\b/i, 'p:fa': /\b(so|then)\b/i, 'p:al': /\bthe\b/i, 'p:bi': /\b(with|by|in)\b/i, 'p:la': /\b(for|to)\b/i, 'p:ka': /\b(like|as)\b/i, 'p:sa': /\bwill\b|soon/i, 'p:ya': /^o\b/i };
// What the Turkish meaning must show for a joined part to be visible in it (يَٰمُوسَىٰ "Musa" does not show "ey").
const PR_EN = { '3MP': /\b(they|them|their|theirs|those)\b/i, '3MS': /\b(he|him|his|it|its)\b/i, '2MP': /\byours?\b|\byou\b/i, '1P': /\b(we|us|our|ours)\b/i, '3FS': /\b(she|her|it|its|them|they|their)\b/i, '2MS': /\b(you|your|yours)\b/i, '1S': /\b(I|me|my|mine)\b/i, '3FP': /\b(they|them|their)\b/i, '3D': /\b(they|them|their|both)\b/i, '2D': /\b(you|your)\b/i, '2FS': /\b(you|your)\b/i, '2FP': /\b(you|your)\b/i };
const PART_TR = { 'p:ya': /^ey\b/i, 'p:ka': /gibi|kadar/i, 'p:wa': /^ve\b/i, 'p:fa': /^(böylece|sonra|o halde|o zaman|artık|hemen|öyleyse|ve|de|derken|fakat)\b/i, 'p:la': /için|\S[ae]($|\s)|\S[ıiuü]n($|dır|dir|\s)|elbette|muhakkak/i, 'p:bi': /ile|\S[ae]($|\s)|\S[dt][ae]n?\b/i };
const agrees = (it, W) => { if (it.k !== 'l') return PART_RE[it.id] ? PART_RE[it.id].test(gloss(W)?.en || '') : true; const g = gloss(W); if (!g) return false;
  const en = ' ' + clean(g.en).toLowerCase() + ' ', stem = (x) => x.replace(/(ies|s|ed|e|y)$/, '');
  return wordsOf(it.c?.m || it.c?.en, 'en').some((m) => en.includes(' ' + stem(m))); };
const verbTag = (W) => (W.pos === 'V' ? [W.f.asp, W.f.per, W.f.pass].join('|') : '');
// لَا يُحِبُّ: the Turkish source writes the "not" inside the verb ("sevmez") and nothing under لَا. The verb alone means "loves", so such places never teach or ask the verb in Turkish.
const NOT_TR = /(^|\s)değil|\byok(tur|tu|sunuz)?(?![\p{L}])|\p{L}m[ae]z|\p{L}m[ıiuü]yor|\p{L}m[ae](d[ıi]|y[ıiea]|m[ıi]ş|s[ıi]n)/iu, NOT_EN = /\b(not|no|never|nor|without|neither|none|cannot|unless|lest)\b|n't/i;
const isNot = (W) => W.items.some((i) => /#(NEG|PRO)$/.test(i) || i === 'l:l~ayosa');
const carriesNot = (W) => { const g = rawGloss(W); return !!g?.tr && !isNot(W) && W.items.some((i) => i.startsWith('l:') && !i.includes('#')) && NOT_TR.test(g.tr) && (W.pos === 'V' || !NOT_EN.test(g.en || '')); };
/** Under لَا itself: "(olumsuz)" when the source has left the "not" in one of the next words. */
const trShown = (W, V) => { const g = rawGloss(W); return g?.tr || (isNot(W) && V.cw.slice(W.w, W.w + 4).some(carriesNot) ? '(olumsuz)' : null); };
{ let n = 0, m = 0; for (const V of verses) for (const W of V.cw) { if (carriesNot(W)) n++; if (!rawGloss(W)?.tr && trShown(W, V)) m++; } console.log(`Turkish "not" written inside another word: ${n} places; "(olumsuz)" shown under ${m} negation words`); }
// Verbs in English: the base form (say, give), like the Turkish -mek/-mak. The form found in the source stays in m, to compare with the meaning at each place.
for (const l of readFileSync('data/review/en-base.txt', 'utf8').split('\n')) { if (!l.trim() || l[0] === '#') continue; const [id, base] = l.split(' ; '), it = items.find((x) => x.id === id); if (it?.c?.en) { it.c.m = it.c.en; it.c.en = base; } }
{ const it = items.find((x) => x.id === 'l:kawovar'), k = '108:1'; if (!/abundance/i.test(trHaleem[k] || '') || !/bol n/i.test(trAtes[k] || '')) { console.error('Al-Kawthar: sources changed'); process.exit(1); } it.c = { en: 'abundance (Al-Kawthar)', tr: "Kevser (bol nimet)" }; } // Abdel Haleem; Ateş
const PER = 25, buckets = [];
let noPlace = 0, noClip = 0; const fewTr = [];
for (const it of items) {
  const seenV = new Set(), cands = [];
  for (const W of occ.get(it.id)) {
    // An ending (ـهُمْ) is shown only where it is joined to a word, never on the separate pronoun (هُمْ).
    if (it.k === 'pr' && (W.items.length < 2 || W.stemPos === 'PRON')) continue; // لَهُوَ is لَ + the word هُوَ, not an ending
    const V = verseMap.get(`${W.s}:${W.v}`), len = V.cw.length; if (seenV.has(V.key)) continue; seenV.add(V.key);
    if (it.id === 'l:Salaw`p' && !/prayer/i.test(trEN[V.key] || '')) continue; // 2:157: blessings, not the prayer
    // قَلِيلًا مَّا "how little": مَا only adds stress there. And إِنَّهُ "Indeed" does not show the "he": an ending is taught where its meaning is written.
    if (/^l:maA#/.test(it.id) && /قَلِيل/.test(V.t[W.w - 2] || '')) continue;
    if (it.k === 'pr' && !PR_EN[it.id.slice(3)]?.test(rawGloss(W)?.en || '')) continue;
    // The source's English for بِعَزِيزٍ here is "great", but the verse says "not difficult": not used as an example.
    if (V.key === '14:20' || V.key === '35:17') continue;
    // Verses that quote a claim the Quran rejects ("The Most Merciful has taken a son"): never shown alone as an example.
    if (QUOTED.has(V.key)) continue;
    if (it.id === 'l:ramaY`' && V.s === 24) continue; // "accuse", another meaning
    const ok = agrees(it, W), g = rawGloss(W); if (!g?.en || (!g.tr && !/#(NEG|PRO)$/.test(it.id))) continue; // the source writes the Turkish negation inside the next word
    // In Turkish the meaning here must agree too: for small words the source often has the meaning of a neighbour (75:12 إِلَىٰ "Rabbinin").
    const okTr = it.k === 'pr' ? !/^(çünkü|şüphesiz|ve|için|doğrusu|elbette|muhakkak|gerçekten|üzere)$/i.test((g.tr || '').trim()) : it.id === 'l:<ilaY`#P' ? /(^|\s)(sana|bana|ona|o'na|onlara|size|bize|kendi\S*ne|\S+ine|\S+ına|kadar|doğru|-e|-a|-ye|-ya)(\s|$)/i.test(g.tr || '') : it.k !== 'l' ? !PART_TR[it.id] || PART_TR[it.id].test((g.tr || '').trim()) : /#(NEG|PRO)$/.test(it.id) ? true : agreesTr(it.c?.tr, g.tr);
    // A meaning that holds only the joined "and / so" and not the word itself (10:63 وَكَانُوا۟ "ve") would teach the wrong thing: such places come last, for the word itself and for its neighbours.
    const told = !/#(NEG|PRO)$/.test(it.id) && carriesNot(W) ? 1 : 0, later = it.pos === 'V' && W.f.asp === 'PERF' && /\bwill\b/i.test(g.en) ? 1.2 : 0; // a past form explained as future (25:13)
    const sameAs = (y) => y && ['en', 'tr'].some((L) => rawGloss(y)?.[L] && rawGloss(y)[L] === rawGloss(W)?.[L]), shared = sameAs(V.cw[W.w - 2]) || sameAs(V.cw[W.w]) ? 1 : 0; // one meaning written for two words together (مِن دُونِ): not clear which word it is
    // For the word itself, plain places first: مَا alone, not inside مِمَّ "from what"; a present form not explained as past (43:16 يَخْلُقُ "He has created"); no "would have"; not passive.
    const merged = /^l:maA#/.test(it.id) && W.items.some((i) => i !== it.id && i.startsWith('l:')) ? 1 : 0, off = it.pos === 'V' && W.f.asp === 'IMPF' && !V.t[W.w - 2]?.match(/لَمْ|كَانُوا۟|كَانَ|كُنتُمْ|كُنَّا/) && /\b(has|have|had|did|was|were)\b/i.test(g.en) ? 1 : 0;
    const plain = (merged || off ? 2.5 : 0) + (it.pos === 'V' ? (/\b(would|might|should|could)\b/i.test(g.en) ? 2 : 0) + (W.f.pass ? 0.8 : 0) + (/\(/.test(g.en) ? 0.3 : 0) : 0);
    const ladies = it.person === '3FP' || it.id === 'pr:3FP' ? (/kadın|eşler/i.test(trTR[V.key] || '') ? 0 : 2) : 0; // هُنَّ: a verse about women, not "in them" of the heavens
    const poor = (x) => { const y = rawGloss(x), t = (y?.tr || '').trim(); return !t || TYPO.test(t) || /^(ve|ya|ki|o halde|fakat|ama|öyleyse|sonra|böylece|artık|bunun üzerine)$/i.test(t) && x.items.some((i) => i.startsWith('l:') && !/#(CONJ|SUB|REM|RES|VOC)/.test(i) && x.items.length > 1) || /\?$/.test(t) ? 1 : 0; };
    const twin = V.cw.some((x, k) => k && rawGloss(x)?.en && rawGloss(x).en === rawGloss(V.cw[k - 1])?.en && V.t[k] !== V.t[k - 1]) ? 1 : 0, weak = ladies + later + told * 2.5 + poor(W) * 3 + Math.min(3, V.cw.filter((x) => x !== W && poor(x)).length) * 0.9 + twin * 0.8;
    const extra = W.items.length - 1, c = clip(V.key, W.w - 1);
    const common = V.cw.filter((x) => x.items.every((i) => i === it.id || known500.has(i))).length / len;
    cands.push({ W, V, c, ok, okTr: okTr && !told, told: told || shared || merged || off || (isFlagged(W) ? 1 : 0) || (V.cw.some((x) => TYPO.test(rawGloss(x)?.tr || '')) ? 1 : 0), sc: (ok ? 4 : 0) + (okTr ? 2.5 : 0) + common * 2 - Math.max(0, len - 5) * 0.16 - (it.k === 'l' ? extra * 0.55 : Math.max(0, extra - 1) * 0.3) + (c ? 0.8 : 0) - (isFlagged(W) ? 5 : 0) - weak - plain }); }
  // Places where the word means something else (رَمَىٰ "accuse" in 24:23) are left out when at least two fit.
  if (cands.filter((x) => x.ok).length >= 2) cands.splice(0, cands.length, ...cands.filter((x) => x.ok));
  if (cands.filter((x) => !x.told).length >= 1) cands.splice(0, cands.length, ...cands.filter((x) => !x.told));
  if (cands.filter((x) => x.okTr).length >= 3) cands.splice(0, cands.length, ...cands.filter((x) => x.okTr)); else if (it.r <= 500) fewTr.push(`${it.id.slice(2)}(${cands.filter((x) => x.okTr).length}: ${it.c?.tr})`);
  cands.sort((a, b) => b.sc - a.sc);
  // Not the same surah twice where there is a choice (refrains like 55:13 would fill the list).
  const pick = [], su = new Set(); const max = it.r <= 1500 ? 5 : 2;
  // Verbs: the card shows the past form (قَالَ), but half of the verbs in the Quran are present (يَقُولُ) or a command (قُلْ),
  // so two of the five places show those.
  const tense = (c) => (it.pos === 'V' ? /PERF|IMPF|IMPV/.exec(verbTag(c.W))?.[0] || '' : ''), kinds = new Set(cands.map(tense));
  if (it.pos === 'V' && max === 5 && kinds.has('PERF') && kinds.size > 1) {
    const take = (T, n) => { for (const c of cands) if (n > 0 && T(tense(c)) && !su.has(c.V.s)) { pick.push(c); su.add(c.V.s); n--; } };
    take((t) => t === 'PERF', 3); take((t) => t === 'IMPF', kinds.has('IMPV') ? 1 : 2); take((t) => t === 'IMPV', 1);
  }
  for (const c of cands) if (pick.length < max && !su.has(c.V.s)) { pick.push(c); su.add(c.V.s); }
  for (const c of cands) if (pick.length < Math.min(max, 3) && !pick.includes(c)) pick.push(c);
  if (!pick.length) noPlace++; if (it.r <= 1500 && !pick.some((p) => p.c)) noClip++;
  const b = Math.floor((it.r - 1) / PER); buckets[b] ||= {};
  buckets[b][it.r - 1] = pick.map(({ W, V, c, okTr }) => {
    // Long verses: only the words around it are shown (up to 11), cut at the same words as the text.
    const n = V.t.length, i = W.w - 1; let a = 0, z = n; if (n > 16) { a = Math.max(0, i - 5); z = Math.min(n, a + 11); a = Math.max(0, z - 11); }
    return { s: V.s, v: V.v, w: i, n, ...(a || z < n ? { a } : {}), t: V.t.slice(a, z), ...sayOf(V.key, a, z), g: V.cw.slice(a, z).map((x) => { const g = rawGloss(x); const tr = trShown(x, V); return [g?.en ?? null, tr ? tr + (isFlagged(x) ? ' ⁎' : '') : null]; }), ...(z - a === n ? { en: trEN[V.key] ?? null, tr: trTR[V.key] ?? null, r: trHaleem[V.key] ?? null } : {}), ...(c ? { c } : {}), ...(it.pos === 'V' && verbTag(W) ? { f: PERSON_NO.has(`${W.s}:${W.v}:${W.w}`) ? verbTag(W).split('|')[0] + '||' : verbTag(W) } : {}), ...((/#(NEG|PRO)$/.test(it.id) ? /değil|yok|asla|sakın|hiç|hayır|m[ae]y[ıi]n/i.test(rawGloss(W)?.tr || '') : okTr) ? {} : { x: 1 }) }; });
}

// ---------- Roots ----------
const roots = {}, rootMeans = {};
for (const it of items) if (it.root) {
  const R = roots[it.root] || (roots[it.root] = { ar: [...lemmaRootAr(it.root)].join(' '), n: 0, items: [] });
  R.n += it.n; R.items.push(it.r - 1);
  const a = akRoots[R.ar.replace(/ /g, '')] || akRoots[R.ar.replace(/ /g, '').replace(/ء/g, 'أ')]; if (a && R.akCount == null) { rootMeans[it.root] = { tr: a.tr, en: a.en }; R.akCount = a.count; R.mean = 1; const tw = /Türkçe['’]ye girmiş türevler\s*:\s*([^\n]+)/i.exec(a.tr || ''); if (tw) R.tw = tw[1].trim().replace(/[,\s]+$/, ''); }
}
function lemmaRootAr(bw) { return [...bw].map((c) => ({ "'": 'ء', '>': 'أ', '&': 'ؤ', '<': 'إ', '}': 'ئ', A: 'ا', b: 'ب', p: 'ة', t: 'ت', v: 'ث', j: 'ج', H: 'ح', x: 'خ', d: 'د', '*': 'ذ', r: 'ر', z: 'ز', s: 'س', $: 'ش', S: 'ص', D: 'ض', T: 'ط', Z: 'ظ', E: 'ع', g: 'غ', f: 'ف', q: 'ق', k: 'ك', l: 'ل', m: 'م', n: 'ن', h: 'ه', w: 'و', Y: 'ى', y: 'ي' })[c] ?? c); }

// ---------- Write ----------
if (existsSync(OUT)) rmSync(OUT, { recursive: true });
mkdirSync(`${OUT}/s`, { recursive: true }); mkdirSync(`${OUT}/x`, { recursive: true });
const j = (f, o) => writeFileSync(`${OUT}/${f}`, JSON.stringify(o));
j('forms.json', verbForms);

// Phrases and items carry their own example places in x/<n>.json (25 items per file); the old ex lists stay for the word sheet.
// Pronunciation of a dictionary form: only where the Quran has exactly this written form (the source spells words, not dictionary forms); the most frequent spelling.
{ const same = (x) => x.normalize('NFC').replace(/^(.)\u0651/, '$1').replace(/\u0653/g, ''), seen = new Map();
  for (const V of verses) { const p = akSay[V.key]; if (p?.length === V.t.length) V.t.forEach((x, i) => { if (!p[i][0] || !p[i][1]) return; const k = same(x), m = seen.get(k) || seen.set(k, new Map()).get(k), y = p[i].join('|'); m.set(y, (m.get(y) || 0) + 1); }); }
  let n = 0; for (const it of items) { const m = it.k === 'l' && seen.get(same(it.ar)); if (m) { const [tr, en] = [...m].sort((a, b) => b[1] - a[1])[0][0].split('|'); it.say = [en, tr]; n++; } }
  console.log(`pronunciation: ${Object.keys(akSay).length} verses, ${n} dictionary forms`); }
j('items.json', items);
buckets.forEach((b, i) => j(`x/${i}.json`, b));
for (const [r, k] of Object.entries(RECITERS)) { mkdirSync(`${OUT}/t/${r}`, { recursive: true }); for (let s = 1; s <= 114; s++) j(`t/${r}/${s}.json`, verses.filter((V) => V.s === s).map((V) => times[k].get(V.key))); }
console.log(`practice places: ${buckets.length} files; items without a place ${noPlace}; of the top 1500 without a clip ${noClip}`);
console.log(`Turkish meaning at the example place agrees in fewer than 3 places (top 500): ${fewTr.length}: ${fewTr.join(' | ')}`);
j('roots.json', roots);
j('rootmeans.json', rootMeans);
j('tags.json', tags);
const akByN = new Map(akSurahs.map((x) => [x.id, x]));
j('surahs.json', suraRows.map((r, i) => { const a = akByN.get(i + 1) || {}; return { n: i + 1, ar: r.ar, tname: r.tname.replace('Al-Faatiha', 'Al-Fatiha'), en: r.en, tr: a.name || r.tname, trMean: a.name_translation_tr || null, enMean: a.name_translation_en || r.en, ayas: r.ayas, type: r.type, order: r.order, rukus: r.rukus, start: r.start }; }));

// Per-verse requirements for Listen selection: item indexes per word (verses in global order, Tanzil "start" offsets).
// How long each verse is in translation [English, Turkish], so that the four choices of a question can be about equally long.
j('tlen.json', verses.map((V) => [(trEN[V.key] || '').length, (trElm[V.key] || trTR[V.key] || '').length]));
// وَإِن كَانُوا۟ لَ… "and indeed": the corpus calls this إِن "if". For choosing new verses it counts as the rarer إِن "indeed", so "if" is not expected there.
const ifNot = (W, i) => (i === 'l:<in#COND' && /\bindeed\b/i.test(rawGloss(W)?.en || '') && !/\bif\b/i.test(rawGloss(W).en) ? 'l:<in#CERT' : i);
j('vreq.json', verses.map((V) => V.cw.map((W) => W.items.map((i) => idx.get(ifNot(W, i))))));
j('quoted.json', [...QUOTED]);

for (let s = 1; s <= 114; s++) {
  const vs = verses.filter((V) => V.s === s).map((V) => ({
    n: V.v,
    b: V.basmala ? 1 : 0,
    ...(V.basmala ? { bt: V.basmala } : {}),
    t: V.t,
    ...sayOf(V.key),
    w: V.cw.map((W) => { const g = rawGloss(W); return [W.items.map((i) => idx.get(i)), trShown(W, V), g?.en ?? null, W.root ?? null, W.pos === 'V' ? [W.f.asp, W.f.per, W.f.pass].join('|') : W.pos, ...(isFlagged(W) || carriesNot(W) ? [isFlagged(W) ? trFlags[`${W.s}:${W.v}:${W.w}`].why : ''] : []), ...(carriesNot(W) ? [V.cw.slice(Math.max(0, W.w - 4), W.w - 1).some(isNot) ? 1 : 2] : [])]; }),
    tr: trTR[V.key] ?? null,
    en: trEN[V.key] ?? null,
    // Per-verse alternatives (Diyanet joins some verses into one text): Elmalılı (sadeleştirilmiş), Süleyman Ateş, Abdel Haleem.
    t15: trElm[V.key] ?? null,
    t27: trAtes[V.key] ?? null,
    e113: trHaleem[V.key] ?? null,
    ruku: rukuStarts.includes(V.key) ? 1 : 0,
  }));
  j(`s/${s}.json`, vs);
}

const flagged = items.slice(0, 1000).filter((x) => x.gl && !x.id.includes('#') && (NEG_TR.test(x.gl.tr || '') || NEG_EN.test(x.gl.en || ''))).map((x) => `${x.r} ${x.ar} | ${x.gl.tr} | ${x.gl.en}`);
console.log(`meaning check: ${flagged.length} of the top 1000 still look negated`);
// ---------- Phrases (Phase 2): the most repeated runs of 3–7 words, from the Tanzil text as aligned above ----------
// Spelling variants (e.g. ءَامَنُوا۟ / ءَامَنُوٓا۟) are merged by a key without marks; the most common written form is shown.
const bare = (w) => w.replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '').replace(/[ٱأإآ]/g, 'ا');
const grams = new Map();
for (const V of verses) for (let n = 3; n <= 7; n++) for (let i = 0; i + n <= V.t.length; i++) {
  const key = V.t.slice(i, i + n).map(bare).join(' '), e = grams.get(key) || { n: 0, len: n, forms: new Map(), at: [], ks: new Set() };
  e.n++; e.ks.add(V.key); const f = V.t.slice(i, i + n).join(' '); e.forms.set(f, (e.forms.get(f) || 0) + 1); if (e.at.length < 3) e.at.push(`${V.s}:${V.v}:${i + 1}`); grams.set(key, e);
}
let phr = [...grams].filter(([, e]) => e.n >= 5);
phr = phr.filter(([k, e]) => !phr.some(([k2, e2]) => e2.len > e.len && k2.includes(k) && e2.n >= e.n * 0.8));
phr.sort((a, b) => b[1].n * b[1].len - a[1].n * a[1].len);
const natural = readPhrases(), phrBad = [];
const phrases = phr.slice(0, 300).map(([, e], i) => {
  const ar = [...e.forms].sort((a, b) => b[1] - a[1])[0][0], [s, v, w] = e.at[0].split(':').map(Number);
  const ws = verseMap.get(`${s}:${v}`).cw.slice(w - 1, w - 1 + e.len), g = ws.map((W) => gloss(W));
  const N = natural.get(i + 1), ks = [...e.ks]; if (N) { const x = standsIn(N.en, ks, [trEN]), y = standsIn(N.tr, ks, [trTR, trElm, trAtes]); if (!enough(x, ks.length)) phrBad.push(`${i + 1} en "${N.en}" ${x}/${ks.length}`); if (!enough(y, ks.length)) phrBad.push(`${i + 1} tr "${N.tr}" ${y}/${ks.length}`); }
  return { id: `ph:${i + 1}`, ar, n: e.n, ...(N ? { c: N } : {}), len: e.len, at: e.at, gl: g.every(Boolean) ? { tr: g.map((x) => x.tr).filter(Boolean).join(' · '), en: g.map((x) => x.en).filter(Boolean).join(' · ') } : null };
});
j('phrases.json', phrases);
if (phrBad.length) { console.error('Phrase meanings not found in the translations:\n' + phrBad.join('\n')); process.exit(1); }
console.log(`phrases with a natural meaning: ${phrases.filter((p) => p.c).length}`);
console.log(`phrases ${phrases.length} (repeated 5+ times; ${phrases.filter((p) => p.gl).length} with word meanings)`);
const withGloss = items.filter((x) => x.gl).length, wordsWithAk = Object.keys(akWords).length;
console.log(`items ${items.length} (${withGloss} with a meaning); roots ${Object.keys(roots).length}; Açık Kuran words ${wordsWithAk}/77429; translations tr ${Object.keys(trTR).length}, en ${Object.keys(trEN).length}`);
writeFileSync('data/build-report.txt', `alignment problems: ${problems.length}\n${problems.join('\n')}\nmeanings that still look negated (top 1000): ${flagged.length}\n${flagged.join('\n')}\nitems ${items.length}, with meaning ${withGloss}\nAçık Kuran words ${wordsWithAk}/77429\n`);
if (problems.length) process.exitCode = 1;
