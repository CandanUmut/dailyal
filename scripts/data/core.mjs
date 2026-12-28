// The one meaning a word is taught with ("core meaning"), chosen from Açık Kuran's word-by-word meanings.
//  1. A reviewed choice in data/review/core-meanings.txt. It must occur word for word inside a sourced meaning of that dictionary form.
//  2. Otherwise the most common meaning after taking off the translator's additions "(is)", "[that]" and the small words in front
//     that belong to the sentence, not to the word ("and", "the", "of", "they" …).
import { readFileSync, existsSync } from 'node:fs';

export const clean = (g) => (g || '').replace(/\([^)]*\)|\[[^\]]*\]/g, ' ').replace(/[()[\]!?.,;:"“”]/g, ' ').replace(/\s+/g, ' ').replace(/[\s-]+$/, '').trim();
const LEAD_EN = /^(and|so|then|but|or|o|the|a|an|his|her|their|your|our|my|its|of|to|for|in|with|by|on|from|surely|certainly|indeed|any|be|is|are|was|were|has|have|had|been|will|would|may|he|she|it|they|we|i|you|who|which|that|those|let|not|do|does|did|as|allah)\s+(?=\S)/i;
export const bareEn = (g) => { let x = clean(g), p; do { p = x; x = x.replace(LEAD_EN, ''); } while (x !== p); return x; };
const LEAD_TR = /^(ve|o|bir|ki|de|da|ey|artık|biz|onlar|siz|sen|ben|hemen|sonra|fakat|şüphesiz|onu|onları|onların|onun|size|bize|sana|bana|onlara|ona)\s+(?=\S)/i;
export const bareTr = (g) => { let x = clean(g), p; do { p = x; x = x.replace(LEAD_TR, ''); } while (x !== p); return x; };
const low = (s, L) => s.toLocaleLowerCase(L === 'tr' ? 'tr-TR' : 'en-GB');
const top = (glosses, bare, L) => { const m = new Map(); for (const [g, w] of glosses) { const b = bare(g); if (!b) continue; const k = low(b, L), e = m.get(k) || { n: 0, forms: new Map() }; e.n += w; e.forms.set(b, (e.forms.get(b) || 0) + w); m.set(k, e); } const best = [...m.values()].sort((a, b) => b.n - a.n)[0]; return best ? [...best.forms].sort((a, b) => b[1] - a[1])[0][0] : null; };

export function readChoices(file = 'data/review/core-meanings.txt') {
  const out = new Map(); if (!existsSync(file)) return out;
  for (const line of readFileSync(file, 'utf8').split('\n')) { if (!line.trim() || line.startsWith('#')) continue; const [id, en, tr] = line.split(' ;').map((x) => x.trim()); if (out.has(id)) throw new Error('core-meanings: twice ' + id); out.set(id, { en: en || '', tr: tr || '' }); }
  return out;
}
/** glosses: [{ en, tr, w }] of every place of the form (w: weight, higher for the plain form). Returns { en, tr, bad: [...] }. */
// Verb stems whose plain past or present never occurs in the sourced meanings: shown in the dictionary form of the same verb.
const INF = new Set('oku sağla üzülme sağla anla gizle sakla dön ol kuşat açıkla düşün tamamla uzat gez vazgeç incit barın aş rastla karşıla besle kapla bürü bekle nitele hazırla say bırak yerleş koru dinle ara dile sun engelle içir sula kes sığın sakın çekin kapan arındır temizle bil işit karıştır görün seç anlat boşa ulaş eriş gir çık git götür gider mühürle yarat yap öldür uyar tartış yaklaş kolaylaştır faydalan yaşa otur uğra geç ver tut vur saldır kaldır sok alıkoy iste yaslan at pekiştir çevir yet'.split(' '));
const inf = (s) => { if (/ ed$/.test(s)) return s.slice(0, -2) + 'etmek';  const w = s.split(' ').pop(); return INF.has(w) && w !== 'üzülme' ? s + (/[aıou]/.test((w.match(/[aeıioöuü]/g) || ['a']).pop()) ? 'mak' : 'mek') : w === 'üzülme' ? 'üzülmek' : s; };
/** Turkish verbs: "dön" → a whole sourced form (döndü, else döner); if none occurs, the plain dictionary form of the same verb (dönmek). */
function verbTr(s, all) {
  if (/(?:[dt][ıiuü]|[aeıiuü]r|en|an|k|ın|in|un|ün|miş|mış)$/.test(s) && all.some((g) => (' ' + g + ' ').includes(' ' + low(s, 'tr') + ' '))) return s;
  const esc = low(s, 'tr').replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), n = new Map();
  for (const g of all) { const m = new RegExp(`(?:^|\\s)(${esc}(?:[dt][ıiuü]|[aeıiuü]?r))(?=\\s|$)`, 'u').exec(g); if (m) n.set(m[1], (n.get(m[1]) || 0) + (/[dt][ıiuü]$/.test(m[1]) ? 100 : 1)); }
  const best = [...n].sort((a, b) => b[1] - a[1])[0]; if (best) return best[0];
  return inf(s);
}
const forms = { v: new Map(), n: new Map() };
if (existsSync('data/review/tr-forms.txt')) for (const l of readFileSync('data/review/tr-forms.txt', 'utf8').split('\n')) if (/^[vn] /.test(l)) for (const p of l.slice(2).split('; ')) { const [a, z] = p.split('='); forms[l[0]].set(a, z); }
/** "bilir" → "bilmek", "atalarımızı" → "atalar": the dictionary form of the same word. */
const dict = (s, isVerb) => (s ? [...new Set(s.split(', ').map((x) => forms[isVerb ? 'v' : 'n'].get(x) || x))].join(', ') : s);
export function coreMeaning(id, glosses, choice, autoTr, isVerb) {
  const bad = [], res = {};
  for (const L of ['en', 'tr']) {
    const all = glosses.map((g) => low(clean(g[L]), L)).filter(Boolean), out = [];
    for (const s of (choice?.[L] || '').split(',').map((x) => x.trim()).filter(Boolean)) {
      const k = low(s, L).replace(/^-/, '');
      const re = L === 'en' ? new RegExp(`(^|[^\\p{L}])${k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(e?s)?($|[^\\p{L}])`, 'u') /* "sin" where the source has "sins" */ : new RegExp(`(^|[^\\p{L}])${k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'u');
      // Turkish adds endings, so the beginning of a sourced word is enough (kitap → kitabı is not: the letters must match).
      if (all.some((g) => re.test(g))) out.push(L === 'tr' && isVerb ? verbTr(s, all) : s); else bad.push(`${id} ${L}: "${s}"`);
    }
    res[L] = out.length ? out.join(', ') : L === 'tr' && autoTr ? bareTr(autoTr) : top(glosses.filter((g) => g[L]).map((g) => [g[L], g.w]), L === 'en' ? bareEn : bareTr, L);
  }
  return { en: res.en, tr: dict(res.tr, isVerb), bad };
}
