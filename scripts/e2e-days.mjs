// Goes through many daily lessons in a phone-size browser, one per simulated day (answers are random), and fails if a study does not open,
// a page error happens, or a word is taught as new twice. Run `npm run build` first. Usage: node scripts/e2e-days.mjs [days=90] [state.json]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const DAYS = Number(process.argv[2] || 90), seed = process.argv[3] ? readFileSync(process.argv[3], 'utf8') : null;
const PORT = Number(process.env.PORT || 4341), ROOT = process.env.ROOT || `http://localhost:${PORT}/dailyal/`;
const server = process.env.ROOT ? null : spawn('npx', ['astro', 'preview', '--port', String(PORT)], { stdio: 'ignore', detached: true });
for (let i = 0; i < 60; i++) { try { if ((await fetch(ROOT)).ok) break; } catch { /* not up yet */ } await new Promise((r) => setTimeout(r, 250)); }
const browser = await chromium.launch(), p = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, locale: 'en-US', serviceWorkers: 'block' });
const problems = [], taught = new Map(); let day = 0, none = 0, most = 0, lessons = 0;
p.setDefaultTimeout(5000);
p.on('pageerror', (e) => problems.push(`day ${day}: ${e.message}`));
await p.route('https://everyayah.com/**', (r) => r.abort());
const start = Date.now();
await p.goto(ROOT + 'about/');
if (seed) await p.evaluate((s) => localStorage.setItem('fahm-v1', s), seed);
for (day = 1; day <= DAYS; day++) {
  try {
    await p.clock.setFixedTime(start + day * 864e5);
    await p.goto(ROOT); await p.waitForSelector('#today .hero');
    for (let two = 0; two < (day % 2 ? 2 : 1); two++) { // one lesson on even days, two on odd days
    await p.goto(ROOT + 'lesson/');
    await p.waitForSelector('.cardin');
    // The clicks run inside the page: thousands of separate browser calls would take many minutes.
    const r = await p.evaluate(async () => {
      const q = (x) => document.querySelector(x), words = [], L = q('#lesson'), pair = (i) => { const a = [...document.querySelectorAll('.pair[data-s]:not(:disabled)')], m = a.filter((x) => x.dataset.s === 'm'); return !a.length ? null : q('.pair.sel') ? m[(i >> 1) % m.length] : a.find((x) => x.dataset.s === 'a'); }, tick = () => new Promise((ok) => setTimeout(ok, 0)); let n = 0;
      for (let i = 0; i < 900 && L.dataset.card !== 'end'; i++) {
        const b = q('[data-a=ready]') || q('[data-a=nvread]') || q('[data-a=earskip]') || pair(i) || (q('.opt:not(.pair)') && [...document.querySelectorAll('.opt')][i % 5]) || (L.dataset.card === 'find' && q('[data-a=text]')) || q('.tapq .w') || (q('.bank') && [...document.querySelectorAll('.bank .chip:not(:disabled)')][0]) || q('[data-a=putok]') || q('[data-a=earsskip]') || q('[data-a=open]') || q('[data-a=next]');
        if (!b) { await tick(); continue; }
        if (b.dataset.a === 'next') { n++; if (L.dataset.card === 'word' && q('[data-a=know]')) words.push(q('.tablet .word').textContent + '|' + q('.tablet .tm').textContent); }
        const was = L.innerHTML; b.click(); for (let k = 0; k < 200 && L.innerHTML === was; k++) await tick(); await tick();
      }
      return { words, n, at: L.dataset.card, done: L.dataset.card === 'end' };
    });
    most = Math.max(most, r.n);
    for (const key of r.words) { if (taught.has(key)) problems.push(`day ${day}: ${key} taught again (first on day ${taught.get(key)})`); else taught.set(key, day); }
    if (!r.done) problems.push(`day ${day}: the study did not finish (stopped at ${r.at})`); if (!r.words.length) none++; lessons++;
    }
  } catch (e) { problems.push(`day ${day}: ${String(e.message).split('\n')[0]}`); }
}
console.log(`${DAYS} days, ${lessons} lessons; ${taught.size} words taught; ${none} lessons without a new word; longest lesson ${most} cards`);
console.log(problems.length ? `${problems.length} problem(s):\n${problems.slice(0, 15).join('\n')}` : 'No problems.');
await browser.close(); if (server) process.kill(-server.pid);
process.exit(problems.length ? 1 : 0);
