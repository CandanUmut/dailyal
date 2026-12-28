// Short meanings of the attached parts (prefixes) and the pronouns, [English, Turkish]. Functions: Quranic Arabic Corpus tagset and
// paradigm; plain meanings checked against how Açık Kuran renders words that carry the part (same table as before in cardview.ts).
export const PART_MEANING = {
  // The source writes only "zaman"; in Turkish the verb carries the rest ("geldiği zaman"), added in brackets.
  'l:<i*aA#T': ['when', 'zaman (-dığı zaman)'],
  // لَمْ: the source writes its meaning inside the verb after it ("doğurmadı"), so the word itself has no gloss of its own.
  'l:lam#NEG': ['did not', '-medi, -madı'],
  // Negation: Turkish puts it in the verb (-mez, -medi, -me), so the source has no gloss of its own for most places. Endings, not a meaning of ours:
  // build-data.mjs checks them against the Turkish translations of the verses with لَا / مَا / لَن before a verb.
  'l:laA#NEG': ['not, no', '-mez, değil, yok'], 'l:laA#PRO': ['do not!', '-me! (yapma)'], 'l:maA#NEG': ['not', '-medi, değil, yok'], 'l:lan#NEG': ['never, will not', 'asla, -meyecek'],
  'l:hal#INTG': ['is …? do …? (asks)', 'mi?'], 'l:<ilaY`#P': ['to, towards', '-e, -e doğru'], 'l:<iy~aA#PRON': ['only, alone (with an ending: إِيَّاكَ only you)', 'yalnız, ancak (ekiyle: إِيَّاكَ yalnız sen)'],
  'l:maA#PREV': ['only (in إِنَّمَا)', 'ancak (إِنَّمَا içinde)'],
  'p:wa': ['and', 've'], 'p:fa': ['so, then', 'böylece, sonra'], 'p:al': ['the', 'o bilinen (belirlilik)'], 'p:bi': ['with, by, in', 'ile, -de, -e'],
  'p:la': ['for, to', 'için, -e'], 'p:ka': ['like, as', 'gibi'], 'p:a': ['asks a question', 'soru: … mı?'], 'p:sa': ['will (soon)', '-ecek'],
  'p:ya': ['O! (calling)', 'ey! (çağırma)'], 'p:ha': ['O! (with ayyuhā)', 'ey! (ayyuhā ile)'], 'p:ta': ['by (in an oath)', 'andolsun (yemin)'],
  'pr:1S': ['I, me, my', 'ben, beni, benim'], 'pr:1P': ['we, us, our', 'biz, bizi, bizim'], 'pr:2MS': ['you, your (one man)', 'sen, seni, senin (erkek)'], 'pr:2FS': ['you, your (one woman)', 'sen, seni, senin (kadın)'],
  'pr:2D': ['you two', 'siz ikiniz'], 'pr:2MP': ['you all, your', 'siz, sizi, sizin'], 'pr:2FP': ['you all (women)', 'siz (kadınlar)'], 'pr:3MS': ['he, him, his', 'o, onu, onun (erkek)'],
  'pr:3FS': ['she, her, it', 'o, onu, onun (dişil)'], 'pr:3D': ['those two, them both', 'o ikisi'], 'pr:3MP': ['they, them, their', 'onlar, onları, onların'], 'pr:3FP': ['they, them (women)', 'onlar (kadınlar)'],
};
