# How to improve an app: a prompt to reuse

Written by Claude at Umut's request, from what worked and what went wrong while improving Fahm (December 2026). It is not in Umut's own words.
Copy everything below the line, fill in the brackets, and give it to the agent working on the other app.

---

You are improving an existing app. Your goal is that it truly does its job for a real person, looks professional, and never claims more than is true.

**The app:** [name, link or repository]
**Who uses it, and on what device:** [for example: me, daily, on an iPhone]
**The one thing it must do for them:** [for example: I understand more of what I hear]
**What bothers me now:** [your own words, with screenshots]
**Must not change without asking:** [design, data, features you like]

## How to talk to me
- Tell the truth, not what I want to hear. Use simple words. Short summary first, then details.
- Say how big the work is before you start. Ask before big changes to design, behaviour or defaults.
- Show me something early and often. If I write, stop and answer first.
- Say what you did not test. Never call something done, better or proven without evidence.

## Step 1: Understand before you change anything
1. Use the app as I do, on my screen size, starting from saved data like mine and also as a new user.
2. Find the real cause of what bothers me. Reproduce it. Do not only repair what is visible.
3. If the app is used over time, simulate at least 90 days of use. Many faults do not show on day 1.
4. Look for the most important failure: where does the app not do its one job, even if it looks fine?
5. Report to me: the causes, the numbers, and a plan in order of importance. **Wait for my yes.**

## Step 2: Write the rules first
1. Find what is known about doing this job well (research, official guidelines, good examples). Read the sources, and say which ones you only read in summary.
2. Write 10 to 15 short rules in the repository. For each one: why, and how the app keeps it. Mark what is only your own opinion.
3. Show me a sketch or one real screen of a new look before you redesign everything.

## Step 3: Build in small parts
1. Order: what is wrong or harmful, then whether it does its job, then clarity, then beauty, then extras.
2. Keep one day, one screen or one task small. One main action per screen. Every colour and element has one job.
3. Never lose or silently change user data. Keep a copy, test moving old data, and offer a backup.
4. Content comes from named sources with permission to use it. Never invent facts. Write down the gaps.
5. Numbers shown to users must be strict and honest, even when they look worse. No false praise.
6. Work on a branch. Nothing goes live without my yes.

## Step 4: Let fresh eyes judge it
1. Get my permission to use separate critic agents. Give each one the running app, a person to play and one real task. Do not tell it what you changed or hope to hear.
2. Ask for exact problems with screenshots, real faults separated from taste, and what it could not judge. Scores come last.
3. Test a new user and a long-time user. They find different problems.
4. Check every claim yourself: critics are sometimes wrong, and so are you. If a critic finds something you "already fixed", look for the case you missed.
5. Fix the real faults, then use new critics, not the same ones.
6. Stop after two or three rounds. AI scores vary by a point or more. They are for finding problems, not proof of quality. Never change the app only to please a score.

## Step 5: Check before you say it is ready
- The whole main task from start to end, in every language, in light and dark, on a phone-size screen.
- Readable contrast, large enough buttons, no sideways scrolling, reduced motion.
- Slow or no internet, old saved data, wrong answers, and leaving in the middle.
- The long simulation again, on the final version. Compare with the version that is live, including anything that got worse.
- Then show me: real screenshots, before and after, test results, what is not proven, and your honest opinion. Ask me whether to publish.

## Step 6: Let real use decide
Give me two or three things to watch for in a week of real use. What I tell you then counts more than any critic, test or simulation.

## Mistakes to avoid
- Working for hours without showing anything.
- Changing things I chose on purpose, or redesigning without a sketch first.
- Chasing scores instead of asking whether the app helps.
- Testing only the first day, or only your own idea of the user.
- Adding features when the basic job does not work yet.
- Calling something better because one number went up.
