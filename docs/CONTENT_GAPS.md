# Content gaps

Things that are not verified yet. Nothing here goes into the app until it is closed.

| # | Gap | What closes it |
|---|---|---|
| G1 | ~~Word meanings source~~ **Closed 2026-11-20**: English from the Quranic Arabic Corpus (GPL); Turkish live from Quran.com; verse translations from Tanzil (Saheeh Intl., Diyanet) | — |
| G2 | ~~Original corpus file~~ **Closed**: unchanged copy found and its checksum verified (`research/sources.md`) | — |
| G3 | ~~Frequency on the fork~~ **Closed**: recomputed on the original (`research/frequency.md`) | — |
| G4 | ~~Translation licences~~ **Closed**: Tanzil non-commercial use, which fits this app | — |
| G5 | everyayah.com audio terms | Find the terms, or ask them |
| G6 | KFGQPC Uthmanic Hafs font licence | Read the font's licence text |
| G7 | Grammar lesson sources | Choose and read them (Wright's grammar is the candidate) |
| G8 | Pronoun display forms in `scripts/data/morph.mjs` (PRONOUN_FORM) are the standard paradigm, written from knowledge | Check against Wright, *Grammar of the Arabic Language*, vol. 1 (pronouns), and cite the section |
| G9 | Açık Kuran data licence: only the repository's CC BY-NC-SA badge | Ask Açık Kuran, or accept it as is (Umut: non-commercial, go ahead) |
| G10 | Word audio and word timing inside verse audio (no open source found; Quran.com's terms forbid bundling) | Find an open source, or do our own alignment later |
| G11 | A source for passage themes and context, beyond the metadata | Find one before Phase 4 |
| G12 | Which Diyanet edition is Açık Kuran's author 11 | Ask Açık Kuran, or compare with the published editions |
| G13 | Who wrote Açık Kuran's word meanings, and how they were checked | Ask Açık Kuran |
| G14 | ~~Learning-method citations~~ **Closed**: checked in `research/learning.md` | — |
| G15 | Short meanings of prefixes and pronouns, and of لَمْ ("did not", "-medi, -madı"), in `scripts/data/parts.mjs` are written from knowledge. Turkish dictionary forms (`data/review/tr-forms.txt`: "fayda vermez" → "fayda vermek") change only the ending | Check against how Açık Kuran renders words that carry them, and against the corpus tagset; write `docs/research/particles.md` |
| G16 | No study found on teaching Arabic roots to adult learners (does it speed vocabulary growth?) | Keep watching; measure in our own data |
| G17 | Turkish (and English) dictionary-style meaning per lemma. Açık Kuran gives meanings per place; we pick base-form places, but a real dictionary entry would be better | Find an open Turkish Quran dictionary, or have meanings checked by a person |
| G18 | Lesson intro sentences (`src/pages/library/role/`, pronouns, how-it-works) are plain descriptions written from general knowledge | Check against a cited grammar (G7) |
| G19 | Provenance of the Turkish word-by-word meanings: 89% of Açık Kuran's Turkish word meanings are identical to Tarteel QUL resource #99 ("Turkish wbw translation"), whose author and licence are unknown. The CC BY-NC-SA badge may not cover them | Umut decides: credit as "based on the Quran.com/QUL Turkish word-by-word", ask Açık Kuran, or ask QUL (`research/qul-and-dictionaries.md`) |
| G20 | No open, reliable Turkish dictionary-form (lemma) meanings found. QUL has none; the reviewed GitHub version of #99 has no licence; Açık Kuran root "diffs" are examples in context | Keep looking; ask Açık Kuran; English verb meanings possible from the corpus dictionary (scrape needs Umut's yes) |
| G21 | Turkish place meanings reviewed only for Al-Fatiha and surahs 93–114 (4 errors, 27 empty in 714 words); the rest of the Quran is not reviewed | Extend the review surah by surah as units grow; 13 'unsure' cases need a second opinion |
| G22 | The corpus gives عِظَٰمًا "bones" (79:11 and others) the dictionary form عَظِيم "great", so the word sheet shows them as the same word | Corpus data stays verbatim; decide whether to hide such mixed places in the app, with a source for each |
| G23 | Açık Kuran's Turkish writes the negation inside the next word (لَا يُحِبُّ: "sevmez" under the verb). The build finds about 2,400 such places by a rule and never teaches or asks those words in Turkish there; the negation word shows "(olumsuz)". The rule also skips a few harmless places | Check the list by a person |
| G24 | About 110 Turkish meanings of rarer words (surahs 80–114) were turned from a verse form ("vesvesecinin") into a base form ("vesveseci"). Each stem stands in the sources; the choice of form was made by Claude, not by a Turkish or Arabic teacher | Have the list `data/review/tr-dict.txt` read by a person |
| G25 | Two odd spellings in Açık Kuran's English pronunciations: "bi-is'mi" (4 places, said *bismi*) and "l-bari" for ٱلْبَرّ "the land" (12 places, said *l-barri*). They are copied as given, because Umut asked for Açık Kuran's text and none of our own | Tell Açık Kuran; change here only when the source changes |
| G26 | Sahih International writes "Merciful" both for ٱلرَّحْمَٰن and ٱلرَّحِيم, the word-by-word meaning is "Most Gracious" and "Most Merciful". The app now says so where both are on the screen | A teacher could say how to explain the difference; we do not explain it ourselves |
