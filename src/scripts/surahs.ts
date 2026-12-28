// Quran: the list of surahs, and the reader (?n=, &v=) with word light, meanings under the words you do not know yet, and translation.
import { state, save } from './store';
import { surahs, surah, items, canonOf } from './data';
import { ready } from './progress';
import { overview, studied, knownIdx, metIdx } from './coverage';
import { playRange, stop, SPEEDS } from './audio';
import { verseLine } from './verse';
import { light } from './line';
import { openWordSheet } from './sheet';
import { nextVerses } from './plan';
import { trName, rangeOnce } from './trans';
import { t, lang, type Key } from './i18n';
import { $, base, esc, toast, ICON_PLAY, ICON_PAUSE } from './util';
const qs = new URLSearchParams(location.search), n = Number(qs.get('n')), v0 = Number(qs.get('v')) || 0;

async function list() {
  await ready(); const [ss, ov, nx] = await Promise.all([surahs(), overview(), nextVerses()]), L = lang() === 'tr';
  $('#surahs')!.innerHTML = `<h1 class="h1">${t('quran')}</h1><ul class="list surahs">${ss.map((s) => { const st = studied(s.n, s.ayas), here = nx?.s === s.n; return `<li class="${here ? 'here' : ''}"><a href="${base()}surahs/read/?n=${s.n}"><span class="num">${s.n}</span><span class="gr"><b>${esc(L ? s.tr : s.tname)}</b><span class="note">${here ? `<b>${t('hereNow')}</b> · ` : ''}${st === s.ayas ? `✓ ${t('studied')}` : st ? `${st}/${s.ayas} ${t('studied')}` : t('verses', { n: s.ayas })}${ov.per[s.n - 1] >= 0.005 ? ` · ${t('knownMain', { p: Math.round(ov.per[s.n - 1] * 100) })}` : ''}</span></span><span class="ar la">${esc(s.ar)}</span></a></li>`; }).join('')}</ul>`;
}
// Long surahs are shown in parts: from a few verses before the one you asked for.
let first = v0 > 20 ? v0 - 3 : 1, limit = first + 29, hide = false, now = 0, gloss = state.set.gloss ?? 1;
async function reader() {
  await ready();
  const [ss, vs, k, m, all] = await Promise.all([surahs(), surah(n), knownIdx(), metIdx(), items()]), S = ss[n - 1], L = lang() === 'tr', once = rangeOnce(vs);
  const lv = (V: (typeof vs)[number], i: number) => { const w = V.w[i][0]; return !w.length ? '' : w.every((x) => k[x]) ? 'k' : w.filter((x) => all[x].k === 'l').every((x) => m[all.indexOf(canonOf(all, all[x]))]) && w.some((x) => all[x].k === 'l') ? 'l' : ''; };
  const show = (V: (typeof vs)[number]) => (i: number) => gloss === 2 || (gloss === 1 && lv(V, i) !== 'k');
  let h = `<a class="back" href="${base()}surahs/">‹ ${t('quran')}</a><h1 class="h1 rh"><span>${esc(L ? S.tr : S.tname)}<small>${esc(L ? S.trMean || '' : S.enMean || S.en)} · ${t('verses', { n: S.ayas })}</small></span><span class="ar">${esc(S.ar)}</span></h1>`;
  h += `<div class="rtools"><p class="lh">${t('gL')}</p><div class="chips" role="group">${(['gNone', 'gNew', 'gAll'] as Key[]).map((x, i) => `<button class="chip" data-a="gloss" data-v="${i}" aria-pressed="${gloss === i}">${t(x)}</button>`).join('')}</div><p class="note">${t('legend')}</p><div class="chips"><button class="chip" data-a="hide" aria-pressed="${hide}">${t(hide ? 'showT' : 'hideT')}</button>${SPEEDS.map((x) => `<button class="chip" data-a="speed" data-v="${x}" aria-pressed="${(state.set.speed || 1) === x}">${x}×</button>`).join('')}</div></div>`;
  if (vs[0].b && vs[0].bt && !hide && first === 1) h += `<p class="q bas" lang="ar">${esc(vs[0].bt)}</p>`;
  if (first > 1) h += `<div class="stackb"><button class="btn" data-a="earlier">${t('earlier')}</button></div>`;
  for (const V of vs) {
    if (V.n < first) continue; if (V.n > limit) { h += `<div class="stackb"><button class="btn" data-a="more">${t('more4')}</button></div>`; break; }
    h += `<article class="vs" id="v${V.n}">${hide ? `<p class="note">${t('verseN', { n: V.n })}</p>` : verseLine(n, V, { under: (i) => lv(V, i) as '' | 'k' | 'l', show: gloss ? show(V) : undefined })}<div class="vrow"><button class="play" data-a="from" data-v="${V.n}" aria-label="${t('playFrom')} ${n}:${V.n}">${ICON_PLAY}</button><p class="tl">${esc(once.get(V.n) || '')}</p></div></article>`;
  }
  const y = window.scrollY; $('#surahs')!.innerHTML = h + `<p class="src sec">${esc(trName())} · ${t('srcAk')}</p>`; window.scrollTo(0, y); mark();
}
const mark = () => document.querySelectorAll<HTMLElement>('.vs').forEach((e) => { const on = e.id === 'v' + now; e.classList.toggle('now', on); const b = e.querySelector('[data-a=from]')!; b.innerHTML = on ? ICON_PAUSE : ICON_PLAY; });
document.addEventListener('click', async (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-a]'); if (!b || !n) return; const a = b.dataset.a!;
  if (a === 'gloss') { gloss = +b.dataset.v!; state.set.gloss = gloss; save(); await reader(); }
  else if (a === 'hide') { hide = !hide; await reader(); }
  else if (a === 'more') { limit += 30; await reader(); }
  else if (a === 'earlier') { const at = first; first = Math.max(1, first - 30); await reader(); document.getElementById('v' + at)?.scrollIntoView({ block: 'center' }); }
  else if (a === 'speed') { state.set.speed = +b.dataset.v!; save(); await reader(); }
  else if (a === 'w') { const [s, v] = b.closest<HTMLElement>('[data-vk]')!.dataset.vk!.split(':').map(Number); openWordSheet(s, v, +b.dataset.i!); }
  else if (a === 'from') {
    const v = +b.dataset.v!; if (now === v) { now = 0; stop(); mark(); return; }
    const S = (await surahs())[n - 1];
    try { await playRange(n, v, S.ayas, (x) => { now = x; if (x > limit) { limit += 30; void reader(); } else mark(); const el = document.getElementById('v' + x); if (x !== v) el?.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }, (x, i) => light(`${n}:${x}`, i)); } catch { toast(t('audioBad')); }
    if (now === v || now === S.ayas) { now = 0; mark(); }
  }
});
if (n >= 1 && n <= 114) reader().then(() => { if (v0) document.getElementById('v' + v0)?.scrollIntoView({ block: 'center' }); }); else void list();
