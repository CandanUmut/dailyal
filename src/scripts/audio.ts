// One player for the whole app (iPhones only allow sound after a tap; a single, already started player keeps working).
// Plays a verse with "word light" (which word is being recited), or a single word cut out of the same recitation.
import { state } from './store';
import { times, type Place } from './data';
import { pad3 } from './util';
export const RECITERS: Record<string, string> = { Alafasy_128kbps: 'Mishary Alafasy', Husary_128kbps: 'Mahmoud Khalil Al-Husary', Minshawy_Murattal_128kbps: 'Mohamed Siddiq Al-Minshawi', Abdul_Basit_Murattal_192kbps: 'Abdul Basit (murattal)' };
const ORDER = Object.keys(RECITERS);
export const rec = () => (RECITERS[state.set.reciter] ? state.set.reciter : ORDER[0]);
export const reciterName = () => RECITERS[rec()];
export const audioUrl = (s: number, v: number, r = rec()) => `https://everyayah.com/data/${r}/${pad3(s)}${pad3(v)}.mp3`;
export const SPEEDS = [1, 0.85, 0.7];

let el: HTMLAudioElement | null = null, timer = 0, token = 0, done: ((ok: boolean) => void) | null = null;
export const playing = () => !!el && !el.paused;
export function stop() { token++; clearInterval(timer); if (el && !el.paused) el.pause(); const d = done; done = null; d?.(false); }
type Opt = { from?: number; to?: number; rate?: number; onTime?: (ms: number) => void };
/** Resolves true when it played to the end (of the clip or the verse), false when stopped; rejects when the audio cannot be played. */
function play(src: string, o: Opt = {}): Promise<boolean> {
  stop(); const my = ++token; el ||= new Audio(); const a = el; a.preload = 'auto';
  return new Promise((res, rej) => {
    let started = false, over = false;
    const end = (ok: boolean) => { if (over) return; over = true; clearInterval(timer); if (done === fin) done = null; res(ok); };
    const fin = (ok: boolean) => end(ok);
    const fail = (e?: unknown) => { if (over || my !== token) return; over = true; clearInterval(timer); done = null; rej((e as Error)?.name === 'NotAllowedError' ? e : new Error('audio')); };
    done = fin;
    const seek = () => { if (my !== token) return; if (o.from) { try { a.currentTime = o.from / 1000; } catch { /* not ready yet */ } } };
    a.onended = () => { if (my === token) end(true); };
    a.onerror = () => fail();
    a.onplaying = () => { started = true; };
    if (a.src !== src) { a.src = src; a.onloadedmetadata = seek; } else { a.onloadedmetadata = null; a.currentTime = (o.from || 0) / 1000; }
    a.playbackRate = o.rate ?? 1;
    a.play().catch((e) => { if (my === token && e?.name !== 'AbortError') fail(e); });
    timer = window.setInterval(() => {
      if (my !== token) return; const ms = a.currentTime * 1000;
      if (o.to && started && ms >= o.to && ms > (o.from || 0)) { a.pause(); end(true); return; }
      if (started) o.onTime?.(ms);
    }, 25);
    window.setTimeout(() => { if (!started && my === token) fail(); }, 9000);
  });
}
/** Which word is sounding at ms: index, or -1. */
export const wordAt = (t: number[] | undefined, ms: number) => { if (!t) return -1; for (let i = 0; i < t.length; i += 2) if (t[i + 1] && ms >= t[i] - 40 && ms < (t[i + 2] && t[i + 2] > t[i] ? t[i + 2] : t[i + 1] + 250)) return i / 2; return -1; };
const timeOf = async (s: number, v: number) => (await times(rec(), s).catch(() => [] as number[][]))[v - 1];

export async function playVerse(s: number, v: number, onWord?: (i: number) => void) {
  const src = audioUrl(s, v), tp = timeOf(s, v); let t: number[] | undefined, last = -2; tp.then((x) => { t = x; });
  try { return await play(src, { rate: state.set.speed || 1, onTime: (ms) => { if (!onWord) return; const i = wordAt(t, ms); if (i !== last) { last = i; onWord(i); } } }); } finally { onWord?.(-1); }
}
export async function playRange(s: number, from: number, to: number, onVerse: (v: number) => void, onWord?: (v: number, i: number) => void) {
  for (let v = from; v <= to; v++) { onVerse(v); if (!(await playVerse(s, v, (i) => onWord?.(v, i)))) return false; }
  return true;
}
/** Start and end of one word in the recitation, or null when it cannot be played alone. */
export async function clipOf(p: Place): Promise<[number, number] | null> {
  if (p.c) { const k = ORDER.indexOf(rec()) * 2; return [p.c[k], p.c[k + 1]]; }
  const t = await timeOf(p.s, p.v), i = p.w * 2; if (!t || !t[i + 1] || t[i + 1] - t[i] < 250 || t[i - 2] === t[i] || t[i + 2] === t[i]) return null;
  return [t[i], t[i + 1]];
}
/** The word alone, from the real recitation. */
export async function playWord(p: Place, len = 1) {
  let c = await clipOf(p);
  if (len > 1) { const t = await timeOf(p.s, p.v), a = t?.[p.w * 2], b = t?.[(p.w + len) * 2 - 1]; c = b ? [a, b] : null; }
  if (!c) return playVerse(p.s, p.v);
  return play(audioUrl(p.s, p.v), { from: Math.max(0, c[0] - 30), to: c[1] + 40 });
}
