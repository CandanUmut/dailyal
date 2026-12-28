// End-to-end check on a phone-sized screen (390x844), light and dark, English and Turkish.
// Run `npm run build` first. Usage: node scripts/e2e.mjs [screenshot dir] [pages|flows]
// Fails on any page error, console error, sideways overflow, or tap target under 48px; goes through a whole study,
// leaves and comes back, extra practice, placement, and backup/restore by tapping.
let knew = 0;
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const OUT = process.argv[2] || 'e2e-shots';
mkdirSync(OUT, { recursive: true });
const PORT = Number(process.env.PORT || 4339), ROOT = `http://localhost:${PORT}/dailyal/`;
const server = spawn('npx', ['astro', 'preview', '--port', String(PORT)], { stdio: 'ignore', detached: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
for (let i = 0; i < 60; i++) { try { if ((await fetch(ROOT)).ok) break; } catch { /* not up yet */ } await wait(250); }

const errors = [];
const browser = await chromium.launch();
async function page(scheme, locale) {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 }, colorScheme: scheme, deviceScaleFactor: 2, hasTouch: true, isMobile: true, locale, serviceWorkers: 'block' });
  p.setDefaultTimeout(8000);
  p.on('pageerror', (e) => errors.push(`${scheme} ${p.url()}: ${e.message}`));
  p.on('console', (m) => { if (m.type() === 'error' && !/everyayah|Failed to load resource/.test(m.text())) errors.push(`${scheme} ${p.url()} console: ${m.text()}`); });
  await p.route('https://everyayah.com/**', (r) => r.abort()); // no audio in tests
  return p;
}
async function checkPage(p, scheme, name) {
  await p.waitForTimeout(500);
  const over = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  if (over > 0) errors.push(`${scheme} ${name}: page scrolls sideways by ${over}px`);
  const small = await p.evaluate(() => [...document.querySelectorAll('main a, main button, nav a, main select, main label.btn')].filter((e) => {
    const b = e.getBoundingClientRect(), st = getComputedStyle(e);
    // Links inside running text are exempt (WCAG 2.5.8); everything you aim at must be 48px high, words in a verse 40px wide.
    return b.width && !(e.tagName === 'A' && st.display === 'inline') && (b.height < 47.5 || b.width < (e.classList.contains('w') ? 39 : 47.5));
  }).map((e) => `${e.tagName}.${e.className} "${e.textContent.trim().slice(0, 20)}" ${Math.round(e.getBoundingClientRect().width)}x${Math.round(e.getBoundingClientRect().height)}`));
  if (small.length) errors.push(`${scheme} ${name}: tap targets under 48px: ${small.slice(0, 5).join(' | ')}`);
}

const seed = readFileSync(new URL('../test/v3-day37.json', import.meta.url), 'utf8');
const load = (p, s) => p.evaluate((x) => { localStorage.clear(); if (x) localStorage.setItem('fahm-v1', x); }, s);
const get = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('fahm-v1')));
const must = (ok, what) => { if (!ok) errors.push(what); };

const routes = ['', 'words/', 'words/?id=l%3Arab~', 'words/?id=pr%3A3MP', 'surahs/', 'surahs/read/?n=112', 'surahs/read/?n=2&v=255', 'library/', 'library/roots/', 'library/roots/?r=rHm', 'library/pronouns/', 'library/how/', 'library/role/?r=NEG', 'search/?q=rahman', 'settings/', 'you/', 'about/', 'place/', 'lesson/', 'lesson/?m=verses'];
async function sweep(scheme, locale) {
  const p = await page(scheme, locale); await p.goto(ROOT + 'about/'); await load(p, seed);
  for (const r of routes) {
    await p.goto(ROOT + r); await checkPage(p, scheme, r || 'today');
    await p.screenshot({ path: `${OUT}/${scheme}-${(r || 'today').replace(/[/?=%:~&]+/g, '_').replace(/_$/, '')}.png`, fullPage: true });
  }
  await p.close();
}
/** Goes through the session with taps, choosing each answer place in turn (so some are wrong). stop: leave after this many cards. */
async function study(p, name, stop = 999) {
  let n = 0, q = 0; await p.waitForSelector('.cardin');
  for (; n < stop && (await p.getAttribute('#lesson', 'data-card')) !== 'end'; n++) {
    if (n % 6 === 0) await checkPage(p, 'session', `${name} card ${n}`);
    // No audio here, so a listening question turns into a reading one; wait for that change.
    if (await p.$('.earbox [data-a=word]')) { const gone = (ms) => p.waitForSelector('.earbox [data-a=word]', { state: 'detached', timeout: ms }); await gone(1200).catch(() => p.tap('.earbox [data-a=word]').then(() => gone(8000))); }
    if (await p.$('.hear')) { const gone = (ms) => p.waitForSelector('.hear', { state: 'detached', timeout: ms }); await gone(1200).catch(() => p.tap('.hear [data-a=word]').then(() => gone(8000))); }
    if (await p.$('[data-a=ready]')) { await p.tap('[data-a=ready]'); await p.waitForSelector('.opt'); }
    if (await p.$('[data-a=nvread]')) { await p.tap('[data-a=nvread]'); await p.waitForSelector('.opt'); }
    // "I know this word already", once: another word must take its place.
    if (!knew && (await p.$('[data-a=know]'))) { knew = 1; const w = () => p.textContent('.tablet .word'), was = await w(); await p.tap('[data-a=know]'); await p.waitForFunction((x) => document.querySelector('.tablet .word')?.textContent !== x, was); console.log('know:', was, '→', await w()); }
    if (await p.$('[data-a=earskip]')) { await p.tap('[data-a=earskip]'); await p.waitForSelector('[data-a=earskip]', { state: 'detached' }); }
    if (await p.$('[data-a=text]') && (await p.getAttribute('#lesson', 'data-card')) === 'find') { await p.tap('[data-a=text]'); await p.waitForSelector('.tapq, .bank'); }
    // Match pairs: wrong pairs may be tried, the right one stays matched.
    for (let k = 0; k < 60 && (await p.$('.pair[data-s]:not(:disabled)')); k++) { const x = await p.innerHTML('.cardin'); await p.tap(`.pair[data-s=${k % 2 ? 'm' : 'a'}]:not(:disabled) >> nth=${k % 2 ? (k >> 1) % (await p.$$('.pair[data-s=m]:not(:disabled)')).length : 0}`); await p.waitForFunction((y) => document.querySelector('.cardin').innerHTML !== y, x); }
    // Meanings in place, in the order they stand; then check.
    if (await p.$('.bank')) { await checkPage(p, 'session', `${name} puzzle`); let c; while ((c = await p.$('.bank .chip:not(:disabled)'))) { const x = await p.innerHTML('.cardin'); await c.tap(); await p.waitForFunction((y) => document.querySelector('.cardin').innerHTML !== y, x); } await p.tap('[data-a=putok]'); await p.waitForFunction(() => !document.querySelector('.bank')); }
    if (await p.$('[data-a=earsskip]')) { const x = await p.innerHTML('#lesson'); await p.tap('[data-a=earsskip]'); await p.waitForFunction((y) => document.querySelector('#lesson').innerHTML !== y, x); continue; }
    if (await p.$('[data-a=open]')) { await p.tap('[data-a=open]'); await p.waitForSelector('[data-a=open]', { state: 'detached' }); }
    if (await p.$('.opt:not(.pair)')) { await p.tap(`.opt >> nth=${q++ % 5}`); await p.waitForFunction(() => !document.querySelector('.opt')); }
    for (let k = 0; k < 4 && (await p.$('.tapq')); k++) { const x = await p.innerHTML('.cardin'); await p.tap(`.tapq .w >> nth=${q++ % 2}`); await p.waitForFunction((y) => document.querySelector('.cardin').innerHTML !== y, x); }
    const was = await p.innerHTML('.cardin'); await p.tap('[data-a=next]'); await p.waitForFunction((x) => document.querySelector('.cardin').innerHTML !== x, was);
  }
  return n;
}
/** A new learner. */
async function fresh() {
  const p = await page('light', 'en-GB'); await p.goto(ROOT + 'lesson/'); await study(p, 'day 1', 6);
  const at = await p.textContent('.slab'); await p.tap('.x'); await p.waitForSelector('.hero');
  must(/Continue/.test(await p.textContent('.hero')), 'Today does not offer to continue');
  await p.tap('.hero .btn'); await p.waitForSelector('.cardin'); must((await p.textContent('.slab')) === at, 'did not come back to the same card');
  await study(p, 'day 1'); await p.screenshot({ path: `${OUT}/flow-day1-end.png`, fullPage: true });
  const st = await get(p); must(Object.keys(st.w).length === 5 + knew, `day 1 taught ${Object.keys(st.w).length} words, not ${5 + knew}`); must(Object.keys(st.lv).length >= 2, 'day 1: no verses');
  await p.goto(ROOT); await p.waitForSelector('.hero'); must(/lesson is done/.test(await p.textContent('.onedone')) && /Go on/.test(await p.textContent('.hero')), 'Today does not say the lesson is done, or does not offer the second');
  for (const m of ['review', 'phrases', 'verses', 'ear']) { await p.goto(ROOT + 'lesson/?m=' + m); await study(p, m); }
  await p.goto(ROOT + 'place/'); await p.waitForSelector('.opt');
  for (let i = 0; i < 14 && (await p.$('.opt')); i++) { const was = await p.innerHTML('#place'); await p.tap('.opt >> nth=0'); await p.waitForFunction((x) => document.querySelector('#place').innerHTML !== x, was); }
  await p.close();
}
/** Old progress: move it, study, save a backup, restore it, and go back to the old copy. */
async function carry() {
  const p = await page('dark', 'en-GB'), old = JSON.parse(seed); await p.goto(ROOT + 'about/'); await load(p, seed);
  await p.goto(ROOT); await p.waitForSelector('#moved'); let st = await get(p);
  must(Object.keys(st.w).length >= Object.keys(old.met).length - 5, 'words lost in the move'); must(JSON.stringify(st.lv) === JSON.stringify(old.lv), 'verses lost');
  must((await p.evaluate(() => localStorage.getItem('fahm-backup-before-v4'))) === seed, 'the old copy is not exact');
  await p.goto(ROOT + 'lesson/'); await study(p, 'day 38'); await p.screenshot({ path: `${OUT}/flow-day38-end.png`, fullPage: true }); st = await get(p);
  await p.goto(ROOT + 'settings/'); const [d] = await Promise.all([p.waitForEvent('download'), p.tap('#exp')]), f = `${OUT}/backup.json`; await d.saveAs(f);
  await load(p, null); await p.goto(ROOT + 'settings/'); p.on('dialog', (x) => x.accept()); await p.setInputFiles('#imp', f); await p.waitForTimeout(900);
  must(JSON.stringify((await get(p)).w) === JSON.stringify(st.w), 'the backup did not bring everything back');
  await load(p, seed); await p.goto(ROOT); await p.waitForSelector('#moved'); await p.goto(ROOT + 'settings/'); await p.tap('#oldBack'); await p.waitForSelector('.hero');
  must(Object.keys((await get(p)).w).length >= 160, 'going back to the old copy failed');
  await p.close();
}
const PARTS = { pages: () => [sweep('light', 'en-GB'), sweep('dark', 'tr-TR')], flows: () => [fresh(), carry()] }, only = process.argv[3];
await Promise.all((only ? PARTS[only]() : [...PARTS.pages(), ...PARTS.flows()]).map((x) => x.catch((e) => errors.push(String(e.stack).split('\n').slice(0, 7).join('\n')))));
await browser.close(); process.kill(-server.pid);
console.log(errors.length ? `\n${errors.length} problem(s):\n` + [...new Set(errors)].slice(0, 25).join('\n') : '\nNo errors, no sideways scrolling, all tap targets >= 48px.');
process.exit(errors.length ? 1 : 0);
