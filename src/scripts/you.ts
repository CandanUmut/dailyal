// You: progress in numbers that mean something, each explained. No streaks, no badges.
import { state } from './store';
import { ready } from './progress';
import { counts, right7 } from './memory';
import { overview, fatiha } from './coverage';
import { t, num, lang } from './i18n';
import { $, base, dayNum } from './util';
(async () => {
  await ready(); const f = await fatiha(), ov = await overview(), c = counts(), day = dayNum(), r = right7(day), nv = Object.values(state.nv), ear = nv.filter((x) => x[2]), rd = nv.filter((x) => !x[2]), ok = (a: number[][]) => a.filter((x) => x[1]).length, chose = (a: number[][]) => a.filter((x) => x[6] ?? x[1]).length;
  const pc = (x: number) => (x > 0 && x < 0.01 ? num(x * 100, 1) : num(Math.round(x * 100))), pct = (x: number) => (lang() === 'tr' ? `%${pc(x)}` : `${pc(x)}%`), row = (v: string, l: string, w: number) => `<div class="cov"><p><b>${v}</b> ${l}</p><div class="kbar" aria-hidden="true"><i style="width:${Math.min(100, w * 100)}%"></i></div></div>`;
  let h = `<h1 class="h1">${t('yT')}</h1>`; const hero = `<section class="hero"><p class="hk">${t('yNvT')}</p>${nv.length ? `<p class="hbig">${ok(nv)} <small>/ ${nv.length}</small></p><p class="hs">${t('yNvS', { e: chose(ear), en: ear.length, r: chose(rd), rn: rd.length })}</p>` : `<p class="hs">${t('tNvNone')}</p>`}</section>`; if (nv.length) h += hero;
  h += `<section class="sec"><h2 class="sh">${t('wT')}</h2><div class="trio">${c.rem ? `<div><b>${num(c.rem)}</b><span>${t('tRem')}</span></div><div><b>${num(c.solid)}</b><span>${t('ySolid')}</span></div>` : ''}<div><b>${num(c.learning)}</b><span>${t('tLearning')}</span></div></div><p class="note">${t('yRemS')}</p>${grow(day)}</section>`;
  if (r.a >= 10) h += `<section class="sec"><h2 class="sh">${t('yRight')}</h2><p class="stat"><b>${pct(r.r)}</b> <span class="note">${t('yRightN', { n: r.a })}</span></p><p class="note">${t('yRightS')}</p></section>`;
  h += `<section class="sec"><h2 class="sh">${t(c.rem ? 'yCovT' : f.met < f.all ? 'tFatT' : 'yCovT')}</h2>${f.met < f.all ? row(`${f.met} / ${f.all}`, t('yFat'), f.met / f.all) : ''}${c.rem ? row(pct(ov.all), t('yCovAll'), ov.all) + row(pct(ov.main), t('yCovMain'), ov.main) + row(num(ov.clear), `${t('yCovV')} <span class="nb">(/ ${num(ov.verses)})</span>`, ov.clear / ov.verses) : `<p>${t('tRemSoon')}</p>`}${c.rem ? `<p class="note">${t('yCount')} ${t('yCovS')}</p>` : ''}</section>`;
  h += `<section class="sec"><div class="trio two"><div><b>${num(Object.keys(state.lessonDays).length)}</b><span>${t(Object.keys(state.lessonDays).length === 1 ? 'yDays1' : 'yDays')}</span></div><div><b>${num(Object.keys(state.lv).length)}</b><span>${t('yVerses')}</span></div></div></section>`;
  h += `<ul class="list sec">${[['settings/', t('settings')], ['place/', t('tPlace')], ['library/how/', t('howLink')], ['about/', t('about')]].map(([u, l]) => `<li><a href="${base()}${u}"><span class="gr"><b>${l}</b></span><span class="go">›</span></a></li>`).join('')}</ul>`;
  $('#you')!.innerHTML = h;
})();
/** Remembered words per study day, as a plain line. Shown from the fifth day on. */
function grow(day: number) {
  const g = Object.entries(state.grow).map(([d, x]) => [+d, x[0]]).filter(([d]) => d > day - 120).sort((a, b) => a[0] - b[0]); if (g.length < 5) return '';
  const x0 = g[0][0], x1 = g[g.length - 1][0], mx = Math.max(10, ...g.map((p) => p[1])), X = (d: number) => 4 + (310 * (d - x0)) / Math.max(1, x1 - x0), Y = (v: number) => 92 - (80 * v) / mx, last = g[g.length - 1];
  return `<figure class="grow"><figcaption class="lh">${t('yGrow')}</figcaption><svg viewBox="0 0 350 100" role="img" aria-label="${t('yGrow')}: ${g[0][1]} → ${last[1]}"><line x1="0" y1="93" x2="350" y2="93" stroke="var(--rule-strong)"/><polyline fill="none" stroke="var(--accent)" stroke-width="2.5" stroke-linejoin="round" points="${g.map(([d, v]) => `${X(d).toFixed(1)},${Y(v).toFixed(1)}`).join(' ')}"/><circle cx="${X(last[0])}" cy="${Y(last[1])}" r="4" fill="var(--accent)"/><text x="${X(last[0]) + 8}" y="${Math.max(12, Y(last[1]) + 5)}" fill="var(--ink)" font-size="14" font-weight="700">${last[1]}</text></svg></figure>`;
}
