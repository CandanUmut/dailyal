// Grammar labels in plain words, and the meaning a word is taught with.
import { pick, lang } from './i18n';
import type { Item } from './data';

/** Grammar roles of function words (corpus tagset), in plain English and Turkish grammar terms. */
export const ROLE: Record<string, [string, string]> = {
  N: ['noun', 'isim'], PN: ['proper noun', 'özel isim'], ADJ: ['adjective', 'sıfat'], V: ['verb', 'fiil'], IMPN: ['verbal noun (command)', 'emir ismi'],
  PRON: ['pronoun', 'zamir'], DEM: ['pointing word (this, that)', 'işaret ismi (bu, şu)'], REL: ['relative word (who, which, what)', 'ilgi zamiri (ki o, olan)'],
  T: ['time word', 'zaman zarfı'], LOC: ['place word', 'yer zarfı'], P: ['preposition', 'harf-i cer (edat)'], CONJ: ['and-word (conjunction)', 'bağlaç'],
  SUB: ['that (subordinating)', 'masdar edatı (ki, -mesi)'], ACC: ['inna-type particle', 'inne ve kardeşleri'], NEG: ['negation (not, no)', 'olumsuzluk edatı'],
  COND: ['condition (if, whoever)', 'şart edatı (eğer)'], INTG: ['question word', 'soru edatı'], RES: ['restriction (only)', 'sınırlama edatı (ancak)'],
  EXP: ['exception (except)', 'istisna edatı (-den başka)'], CERT: ['certainty (indeed)', 'kesinlik edatı (muhakkak)'], PREV: ['preventive particle', 'engelleyici edat'],
  SUP: ['extra particle (emphasis)', 'zait edat (pekiştirme)'], PRO: ['prohibition (do not)', 'yasaklama edatı (yapma)'], VOC: ['calling (O …!)', 'nida edatı (ey)'],
  FUT: ['future (will)', 'gelecek edatı'], AMD: ['correction (but rather)', 'istidrak edatı (fakat)'], ANS: ['answer word', 'cevap edatı'], INC: ['beginning particle', 'başlangıç edatı'],
  EMPH: ['emphasis', 'pekiştirme'], INT: ['interpretation (that is)', 'tefsir edatı'], CAUS: ['cause (so that)', 'sebep edatı'], CIRC: ['circumstance (while)', 'hal edatı'],
  COM: ['together with', 'beraberlik'], EQ: ['equalization (whether)', 'eşitlik edatı'], EXH: ['urging (why not)', 'teşvik edatı'], EXL: ['explanation', 'açıklama'],
  REM: ['resumption (then, so)', 'isti\'naf'], RET: ['retraction (rather)', 'idrab (bilakis)'], RSLT: ['result (then)', 'sonuç'], SUR: ['surprise (behold)', 'şaşırma (bir de baktı ki)'], DET: ['the', 'belirlilik'],
};
/** Who is acting in a verb, and when: from the corpus features of that exact word (e.g. 'IMPF|1S|0' → "I · present"). */
const PERS: Record<string, [string, string]> = { '1S': ['I', 'ben'], '1P': ['we', 'biz'], '2MS': ['you (masculine)', 'sen (eril)'], '2FS': ['you (feminine)', 'sen (dişil)'], '2D': ['you two', 'siz ikiniz'], '2MD': ['you two', 'siz ikiniz'], '2MP': ['you (all)', 'siz'], '2FP': ['you (feminine plural)', 'siz (dişil)'], '3MS': ['he / it', 'o (eril)'], '3FS': ['she / it', 'o (dişil)'], '3MD': ['they two', 'o ikisi'], '3FD': ['they two', 'o ikisi'], '3D': ['they two', 'o ikisi'], '3MP': ['they', 'onlar'], '3FP': ['they (feminine)', 'onlar (dişil)'] };
const ASP: Record<string, [string, string]> = { PERF: ['past form', 'geçmiş zaman'], IMPF: ['present / future', 'şimdiki-geniş zaman'], IMPV: ['command', 'emir'] };
/** The persons that are asked: "who is doing it?" */
export const WHO = ['3MS', '3FS', '3MP', '2MS', '2MP', '1P', '1S'];
const WHO_L: Record<string, [string, string]> = { '3MS': ['he / it', 'o'], '3FS': ['she / it', 'o (kadın, dişil)'], '3MP': ['they', 'onlar'], '2MS': ['you (one person)', 'sen'], '2MP': ['you (all of you)', 'siz'], '1P': ['we', 'biz'], '1S': ['I', 'ben'] };
export const whoLabel = (per: string) => WHO_L[per][lang() === 'tr' ? 1 : 0];
export function grammarLabel(tag: string | undefined) {
  if (!tag || !tag.includes('|')) return '';
  const [asp, per, pass] = tag.split('|'), L = lang() === 'tr' ? 1 : 0;
  return [ASP[asp]?.[L], PERS[per]?.[L], pass === '1' ? (L ? 'edilgen' : 'passive') : ''].filter(Boolean).join(', ');
}
export const roleOf = (x: Item) => (x.id.includes('#') ? x.id.slice(x.id.indexOf('#') + 1) : x.pos);
export const roleLabel = (x: Item) => { const r = ROLE[roleOf(x)]; return r ? (lang() === 'tr' ? r[1] : r[0]) : x.pos; };
/** The meaning a word is taught with (reviewed core meaning, see scripts/data/core.mjs). */
export const meaning = (x: Item) => (x.c ? pick(x.c.tr, x.c.en) : pick(x.gl?.tr, x.gl?.en));
