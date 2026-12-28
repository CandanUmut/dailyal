// Shared pieces for the pages outside a session: a verse line, and a round button that plays one verse with the word light.
import { line, light } from './line';
import { playVerse, playing, stop } from './audio';
import { esc, toast, ICON_PLAY, ICON_PAUSE } from './util';
import { t, says } from './i18n';
import type { Verse } from './data';
export const playBtn = (s: number, v: number, label: string) => `<button class="play" data-a="play" data-s="${s}" data-v="${v}" aria-label="${esc(label)}">${ICON_PLAY}</button>`;
let cur: HTMLElement | null = null;
export async function toggle(b: HTMLElement) {
  if (playing() && cur === b) { stop(); return; }
  const s = +b.dataset.s!, v = +b.dataset.v!; stop(); cur = b; b.innerHTML = ICON_PAUSE;
  try { await playVerse(s, v, (i) => light(`${s}:${v}`, i)); } catch { toast(t('audioBad')); } finally { b.innerHTML = ICON_PLAY; if (cur === b) cur = null; }
}
export const verseLine = (s: number, V: Verse, o: { mark?: number; under?: (i: number) => '' | 'k' | 'l'; show?: (i: number) => boolean } = {}) => line(V.t, { key: `${s}:${V.n}`, end: V.n, ...(o.mark != null ? { mark: [o.mark, 1] as [number, number] } : {}), under: o.under, ...(o.show ? { p: says(V.p), g: V.w.map((w) => [w[2], w[1]] as [string | null, string | null]), show: o.show } : {}) });
