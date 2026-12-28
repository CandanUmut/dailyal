# Progress and decisions

## Phases

| Phase | What | Status |
|---|---|---|
| 0 | Design brief, content plan, sources and licence check, phone mockup | **Done, waiting for Umut's review** (draft PR) |
| Plan | `docs/PLAN.md`, reviewed by the critic (`docs/reviews/plan-review.md`) | **Done**; review decisions in PLAN §5b |
| R0 | Learning-method sources (`docs/research/learning.md`) | **Done**; PLAN §2 rewritten from it. Two behaviour changes are waiting for Umut (see below) |
| 1 | Foundation: data pipeline, app (Today, Placement, Words, Listen, Surahs, Library), EN/TR, offline, tests | **Built, tests pass**; waiting for the full Açık Kuran download, then the Phase 1 critic review |
| 1.1 | Fixes from the Phase 1 review (`docs/reviews/phase-1.md`; decisions in PLAN §5c) | **Done**, tests pass |
| 2 | Ear and parts (`docs/reviews/phase-2.md`) | **Done** |
| 2.1 | Fixes from the Phase 2 review (PLAN §5d) | **Done**, tests pass |
| 3.1 | Fixes from the Phase 3 review (PLAN §5e) | **Done**, tests pass |
| 3 | Listening ladder: passages of 2–4 verses and whole short surahs from your surahs, text off first, questions (what was said, who does it), self-report, then the text; narrow listening at 1, 3, 7, 14 days; results per passage; Today shows due passages | **Done** (`docs/reviews/phase-3.md`) |
| 4 (sourced part) | Sections from Tanzil metadata in the reader (with known share) and as passage boundaries in the ladder; grammar-only person cues per verse ("we · you"); search (Arabic, meanings, surahs, 2:255); long surahs load 40 verses at a time. The topic/context cards wait for a source (G11) | **Done** (`docs/reviews/phase-4.md`) |
| 4.1 | Fixes from the Phase 4 review (PLAN §5f) | **Done**, tests pass |
| 5–6 (part) | Offline audio on request: Settings saves the recitation of My surahs (tested: 55 of 55 verses saved); the service worker serves saved audio first. Search, My surahs, backup were already in place | **Done** |
| R2 | Round 2: word sheet, surah-unit path, four tabs; review fixes (PLAN §5g) | **Done**, tests pass |
| v4 | Remember first: new memory engine, new daily study, single words by ear, new verses, reviewed core meanings, new look (PLAN §5j, `design/DESIGN-v4.md`) | **Built**, tests pass; draft PR #6 |

Each phase ends with phone-size screenshots, test results and a PR.

## Decisions log

- **2026-11-20**: Umut asked for a daily Quran-understanding program, built like the validation app (Uu).
- **2026-11-20**: Umut: meanings in **English and Turkish**, switchable (the language follows the device by default).
- **2026-11-20**: Umut: reads Arabic **fluently**, so no transliteration. *(Changed 2026-12-28, see below.)*
- **2026-11-20**: Umut: Listen practice ordered **by word frequency**: verses are picked because you now know their words.
- **2026-11-20**: Umut: **Phase 0 first**.
- **2026-11-20**: Found: the Quran.com / Quran Foundation terms forbid bundling their word-by-word data, audio or timing into an app or a public repo (`docs/research/sources.md`). Options A / B / C are in `docs/design/DESIGN.md` §9, for Umut to choose.
- **2026-11-20**: Found: the Quranic Arabic Corpus forbids changed copies. The app will use the original v0.4 file, not the GitHub fork used for the first estimate.
- **2026-11-20**: Umut: no income from the app, so use the most trusted free sources. Chosen: Quranic Arabic Corpus English glosses (GPL), Saheeh International and Diyanet İşleri via Tanzil (non-commercial allowed), Turkish word meanings live from Quran.com (their terms still forbid bundling, even for free apps).
- **2026-11-20**: Umut: use Açık Kuran (open source, has APIs); open the branch; plan the whole app with a critic; work phase by phase, with a critic using the app after each phase; work until usage runs out and continue on a schedule. Done: Açık Kuran key saved as a network secret (never in the repo); `main` created; draft PR #1; a scheduled task continues the work every 5 hours.
- **2026-11-20**: Unchanged Quranic Arabic Corpus v0.4 file found (checksum matches its repository's Git LFS record), so no e-mail was needed.
- **2026-11-20**: Tanzil and the corpus align word for word in all 6,236 verses once 4 known two-token joins (بَعْدَ مَا, إِلْ يَاسِينَ) are handled. The Basmala is stored per surah, because 95 and 97 spell it بِّسْمِ.
- **2026-11-20**: R0 found that growing review gaps do not beat equal gaps in the long term. The doubling is kept only as a design choice (fewer misses while learning), and is now labelled that way.
- **Waiting for Umut** (these would change how the app behaves): (1) in Listen, hear the verse once **without** the text before seeing it (predict, then check); (2) switch reciters on later re-listens, to vary the conditions.
- **2026-11-21**: Correction. On 2026-11-21 I reported the Turkish card meanings as fixed after Phase 1.1. The Phase 2 critic showed they were only partly fixed. Now improved (144 of 156 top verbs are plain), still not perfect (G17).
- **2026-11-21**: Correction. The figure "144 of 156 verbs plain" (PLAN §5d) measured only the shape of the gloss. A Turkish reading of a sample by the Phase 3 critic found 16/30 verbs and 12/30 nouns dictionary-like. PLAN now says so.
- **Waiting for Umut**: G17, Turkish word meanings. Açık Kuran gives meanings per place, not dictionary entries, and no open Turkish Quran dictionary has been found. Options: (A) keep choosing from Açık Kuran's per-place meanings (as now); (B) Claude writes Turkish dictionary meanings for the top ~1,000 items from the sourced English corpus gloss + Açık Kuran's root meaning, labelled "Fahm çevirisi", each checked by a second agent, for Umut to review; (C) keep looking for a source.
- **2026-11-21**: Açık Kuran download complete: all 77,429 words in all 6,236 verses, 1,641 roots, five translations. Word counts agree with the corpus and Tanzil in every verse (0 alignment problems). 4,812 of 4,941 items now have a meaning.
- **2026-11-21**: Umut merged PR #1. The Pages deploy failed: "Branch main is not allowed to deploy to github-pages due to environment protection rules". Cause (Claude's mistake): the work branch was pushed before `main` existed, so GitHub made it the default branch, and the Pages environment only allows the default branch. Fix needs two settings changes by Umut (default branch → `main`; Environments → github-pages → allow `main`).
- **2026-11-21**: Umut's answers: default Turkish translation **Elmalılı (sadeleştirilmiş)**; single-verse Listen **plays once without the text first**; reciter: "m asif is good", read as **Mishary Alafasy, no rotation** (to confirm); introductions: Umut asked why they are needed (answer pending in the round-2 brief); word meanings: **find a reliable source, do not write our own** (G17 stays open; Tarteel QUL and the corpus dictionary are being checked).
- **2026-11-21**: The scheduled task was stopped at Umut's request. New rule: schedule a one-shot continuation only if usage runs out before the work is done.
- **2026-11-21**: Umut: "start the next phase … do what really could make impact … the direction is fine … I didn't ask for numerical miracle, just the word selection and meanings." The GitHub Pages settings were fixed by Umut; the site deploys from `main` (https://candanumut.github.io/dailyal/).
- **2026-11-21**: Umut tried round 2 and found it overwhelming and confusing (see CLAUDE.md lessons). He asked for the proposed v3: one short lesson a day in one surah, teach before testing, no self-grading. Built (PLAN §5h); Day 1 and Day 2 walked through on a 390 px phone screen before the PR.
- **2026-11-21**: Umut: "we need a middle way" and "things are hidden". He chose 4 surah words + 2 frequent words a day. Built (PLAN §5i), with Discover and Words tiles. Day 1 and Day 2 walked through at 390 px.
- **2026-12-28**: Umut, after about a month of daily use: the same word comes every day, most words are forgotten after a few days, the words are not frequent enough, and surahs shown as about 50% known are still not understood. Found: from lesson 28 a frequent-word slot was stuck on فَإِنَّمَا (79:13), because it was picked for its second dictionary form (مَا) but only the first (إِنَّ) was marked. Fixed, with a 120-day test on the real data (`test/lesson.test.mjs`). The same fix stops a word that comes twice in one verse from being taught twice (إِيَّاكَ, لَمْ, مَا).
- **2026-12-28**: Two critics scored the app (`docs/reviews/after-one-month.md`). They found a second serious bug: the lesson page went blank for good on days when all new words came from outside the surah. Fixed, with a 90-lesson browser check (`scripts/e2e-days.mjs`). **Waiting for Umut**: steps A–D in that review (reviews first, more frequent words, understanding by ear, polish).
- **2026-12-28**: Umut (after a month of use): the same word every day, words forgotten after a few days, words not frequent enough, "50%" shown but little understood. He said yes to the suggested changes "and more", a new design, no loss of progress, and at least 7 in every critic score.
- **2026-12-28**: Lesson: the first rule for slowing new words looked right on paper, and I had written "about 17 days to catch up" on screen from a guess. The simulation showed the pile never shrank. Numbers shown to the user must come from a simulation or a measurement.
- **2026-12-28**: Umut: a single word is never asked by sound alone; Arabic, pronunciation and sound stand together, because that is easier to memorise. Pronunciations are Açık Kuran's, copied as given (`data/acikkuran/say.json`, packed by `scripts/data/pack-say.mjs` from the word files of `hamzasahin/quran-reflections`, 77,429 words, all matching). They can be hidden in Settings.
- **2026-12-28**: Umut: different exercises like Duolingo, not one type of teaching. Added: match pairs, fill the gap (whole verse with its translation), "which word do you hear?" (always four written words), meanings in place (short studied verses). No more than two questions of the same look in a row where another way of asking exists. Matching and hearing never count as remembering. No hearts, streaks or points. Lesson learned: matching first took time away from reviews and cost about one remembered word in six for a learner with a backlog (121 against 146, 120 simulated days, one lesson a day, 3 runs); now such a lesson is half a minute longer instead (152 against 144, 4 runs).
- **2026-12-28**: A critic did the first lesson with the new exercises: 5 / 5 / 6 / 4 (exercises, learning, professionalism, sharing). Umut: that is a fail, fix it and go further, by guidelines for good teaching. Added `docs/TEACHING.md` (13 rules) and rebuilt the first lesson on them. Lesson learned: names must not count in "main words remembered" (Al-Baqarah showed 10% on day 1); found by looking at every page after the change, not only at the lesson.
