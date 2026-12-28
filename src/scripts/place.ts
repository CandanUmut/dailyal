// Placement: tell the app which of the most frequent words you already know. You choose the meaning; a right answer counts as "right once"
// and is checked again in a few days, so a lucky guess does not stay.
import { state, save } from './store';
import { items, type Item } from './data';
import { ready } from './progress';
import { makeQ, mean, type Q } from './ask';
import { isMet } from './store';
import { t } from './i18n';
import { $, base, esc, dayNum } from './util';
let list: Item[] = [], i = 0, q: Q | null = null, knew = 0, not = 0, row = 0;
const LIMIT = 40, STOP = 8;
async function draw() {
  const el = $('#place')!; q = null;
  while (i < list.length && row < STOP && !(q = await makeQ(list[i].id, { mode: 'read' }))) i++;
  if (!q || i >= list.length || row >= STOP) { state.placed = Date.now(); save(); el.innerHTML = `<h1 class="h1">${t('placeDone')}</h1><p class="sub">${t('placeResult', { k: knew, u: not })}</p><div class="stackb"><a class="btn pri big" href="${base()}">${t('backToday')}</a></div>`; return; }
  const x = list[i];
  el.innerHTML = `<p class="slab"><b>${t('placeTitle')}</b><span>${i + 1} / ${list.length}</span></p>${i === 0 ? `<p class="note">${t('placeSub')}</p>` : ''}<div class="tablet">${x.k === 'l' && !x.hm ? `<p class="word">${esc(x.ar)}</p>` : `<p class="word">${esc(x.k === 'pr' ? x.ar.split(' · ')[0] : x.ar)}</p>`}</div><div class="opts">${q.opts.map((o, k) => `<button class="opt" data-k="${k}">${esc(o)}</button>`).join('')}<button class="opt quiet" data-k="-1">${t('placeNot')}</button></div><p class="center"><button class="linkbtn" data-k="stop">${t('placeStop')}</button></p>`;
}
document.addEventListener('click', async (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-k]'); if (!b || !q) return;
  if (b.dataset.k === 'stop') { i = list.length; await draw(); return; }
  const ok = q.opts[+b.dataset.k!] === q.right, day = dayNum(), id = list[i].id; void mean;
  if (ok) { knew++; row = 0; state.w[id] = { b: 1, due: day + 2 + (knew % 5), f: day - 1, l: day, n: 1, m: 0 }; } else { not++; row++; }
  save(); i++; await draw(); window.scrollTo(0, 0);
});
(async () => { await ready(); list = (await items()).filter((x) => x.al == null && !x.hm && x.c && !isMet(x.id)).slice(0, LIMIT); await draw(); })();
