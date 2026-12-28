# Design v4: the blue tablet

Umut asked (2026-12-28) for a new design and the best app possible for this study. This replaces the look in `DESIGN.md` and `DESIGN-v2.md`; their rules on voice, phone use and what the app must never look like still hold.

## Where the look comes from
The old Quran leaves written on indigo-dyed parchment: deep blue, ivory letters, a little gold. One idea is taken from them: **what you study now sits on a blue tablet**. Everything else on the page is quiet.

## Rules
- The tablet (`.tablet`, `.hero`) holds only the subject of the moment: a word, a verse, the play button of a listening question, or today's plan. One on a screen.
- Quran text is always in full ink (or ivory on the tablet). It is never coloured, animated or cut in the middle of a word. Only the line **under** a word changes: thick gold = the word in question or the word being recited; solid = remembered; dotted = still learning.
- Gold means "start / now". Green only means "right" or "remembered". Red-brown only means "missed". Nothing depends on colour alone (✓, words, line style).
- No streaks, confetti, badges, mosque pictures or ornaments.
- One main button on a screen, at the bottom, where the thumb is. Tap targets are 48px or more (words in a verse at least 40px wide).
- Fonts: Amiri Quran (Quran text), Amiri (single words), Literata (headings, meanings), Atkinson Hyperlegible Next (everything else).
- Light and dark follow the phone. Colours: `src/styles/palettes.mjs`, checked for WCAG AA by `scripts/contrast.mjs`.
- Movement: a short fade between cards, off when the phone asks for reduced motion.
