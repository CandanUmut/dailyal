// Today: one card with today's study and one button. Under it, what you know, in plain numbers.
import { state, rollDay, save } from './store';
import { listening, setQuiet } from './ask';
import { surahs, itemById } from './data';
import { ready } from './progress';
import { dueList, counts, CAP } from './memory';
import { saved, makeAhead } from './session';
import { fatiha } from './coverage';
import { buildDay, planLesson, lessonsToday, DAILY } from './build';
import { t, lang, num } from './i18n';
import { $, base, esc, dayNum } from './util';

(async () => {
  const moved = await ready(); rollDay();
  const [ss, byId] = await Promise.all([surahs(), itemById()]), day = dayNum();
  if (moved) try { sessionStorage.setItem('fahm-moved', String(moved)); } catch { /* private mode */ }
  const due = dueList(byId, day), c = counts(), days = Object.keys(state.lessonDays).length;
  const n1 = lessonsToday(day), done = n1 >= DAILY && !saved(), left = saved(), fresh = !days && !c.rem && !c.learning;
  const L = lang() === 'tr', date = new Date().toLocaleDateString(L ? 'tr-TR' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
  let h = `<p class="eyebrow">${date}${days ? ` · ${t('tDay', { n: days + (n1 ? 0 : 1) })}` : ''}</p>`;
  const morrow = Math.min(30, dueList(byId, day + 1).length);
  let mv = ''; try { mv = sessionStorage.getItem('fahm-moved') || ''; } catch { /* private mode */ }
  if (done) {
    h += `<section class="hero"><p class="hk">${t('tPlan')}</p><h1 class="ht">${t('tDoneT')}</h1><p class="hs">${t('tDoneS')}</p></section><h2 class="sh sec">${t('tMoreT')}</h2><ul class="list">${[['ear', 'wEar', 'wEarS'], ['review', 'wRev', due.length ? 'wRevS' : 'wRevS0'], ['verses', 'wNv', 'wNvS']].map(([m, a, b]) => `<li><a href="${base()}lesson/?m=${m}"><span class="gr"><b>${t(a as 'wEar')}</b><span class="note">${t(b as 'wEarS', { n: due.length })}</span></span><span class="go">›</span></a></li>`).join('')}</ul>`;
  } else {
    const rows: string[] = [], P = await planLesson(day), nm = (s: number) => esc(L ? ss[s - 1].tr : ss[s - 1].tname), span = (a: number, b: number) => (a === b ? a : `${a}–${b}`), V = P.V;
    if (P.rev) rows.push(t('tRevN', { n: P.rev }));
    if (P.back.length) { const [s, r] = P.back[0].split(':'), [a, b] = r.split('-').map(Number); rows.push(P.back.length === 1 ? t('tBack', { name: nm(+s), v: span(a, b) }) : t('tBackN', { n: P.back.length })); }
    if (V) { const S = ss[V.s - 1]; rows.push(`${nm(V.s)} ${span(V.vs[0].n, V.vs[V.vs.length - 1].n)} <span class="ar">${esc(S.ar)}</span>`); }
    if (P.N) rows.push(P.N === 1 ? t('tNewN1') : t('tNewN', { n: P.N }));
    if (P.nv) rows.push(P.nv > 1 ? t('tNvN2', { n: P.nv }) : t('tNvN'));
    // In the middle of a lesson: what is left of it, not the plan of the next one.
    if (left) rows.splice(0, rows.length, t('tHalf'), t(left.left === 1 ? 'tLeft1' : 'tLeft', { n: left.left }));
    const min = left ? Math.max(1, Math.round(left.left * 0.38)) : P.min, second = n1 > 0;
    if (second && !left) h += `<section class="onedone"><h1 class="h2">✓ ${t('tOneT')}</h1><p>${t('tOneS')}</p>${morrow ? `<p class="note">${t('tTomorrow', { n: morrow })}</p>` : ''}</section>`;
    h += `<section class="hero">${fresh && !left ? `<h1 class="ht">${t('tWelcomeT')}</h1><p class="hs">${t('tWelcome')}</p><ul class="plan">${['tW1', 'tW2', 'tW3'].map((k) => `<li>${t(k as 'tW1')}</li>`).join('')}</ul>` : `${second && !left ? `<h2 class="hk">${t('tTwo')}</h2>` : `<h1 class="hk">${t('tPlan')}</h1>`}<ul class="plan big">${rows.map((r) => `<li>${r}</li>`).join('')}</ul>`}<a class="btn gold big" href="${base()}lesson/">${left ? t('tCont') : second ? t('tGo2') : t('tStart')}</a><p class="hm">${t(min === 1 ? 'tMin1' : 'tMin', { n: min })}</p>${fresh && !left ? `<p class="hm">${t('tGrow')}</p>` : ''}</section>`;
    if (fresh && !left) h += `<p class="center"><a class="lnk" href="${base()}place/">${t('tPlaceQ')} ›</a></p>`;
    if (due.length > CAP + 15 && !n1) h += `<p class="help">${t('tCatch', { n: due.length })}</p>`;
  }
  if (!listening()) h += `<p class="help">${t('quietT')} <button class="linkbtn" data-loud>${t('quietB')}</button></p>`;
  if (mv) h += `<section class="moved" id="moved"><h2 class="h2">${t('movedT')}</h2><p>${t('movedS', { n: num(+mv) })}</p><button class="btn" data-moved>${t('ok')}</button></section>`;
  if (!fresh) {
    const nvs = Object.values(state.nv), tot = c.rem + c.learning;
    const f = await fatiha();
    if (f.met < f.all) h += `<section class="sec"><h2 class="sh">${t('tFatT')}</h2><div class="know"><div class="kbar" aria-hidden="true"><i style="width:${(100 * f.met) / f.all}%"></i></div><p>${t('gFat', { k: f.met, n: f.all })}</p></div></section>`;
    h += c.rem ? '' : `<section class="sec"><h2 class="sh">${t('tKnowT')}</h2><div class="know"><p class="kl"><span><b>${num(c.learning)}</b> ${t(c.learning === 1 ? 'tLearn1' : 'tLearnN')}</span></p><p class="note">${t('tRemSoon')}</p><a class="lnk" href="${base()}you/">${t('tMore')} ›</a></div></section>`;
    if (c.rem) h += `<section class="sec"><h2 class="sh">${t('tKnowT')}</h2><div class="know"><div class="kbar" aria-hidden="true"><i style="width:${tot ? (100 * c.rem) / tot : 0}%"></i></div><p class="kl"><span><b>${num(c.rem)}</b> ${t('tRem')}</span><span><b>${num(c.learning)}</b> ${t('tLearning')}</span></p><p class="note">${nvs.length ? t('tNvStat', { ok: nvs.filter((x) => x[1]).length, n: nvs.length }) : t('tNvNone')}</p><a class="lnk" href="${base()}you/">${t('tMore')} ›</a></div></section>`;
  }
  $('#today')!.innerHTML = h;
  $('[data-loud]')?.addEventListener('click', () => { setQuiet(false); save(); location.reload(); });
  $('[data-moved]')?.addEventListener('click', () => { try { sessionStorage.removeItem('fahm-moved'); } catch { /* private mode */ } $('#moved')?.remove(); });
  // Load today's study in advance, so it also opens without a connection.
  if (!done) window.setTimeout(() => { (left ? buildDay() : makeAhead()).catch(() => {}); }, 1500);
})();
