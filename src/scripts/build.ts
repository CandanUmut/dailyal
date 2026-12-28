// Builds a study session as a list of cards (no drawing here, so the 90-day simulation in test/ runs exactly this code).
import { state, rollDay } from './store';
import { itemById, places, phrases, type Item, type Place } from './data';
import { dueList, budget, CAP } from './memory';
import { nextVerses, newWords, newVerses, type New, type NV } from './plan';
import { makeQ, setQuiet, type Q } from './ask';
import { dayNum, shuffle } from './util';

export type Sec = 'remember' | 'verse' | 'words' | 'practice' | 'new';
export type Card = ({ k: 'q'; q: Q } | { k: 'verse'; s: number; v: number; last?: 1 } | { k: 'word'; id: string; p: Place; from: New['from'] | 'ph' } | { k: 'again'; s: number; a: number; b: number } | { k: 'nv'; nv: NV; opts?: string[]; right?: string; by?: string; heard?: 1; chosen?: string; read?: 1 }) & { sec: Sec };
export type Ses = { d: number; mode: string; cards: Card[]; i: number; rev: number; ok: number; miss: string[]; fresh: string[]; nvOk?: 'ear' | 'read'; early?: 1 };

export async function buildDay(): Promise<Ses> {
  const byId = await itemById();
  const day = dayNum(); rollDay();
  const due = dueList(byId, day), room = Math.max(0, CAP - (state.day.rv || 0)), cards: Card[] = [];
  for (const id of due.slice(0, room)) { const q = await makeQ(id); if (q) cards.push({ k: 'q', q, sec: 'remember' }); }
  const V = await nextVerses(), N = budget(due.length);
  if (V) {
    V.vs.forEach((x, i) => cards.push({ k: 'verse', s: V.s, v: x.n, sec: 'verse', ...(i === V.vs.length - 1 ? { last: 1 as const } : {}) }));
    const nw = await newWords(N, V.s, V.vs);
    nw.forEach((w) => cards.push({ k: 'word', id: w.id, p: w.p, from: w.from, sec: 'words' }));
    cards.push(...(await practice(nw.map((w) => w.id), new Map(nw.map((w) => [w.id, w.p])))));
    cards.push({ k: 'again', s: V.s, a: V.vs[0].n, b: V.vs[V.vs.length - 1].n, sec: 'practice' });
  }
  for (const nv of await newVerses(1)) cards.push({ k: 'nv', nv, sec: 'new' });
  return { d: day, mode: 'day', cards, i: 0, rev: 0, ok: 0, miss: [], fresh: [] };
}
/** Two rounds on words just taught: see it, then (after all the others) hear it or find it in another verse. */
async function practice(ids: string[], at: Map<string, Place>): Promise<Card[]> {
  const out: Card[] = [];
  for (const id of shuffle(ids)) { const q = await makeQ(id, { mode: 'read', place: at.get(id), first: true }); if (q) out.push({ k: 'q', q, sec: 'practice' }); }
  for (const id of shuffle(ids)) { const q = await makeQ(id, { mode: 'ear', first: true, salt: 1 }); if (q) out.push({ k: 'q', q, sec: 'practice' }); }
  return out;
}
export async function buildExtra(mode: string): Promise<Ses> {
  const byId = await itemById();
  const day = dayNum(), cards: Card[] = []; let early: 1 | undefined;
  if (mode === 'review') {
    let ids = dueList(byId, day).slice(0, 20);
    if (!ids.length) { early = 1; ids = Object.entries(state.w).filter(([id]) => byId.has(id)).sort((a, b) => a[1].b - b[1].b || a[1].l - b[1].l).slice(0, 15).map(([id]) => id); }
    for (const id of shuffle(ids)) { const q = await makeQ(id, { salt: early ? 2 : 0 }); if (q) cards.push({ k: 'q', q, sec: 'remember' }); }
  } else if (mode === 'ear') {
    early = 1; setQuiet(false);
    for (const id of shuffle(Object.keys(state.w).filter((x) => x.startsWith('l:')))) { if (cards.length >= 12) break; const q = await makeQ(id, { mode: 'ear', salt: Math.floor(Math.random() * 5) }); if (q?.mode === 'ear') cards.push({ k: 'q', q, sec: 'remember' }); }
  } else if (mode === 'verses') for (const nv of await newVerses(4)) cards.push({ k: 'nv', nv, sec: 'new' });
  else if (mode === 'phrases') {
    for (const id of dueList(byId, day).filter((x) => x.startsWith('ph:')).slice(0, 12)) { const q = await makeQ(id); if (q) cards.push({ k: 'q', q, sec: 'remember' }); }
    const fresh = (await phrases()).filter((x) => x.gl && !state.w[x.id]).slice(0, 3);
    for (const x of fresh) cards.push({ k: 'word', id: x.id, p: (await places(byId.get(x.id)!))[0], from: 'ph', sec: 'words' });
    for (const x of shuffle(fresh)) { const q = await makeQ(x.id, { mode: 'read', first: true }); if (q) cards.push({ k: 'q', q, sec: 'practice' }); }
  }
  return { d: day, mode, cards, i: 0, rev: 0, ok: 0, miss: [], fresh: [], ...(early ? { early } : {}) };
}

/** A missed word is asked again a few cards later, in the same section (at most 3 times). */
export function askAgain(S: Ses, c: Card & { k: 'q' }, byId: Map<string, Item>) {
  const q = c.q; let end = S.i + 1; while (end < S.cards.length && S.cards[end].sec === c.sec && S.cards[end].k !== 'again') end++;
  if (S.cards.filter((x) => x.k === 'q' && x.q.id === q.id && x.q.again).length >= 3) return;
  S.cards.splice(Math.min(end, S.i + 5), 0, { k: 'q', sec: c.sec, q: { ...q, mode: q.mode === 'reverse' ? 'reverse' : byId.get(q.id)!.hm || /^(p|pr):/.test(q.id) ? 'recall' : 'read', opts: shuffle(q.opts), again: 1, chosen: undefined, ready: undefined, ...(q.first ? { first: 1 as const } : {}) } });
}
