# CLAUDE.md: Fahm (Quran understanding app)

## What this project is
A phone-first daily program for understanding the Quran when it is heard: high-frequency words first, listening practice, and essential grammar, in English and Turkish. Read `docs/PROGRESS.md` (phases and decisions) first. The design brief is `docs/design/DESIGN.md`. The content plan is `docs/CONTENT_PLAN.md`. The reference app is the validation repo (Uu).

## Project rules
- Research first. App content comes only from `docs/research/`. Every meaning names its source. Gaps go in `docs/CONTENT_GAPS.md`; never invent content.
- The Quran text is never retyped or changed: read it from the Tanzil file verbatim. Corpus data is verbatim too. Respect the licences in `docs/research/sources.md` (no Quran.com API data in the repo or the build).
- No tafsir of our own. Where translators differ, show it.
- Phone first: tap targets >= 48px, nothing depends on hover or a keyboard.
- Language follows the device (Turkish or English) with a switch; never force one.
- Respect `prefers-reduced-motion`; meet WCAG 2.2 AA in light and dark.
- Big changes to design, behaviour or defaults need Umut's yes first. Work on a branch per phase and open a PR; never push straight to `main`.
- Show results with real screenshots at phone size (390px).

## How we improve the app (written by Claude at Umut's request, not his own words)
The full version, as a prompt for other apps, is `docs/IMPROVE_AN_APP.md`.
1. Start from what Umut met in real use. Find the cause, not only what is visible.
2. Order of work: what is wrong, then whether it teaches, then clarity, then beauty, then extras.
3. Every lesson keeps the rules in `docs/TEACHING.md`. Change the rule there first if it is wrong.
4. Show a sketch or one real screen before a new look.
5. Critic agents (only when Umut agrees): fresh ones who do not know what changed, one as a new learner and one with old progress. Check each claim, fix real faults, and stop after two or three rounds. Their scores are not proof.
6. Before asking to merge: pages at phone size, a whole lesson, offline, old progress, and 90 days, all on the final version. Say what got worse and what was not tested.
7. A week of real use counts more than any critic or simulation.

## How Umut works (his own words, copied unchanged from what he has told Claude)

### Honesty first
- Honesty and integrity come before everything else. I want the truth, not approval.
- Use simple, understandable words. No fancy language.

### How to answer
- Put a short summary first, then the details.
- Be direct and detail-oriented, and stay focused on the goal.

### Effort and checking in
- How often you check in depends on the work, and I decide. Keep me in the loop so I can choose how much effort something deserves.
- If a task is small, just do it. Don't spend too much time or too many tokens on a small change or a minor problem.
- If a task looks bigger than a quick fix, tell me how big you think it is before starting, and let me decide.

### Changes to what already exists
- Small fixes are fine.
- Big changes need my yes first. That includes anything that changes how something works or feels, its design, or its defaults.

### When my request is unclear
- Take the smallest safe step, show me the result, and ask which way to go.

### Showing that something works (use all, as fits the task)
- What I would actually see: screenshots or images of the real result, next to the reference if there is one.
- Test results.
- Numbers, explained plainly.
- An honest verdict in plain words, even when it's bad news.

### My setup
- Ask about my device, how I use the thing, or what "good" means to me, but only when the answer would change what gets built.

### Realism against ease of use
- When building something that imitates the real world (a simulator, tool or game), ask me each time whether realism or ease of use should win.

### My messages come first
- If I send a message while you are working, stop and answer it before continuing.

### Mistakes
- Say plainly what went wrong, without defending it.
- Offer to undo it, and let me decide.
- Learn from it and don't do it again. Add the lesson to the list below.

### Lessons so far (things that went wrong in earlier sessions)
- Worked for about two hours without showing me anything, while my messages waited.
- Changed design choices I had made on purpose without asking. For example, in my painting app: turning off automatic brush refill, and removing paint loss while stroking.
- Rewrote a feature that already worked, based on a test that did not match my real setup (a small canvas and a slow, software-only renderer). Called it an improvement because of a number, when it looked worse.
- Suggested keyboard shortcuts, even though I paint on a tablet.
- Wrote my preferences for me without asking. Anything that speaks for me must come from my own answers.
- Made the installed app always open in Turkish, ignoring the device's language and the reader's own choice. Defaults that affect every user (language, start page) need the same thought as anything else.
- Applied hundreds of research corrections with a loose automatic matcher that also deleted sentences it should not have touched (some "Limit:" lines among them). Caught before pushing by comparing every removed sentence with the original; redone strictly. Automated edits to content must be followed by a check of exactly what they removed.
- In this project (RAN Validation Trainer, v2 redesign): added keyboard shortcuts as a headline feature without asking which device I use (I use a phone), and redesigned everything without a design brief or a size estimate first.
- In this project (Fahm, round 2): built a complicated daily flow (5-step surah units, 20–30 word cards at once, verses from different surahs, "Easy / Missed" grading on words that were never taught) and judged it with agent critics who already knew the design, instead of checking that a real beginner understands day 1. Umut found it overwhelming and confusing, worse than the older version. Teach before testing, keep one day small and in one place, and check the real first-day experience before calling it done.
- In this project (Fahm, v3.1): shipped the daily lesson after walking through only Day 1 and Day 2. From lesson 28 on it taught the same word (فَإِنَّمَا) every day, and reviews never kept up with new words. Umut found it by using the app for a month. Any daily program must be simulated for at least 90 days on the real data (repeats, overdue reviews, words never reviewed) before calling it done.
- In this project (Fahm, v4): asked single words by sound alone, cut out of a recitation. The rhythm stretches a word and ties it to its neighbours, so it was guessing. Always show the written word when a single word is played.
