// Opens Today online, goes offline, then does a whole lesson.  node scripts/e2e-offline.mjs dist test/v3-day37.json 4961 3   ("new" for a new learner)
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import http from 'node:http';
import { extname } from 'node:path';
const { chromium } = createRequire('/opt/')('playwright');
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const dir = process.argv[2], port = +process.argv[4], n = +process.argv[5];
let off = false, first = 0;
http.createServer((q, r) => {
  if (off) { q.socket.destroy(); return; }
  let u = decodeURIComponent(q.url.split('?')[0]).replace('/dailyal', '');
  if (u.endsWith('/')) u += 'index.html';
  try { const b = readFileSync(dir + u); r.writeHead(200, { 'content-type': T[extname(u)] || 'application/octet-stream' }); r.end(b); } catch { r.writeHead(404); r.end(); }
}).listen(port);
const R = `http://localhost:${port}/dailyal/`, b = await chromium.launch(), st = process.argv[3] === 'new' ? null : readFileSync(process.argv[3], 'utf8');
for (let k = 0; k < n; k++) {
  off = false;
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, locale: 'en-US', reducedMotion: 'reduce' }), p = await c.newPage(), er = [];
  p.on('pageerror', (e) => er.push(e.message));
  await p.goto(R + (first++ % 2 ? '' : 'about/'));
  if (st) await p.evaluate((s) => localStorage.setItem('fahm-v1', s), st);
  await p.evaluate(() => navigator.serviceWorker.register('/dailyal/sw.js').then(() => navigator.serviceWorker.ready));
  await p.waitForTimeout(2500);
  await p.goto(R + (first++ % 2 ? '' : 'about/'));
  await p.waitForFunction(() => localStorage.getItem('fahm-ahead'), null, { timeout: 15000 });
  off = true;
  await c.setOffline(true);
  await p.goto(R + 'lesson/').catch(() => {});
  await p.waitForTimeout(900);
  let i = 0, last = '', same = 0;
  for (; i < 260; i++) {
    const card = await p.evaluate(() => document.querySelector('#lesson').dataset.card || '').catch(() => '');
    if (card === 'end') break;
    if (!(await p.$('.cardin'))) { last = 'NO CARD ' + (await p.innerText('#lesson')).slice(0, 80); break; }
    const s = await p.$('[data-a=ready],[data-a=nvread],[data-a=earskip]');
    if (s) { await s.click({ timeout: 1500 }).catch(() => {}); await p.waitForTimeout(40); }
    const h = await p.innerHTML('.cardin').catch(() => '');
    // Match pairs: every left word with every meaning until all are matched. Meanings in place: "I don't know".
    for (let k = 0; k < 60 && (await p.$('.pair[data-s]:not(:disabled)')); k++) await p.evaluate((n) => { const a = [...document.querySelectorAll('.pair[data-s]:not(:disabled)')], m = a.filter((x) => x.dataset.s === 'm'); (document.querySelector('.pair.sel') ? m[(n >> 1) % m.length] : a.find((x) => x.dataset.s === 'a')).click(); return new Promise((ok) => setTimeout(ok, 15)); }, k);
    const o = (await p.$$('.opt:not(.pair)'))[0] || await p.$('[data-a=putno]') || await p.$('[data-a=tapno]') || await p.$('[data-a=text]') || await p.$('[data-a=earsskip]') || await p.$('[data-a=open]') || await p.$('[data-a=next]') || await p.$('.tapq .w');
    if (o) await o.click({ timeout: 1500 }).catch(() => {});
    await p.waitForFunction((y) => document.querySelector('.cardin')?.innerHTML !== y, h, { timeout: 2500 }).catch(() => { same++; });
    if (same > 4) { last = 'STUCK at ' + card + ': ' + (await p.innerText('.cardin')).replace(/\n/g, ' ').slice(0, 300) + ' | tried ' + (o ? (await o.getAttribute('data-a').catch(() => 'gone')) : 'nothing'); break; }
  }
  console.log(process.argv[3].slice(-14), k, 'steps', i, last || 'finished offline', er.slice(0, 2));
  if (k === n - 1) { await p.goto(R + 'lesson/?m=verses').catch(() => {}); await p.waitForTimeout(800); console.log('extra:', (await p.innerText('#lesson')).replace(/\n/g, ' ').slice(0, 110)); }
  await c.close();
}
await b.close();
process.exit(0);
