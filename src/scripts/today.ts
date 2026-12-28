// Today: one card with today's study and one button. Under it, what you know, in plain numbers.
import { state, rollDay } from './store';
import { surahs, itemById } from './data';
import { ready } from './progress';
import { dueList, budget, counts, weeksLeft, right7, CAP } from './memory';
import { nextVerses, newVerses } from './plan';
import { saved, makeAhead } from './session';
import { buildDay, versesToday, nvCount } from './build';
import { t, lang, num } from './i18n';
import { $, base, esc, dayNum } from './util';

(async () => {
  const moved = await ready(); rollDay();
  const [ss, byId, V] = await Promise.all([surahs(), itemById(), nextVerses()]), day = dayNum();
  if (moved) try { sessionStorage.setItem('fahm-moved', String(moved)); } catch { /* private mode */ }
  const due = dueList(byId, day), room = Math.min(due.length, Math.max(0, CAP - (state.day.rv || 0))), c = counts(), N = budget(due.length), days = Object.keys(state.lessonDays).length;
  const done = !!state.lessonDays[day], left = saved(), fresh = !days && !c.rem && !c.learning;
  const L = lang() === 'tr', date = new Date().toLocaleDateString(L ? 'tr-TR' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
  let h = `<p class="eyebrow">${date}${days ? ` · ${t('tDay', { n: days + (done ? 0 : 1) })}` : ''}</p>`;
  let mv = ''; try { mv = sessionStorage.getItem('fahm-moved') || ''; } catch { /* private mode */ }
  if (done) {
    h += `<section class="hero"><p class="hk">${t('tPlan')}</p><h1 class="ht">${t('tDoneT')}</h1><p class="hs">${t('tDoneS')}</p></section><h2 class="sh sec">${t('tMoreT')}</h2><ul class="list">${[['ear', 'wEar', 'wEarS'], ['review', 'wRev', due.length ? 'wRevS' : 'wRevS0'], ['verses', 'wNv', 'wNvS']].map(([m, a, b]) => `<li><a href="${base()}lesson/?m=${m}"><span class="gr"><b>${t(a as 'wEar')}</b><span class="note">${t(b as 'wEarS', { n: due.length })}</span></span><span class="go">›</span></a></li>`).join('')}</ul>`;
  } else {
    const nv = c.learning + c.rem > 12 ? (await newVerses(nvCount())).length : 0, rows: string[] = [];
    if (room) rows.push(t('tRevN', { n: room }));
    const { back, fresh: more } = await versesToday(day, due.length);
    for (const { s, a, b: z } of back) rows.push(t('tBack', { name: esc(L ? ss[s - 1].tr : ss[s - 1].tname), v: a === z ? a : `${a}–${z}` }));
    if (V && !more) rows.push(N === 1 ? t('tNewN1') : t('tNewN', { n: N }));
    if (V && more) { const S = ss[V.s - 1], a = V.vs[0].n, b = V.vs[V.vs.length - 1].n; rows.push(`${esc(L ? S.tr : S.tname)} ${a === b ? a : `${a}–${b}`} <span class="ar">${esc(S.ar)}</span>`); rows.push(N === 1 ? t('tNewN1') : t('tNewN', { n: N })); }
    if (nv) rows.push(`<span>${nv > 1 ? t('tNvN2', { n: nv }) : t('tNvN')}${room > 9 ? `<span class="note">${t('tInside')}</span>` : ''}</span>`);
    // In the middle of today's study: what is left of it, not the plan of the next one.
    if (left) rows.splice(0, rows.length, t('tHalf'), t(left.left === 1 ? 'tLeft1' : 'tLeft', { n: left.left }));
    const min = left ? Math.max(1, Math.round(left.left * 0.38)) : Math.max(4, Math.round(room * 0.26 + N * 0.9 + (more ? V?.vs.length || 0 : 0) * 1.3 + nv * 1.6 + back.length * 1.4));
    h += `<section class="hero">${fresh && !left ? `<h1 class="ht">${t('tWelcomeT')}</h1><p class="hs">${t('tWelcome')}</p><ul class="plan">${['tW1', 'tW2', 'tW3'].map((k) => `<li>${t(k as 'tW1')}</li>`).join('')}</ul>` : `<h1 class="hk">${t('tPlan')}</h1><ul class="plan big">${rows.map((r) => `<li>${r}</li>`).join('')}</ul>`}<a class="btn gold big" href="${base()}lesson/">${left ? t('tCont') : t('tStart')}</a><p class="hm">${t(min === 1 ? 'tMin1' : 'tMin', { n: min })}</p>${fresh && !left ? `<p class="hm">${t('tGrow')}</p>` : ''}</section>`;
    if (!left && min >= 13) h += `<p class="center"><a class="lnk" href="${base()}lesson/?short=1">${t('tShort')} ›</a></p>`;
    if (fresh) h += `<p class="center"><a class="lnk" href="${base()}place/">${t('tPlaceQ')} ›</a></p>`;
    const over = due.length - CAP, wk = weeksLeft(due.length, right7(day)); if (over > 5) h += `<p class="help">${t('tCatch', { n: due.length, c: CAP, a: wk[0], b: wk[1] })}</p>`;
  }
  if (mv) h += `<section class="moved" id="moved"><h2 class="h2">${t('movedT')}</h2><p>${t('movedS', { n: num(+mv) })}</p><button class="btn" data-moved>${t('ok')}</button></section>`;
  if (!fresh) {
    const nvs = Object.values(state.nv), tot = c.rem + c.learning;
    h += `<section class="sec"><h2 class="sh">${t('tKnowT')}</h2><div class="know"><div class="kbar" aria-hidden="true"><i style="width:${tot ? (100 * c.rem) / tot : 0}%"></i></div><p class="kl"><span><b>${num(c.rem)}</b> ${t('tRem')}</span><span><b>${num(c.learning)}</b> ${t('tLearning')}</span></p><p class="note">${nvs.length ? t('tNvStat', { ok: nvs.filter((x) => x[1]).length, n: nvs.length }) : t('tNvNone')}</p><a class="lnk" href="${base()}you/">${t('tMore')} ›</a></div></section>`;
  }
  $('#today')!.innerHTML = h;
  $('[data-moved]')?.addEventListener('click', () => { try { sessionStorage.removeItem('fahm-moved'); } catch { /* private mode */ } $('#moved')?.remove(); });
  // Load today's study in advance, so it also opens without a connection.
  if (!done) window.setTimeout(() => { (left ? buildDay() : makeAhead()).catch(() => {}); }, 1500);
})();
