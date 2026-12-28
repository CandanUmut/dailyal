// Goes through many daily lessons in a phone-size browser, one per simulated day, and fails if a lesson does not open,
// a page error happens, or a word is taught as new twice. Run `npm run build` first. Usage: node scripts/e2e-days.mjs [days=90] [state.json]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const DAYS = Number(process.argv[2] || 90), seed = process.argv[3] ? readFileSync(process.argv[3], 'utf8') : null;
const PORT = Number(process.env.PORT || 4341), ROOT = process.env.ROOT || `http://localhost:${PORT}/dailyal/`;
const server = process.env.ROOT ? null : spawn('npx', ['astro', 'preview', '--port', String(PORT)], { stdio: 'ignore', detached: true });
for (let i = 0; i < 60; i++) { try { if ((await fetch(ROOT)).ok) break; } catch { /* not up yet */ } await new Promise((r) => setTimeout(r, 250)); }
const browser = await chromium.launch(), p = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, locale: 'en-US' });
const problems = [], taught = new Map(); let day = 0, onlyElsewhere = 0;
p.setDefaultTimeout(5000);
p.on('pageerror', (e) => problems.push(`day ${day}: ${e.message}`));
await p.route('https://everyayah.com/**', (r) => r.abort());
const start = Date.now();
await p.goto(ROOT + 'about/');
if (seed) await p.evaluate((s) => localStorage.setItem('fahm-v1', s), seed);
for (day = 1; day <= DAYS; day++) {
  try {
    await p.clock.setFixedTime(start + day * 864e5);
    await p.goto(ROOT + 'lesson/');
    await p.waitForSelector('[data-a=next]');
    // The clicks run inside the page: thousands of separate browser calls would take many minutes.
    const r = await p.evaluate(async () => {
      const q = (x) => document.querySelector(x), all = (x) => [...document.querySelectorAll(x)], words = [];
      for (let i = 0; i < 120 && !q('.done-box'); i++) {
        if (all('.lsteps li').findIndex((x) => x.classList.contains('now')) === 1) words.push({ ar: q('.wcard-ar').textContent, verse: q('.wcard ~ .page').textContent, freq: !!q('.eyebrow b') });
        const b = q('[data-a=next]') || q('[data-a=ans]:not([disabled])') || q('[data-a=reveal]') || all('[data-a=self]')[2];
        if (b) b.click(); else document.dispatchEvent(new Event('audioended'));
        await new Promise((ok) => setTimeout(ok, 0));
      }
      return { words, done: !!q('.done-box') };
    });
    const words = r.words.length, freq = r.words.filter((w) => w.freq).length;
    for (const w of r.words) { const key = w.ar + '|' + w.verse; if (taught.has(key)) problems.push(`day ${day}: ${w.ar} taught again (first on day ${taught.get(key)})`); else taught.set(key, day); }
    if (!r.done) problems.push(`day ${day}: the lesson did not finish`);
    if (words && words === freq) onlyElsewhere++;
  } catch (e) { problems.push(`day ${day}: ${String(e.message).split('\n')[0]}`); }
}
console.log(`${DAYS} lessons; ${taught.size} words taught; ${onlyElsewhere} days with only frequent words`);
console.log(problems.length ? `${problems.length} problem(s):\n${problems.slice(0, 15).join('\n')}` : 'No problems.');
await browser.close(); if (server) process.kill(-server.pid);
process.exit(problems.length ? 1 : 0);
