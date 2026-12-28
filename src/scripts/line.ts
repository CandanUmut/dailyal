// One verse as tappable words, with optional meanings under them, underlines and the "word light" of the recitation.
// The Quran text is always Tanzil's, in full ink; only lines under the words change.
import { esc, arNum } from './util';
import { lang } from './i18n';
export type LineOpt = { mark?: [number, number]; from?: number; total?: number; g?: [string | null, string | null][]; /** pronunciation under each word that shows its meaning */ p?: string[]; show?: (i: number) => boolean; under?: (i: number) => '' | 'k' | 'l' | 'okw' | 'badw'; /** this word is left out (fill the gap) */ gap?: number; /** the longest meaning: every word keeps room for it, so nothing moves while meanings are filled in */ room?: string; end?: number; key?: string; cls?: string };
export function line(t: string[], o: LineOpt = {}) {
  const a = o.from || 0, L = lang() === 'tr' ? 1 : 0;
  const parts = t.map((x, k) => {
    const i = a + k, m = o.mark && i >= o.mark[0] && i < o.mark[0] + o.mark[1], u = m ? 'this' : o.under?.(i) || '';
    // Where the source gives one meaning for two words together, it is written once and a small mark points back to it.
    const me = o.g?.[k]?.[L] || '·', same = !m && k > 0 && me.includes(' ') && o.g?.[k - 1]?.[L] === me && o.show?.(i - 1);
    const gl = o.g && o.show?.(i) ? `<span class="wg" lang="${L ? 'tr' : 'en'}" dir="ltr">${same ? `<span aria-label="${L ? 'önceki kelimeyle birlikte' : 'together with the word before'}">→</span>` : esc(me)}</span>` : '';
    const pr = o.p?.[k] && o.show?.(i) ? `<span class="wp" dir="ltr">${esc(o.p[k])}</span>` : '';
    if (i === o.gap) return `<span class="w this gapw" role="img" aria-label="${L ? 'eksik kelime' : 'missing word'}"><span class="wa"></span></span>`;
    const rm = o.room ? `<span class="wg room" aria-hidden="true">${esc(o.room)}</span>` : '';
    return `<button class="w ${u}" data-a="w" data-i="${i}"><span class="wa">${esc(x)}</span>${pr}${rm ? `<span class="wr">${rm}${gl}</span>` : gl}</button>`;
  });
  if (o.end) parts.push(`<span class="last">${parts.pop()} <span class="end" aria-label="${L ? 'ayet' : 'verse'} ${o.end}">۝${arNum(o.end)}</span></span>`);
  const ws = parts.join(' ');
  return `<p class="q ${(o.g || o.p?.length) && o.show ? 'inter' : ''} ${o.cls || ''}" lang="ar" ${o.key ? `data-vk="${o.key}"` : ''}>${a ? '<span class="cut">…</span> ' : ''}${ws}${o.total && a + t.length < o.total ? ' <span class="cut">…</span>' : ''}</p>`;
}
/** Moves the light to word i of the verse shown with data-vk=key (-1: off). */
export function light(key: string, i: number) {
  document.querySelectorAll(`[data-vk="${key}"]`).forEach((p) => { p.querySelectorAll('.w.on').forEach((x) => x.classList.remove('on')); if (i >= 0) p.querySelector(`.w[data-i="${i}"]`)?.classList.add('on'); });
}
