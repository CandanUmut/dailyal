// Words: what you have learned, how well you remember it, and extra practice. ?id= opens one word.
import { state, save, type Mem } from './store';
import { items, itemById, places, roots, rootMeans, canonOf, type Item } from './data';
import { ready } from './progress';
import { counts, dueList, learn, strength } from './memory';
import { mean } from './ask';
import { roleLabel } from './grammar';
import { line, light } from './line';
import { playWord, playVerse } from './audio';
import { trText } from './trans';
import { surah } from './data';
import { openWordSheet } from './sheet';
import { t, lang, num, pick, type Key, says, pron } from './i18n';
import { $, base, esc, dayNum, toast, ICON_PLAY } from './util';

const one = new URLSearchParams(location.search).get('id');
let filter: 'all' | 'weak' | 'rem' | 'ph' = 'all', limit = 60;
const pips = (m?: Mem) => { const s = strength(m); return `<span class="pips" role="img" aria-label="${s ? t(('st' + s) as Key) : t('wpNot')}">${[1, 2, 3, 4].map((i) => `<i class="${i <= s ? 'on' : ''}"></i>`).join('')}</span>`; };
const when = (m: Mem) => { const d = m.due - dayNum(); return d <= 0 ? t('due0') : d === 1 ? t('due1') : t('dueN', { n: d }); };
const partFace = (x: Item) => (x.k === 'pr' ? x.ar.split(' · ').pop()! : x.ar);

async function list() {
  const byId = await itemById(), c = counts(), due = dueList(byId, dayNum()).length, any = Object.keys(state.w).length > 0;
  let h = `<h1 class="h1">${t('wT')}</h1>`;
  if (!any) h += `<p class="sub">${t('wNone')}</p><div class="stackb"><a class="btn pri big" href="${base()}lesson/">${t('tStart')}</a></div>`;
  else {
    h += `<div class="trio"><div><b>${num(c.rem)}</b><span>${t('tRem')}</span></div><div><b>${num(c.learning)}</b><span>${t('tLearning')}</span></div>${c.phrases ? `<div><b>${num(c.phrases)}</b><span>${t('fPh')}</span></div>` : ''}</div>`;
    h += `<h2 class="sh sec">${t('wPractise')}</h2><div class="grid2">${[['review', 'wRev', due ? t('wRevS', { n: due }) : t('wRevS0')], ['ear', 'wEar', t('wEarS')], ['verses', 'wNv', t('wNvS')], ['phrases', 'wPh', t('wPhS')]].map(([m, a, s]) => `<a class="tile" href="${base()}lesson/?m=${m}"><b>${t(a as Key)}</b><span class="note">${s}</span></a>`).join('')}</div>`;
    const rows = Object.entries(state.w).filter(([id, m]) => byId.has(id) && (filter === 'ph' ? id.startsWith('ph:') : !id.startsWith('ph:') && (filter === 'all' || (filter === 'weak' ? strength(m) <= 2 : strength(m) >= 3)))).sort((a, b) => (filter === 'weak' ? a[1].b - b[1].b : 0) || b[1].f - a[1].f || byId.get(b[0])!.n - byId.get(a[0])!.n);
    h += `<div class="chips sec" role="group">${(['all', 'weak', 'rem', ...(c.phrases ? ['ph'] : [])] as (typeof filter)[]).map((f) => `<button class="chip" data-a="f" data-v="${f}" aria-pressed="${filter === f}">${t(({ all: 'fAll', weak: 'fWeak', rem: 'fRem', ph: 'fPh' } as const)[f])}</button>`).join('')}</div><ul class="list words">${rows.slice(0, limit).map(([id, m]) => { const x = byId.get(id)!; return `<li><a href="${base()}words/?id=${encodeURIComponent(id)}"><span class="gr"><b>${esc(mean(x))}</b><span class="note">${pips(m)} ${when(m)}</span></span><span class="ar la ${x.k === 'ph' ? 'ph' : ''}">${esc(partFace(x))}</span></a></li>`; }).join('')}</ul>`;
    if (rows.length > limit) h += `<div class="stackb"><button class="btn" data-a="more">${t('more4')}</button></div>`;
  }
  h += `<ul class="list sec">${[['library/', t('wLearnMore')], ['library/roots/', t('roots')]].map(([u, l]) => `<li><a href="${base()}${u}"><span class="gr"><b>${l}</b></span><span class="go">›</span></a></li>`).join('')}</ul>`;
  $('#words')!.innerHTML = h;
}

async function page(id0: string) {
  const byId = await itemById(), all = await items(), x0 = byId.get(id0); if (!x0) { location.replace(base() + 'words/'); return; }
  const x = x0.k === 'ph' ? x0 : canonOf(all, x0), m = state.w[x.id], ps = (await places(x)).slice(0, 4), [rs, rm] = await Promise.all([roots(), rootMeans()]), tr = lang() === 'tr';
  let h = `<a class="back" href="${base()}words/">‹ ${t('wT')}</a><div class="tablet"><p class="word ${x.k === 'ph' ? 'ph' : ''}">${esc(x.ar)}</p>${pron(says(x.say)[0], true)}<p class="tm">${esc(mean(x) || pick(x.gl?.tr, x.gl?.en) || '—')}</p><p class="tnote">${x.k === 'l' ? esc(roleLabel(x)) + ' · ' : ''}${t('nTimes', { n: num(x.n) })}</p></div>`;
  h += `<section class="sec"><h2 class="sh">${t('wpHow')}</h2>${m ? `<p>${pips(m)} <b>${t(('st' + strength(m)) as Key)}</b></p><p class="note">${t('wpAsked', { n: m.n, m: m.m, d: when(m) })}</p>` : `<p class="note">${t('wpNot')}</p>${mean(x) && ps.length ? `<div class="stackb"><button class="btn" data-a="learn" data-id="${esc(x.id)}">${t('wpAdd')}</button></div>` : ''}`}</section>`;
  if (ps.length) h += `<section class="sec"><h2 class="sh">${t('wpPlaces')}</h2>${ps.map((p, i) => `<div class="proof">${line(p.t, { from: p.a, total: p.n, key: `${p.s}:${p.v}`, mark: [p.w, x.len || 1], p: says(p.p), g: p.g, show: () => true })}<p class="tl" data-trk="${p.s}:${p.v}"></p><div class="prow">${x.k === 'l' && p.c ? `<button class="btn sm" data-a="word" data-k="${i}">${ICON_PLAY}${t('hearWord')}</button>` : ''}<button class="btn sm" data-a="verse" data-k="${i}">${ICON_PLAY}${t('hearVerse')}</button><a class="ref" href="${base()}surahs/read/?n=${p.s}&v=${p.v}">${p.s}:${p.v}</a></div></div>`).join('')}<p class="src">${t('srcAk')}</p></section>`;
  const sen = (tr ? x.senses?.tr : x.senses?.en) || [];
  // Only when the counted places are a fair part of all its places: 7 out of 136 says little.
  if (sen.length > 1 && sen.reduce((n, [, c]) => n + c, 0) >= x.n * 0.3) h += `<section class="sec"><h2 class="sh">${t('wpSenses')}</h2><p>${sen.map(([g, n]) => `${esc(g)} <span class="note">(${n})</span>`).join(' · ')}</p></section>`;
  if (x.root && rs[x.root]) { const R = rs[x.root], rmn = pick(rm[x.root]?.tr, rm[x.root]?.en), self = all.indexOf(x); h += `<section class="sec"><h2 class="sh">${t('wpFam')} <span class="ar big-ar">${esc(R.ar)}</span></h2>${rmn ? `<p class="clamp">${esc(rmn)}</p>` : ''}<ul class="list">${R.items.filter((i) => i !== self).slice(0, 6).map((i) => `<li><a href="${base()}words/?id=${encodeURIComponent(all[i].id)}"><span class="gr">${esc(mean(all[i]) || pick(all[i].gl?.tr, all[i].gl?.en))}<span class="note">${t('nTimes', { n: num(all[i].n) })}</span></span><span class="ar la">${esc(all[i].ar)}</span></a></li>`).join('')}</ul><a class="lnk" href="${base()}library/roots/?r=${encodeURIComponent(x.root)}">${t('shRootPage')} ›</a></section>`; }
  const el = $('#words')!; el.innerHTML = h;
  el.onclick = async (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-a]'); if (!b) return; const a = b.dataset.a!, p = ps[+(b.dataset.k || 0)];
    if (a === 'learn') { learn(b.dataset.id!, dayNum()); save(); toast(t('wpAdded')); await page(id0); }
    else if (a === 'word') playWord(p).catch(() => toast(t('audioBad')));
    else if (a === 'verse') playVerse(p.s, p.v, (i) => light(`${p.s}:${p.v}`, i)).catch(() => toast(t('audioBad')));
    else if (a === 'w') { const [s, v] = b.closest<HTMLElement>('[data-vk]')!.dataset.vk!.split(':').map(Number); openWordSheet(s, v, +b.dataset.i!); }
  };
  for (const q of el.querySelectorAll<HTMLElement>('[data-trk]')) { const [s, v] = q.dataset.trk!.split(':').map(Number); surah(s).then((vs) => { q.textContent = trText(vs[v - 1]); }); }
}
(async () => {
  await ready(); if (one) { await page(one); return; } await list();
  $('#words')!.addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-a]'); if (!b) return; if (b.dataset.a === 'f') { filter = b.dataset.v as typeof filter; limit = 60; } else if (b.dataset.a === 'more') limit += 120; void list(); });
})();
