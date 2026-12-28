// The daily lesson over 120 days, with the real data: no word may be taught twice (Umut saw فَإِنَّمَا every day from lesson 28 on).
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';

const G = globalThis;
G.localStorage = { getItem: () => null, setItem: () => {} };
G.document = { body: { dataset: { base: '/' } }, documentElement: { lang: 'en', dataset: {} }, querySelector: () => null, querySelectorAll: () => [], addEventListener: () => {} };
G.location = { search: '' };
G.fetch = async (u) => ({ ok: true, json: async () => JSON.parse(readFileSync('public/' + u.slice(1), 'utf8')) });

let m;
beforeAll(async () => { m = { ...(await import('../src/scripts/lesson')), ...(await import('../src/scripts/data')), ...(await import('../src/scripts/store')) }; });
beforeEach(async () => { (await import('../src/scripts/store')).replace((await import('../src/scripts/store')).blank()); });

/** Does one lesson the way finishLesson() does; returns the taught places ("s:v:i") and their first dictionary forms. */
async function day(d) {
  const { state } = await import('../src/scripts/store'), all = await m.items(), L = (await m.nextLesson());
  const places = [], forms = [];
  for (const tk of L.teach) {
    const w = (await m.surah(tk.s))[tk.v - 1].w[tk.i], id = `${tk.s}:${tk.v}:${tk.i}`;
    places.push(id); forms.push(w[0].map((x) => all[x]).filter((x) => x.k === 'l').map((x) => x.id).join('+') || all[w[0][0]].id);
    state.r['t:' + id] ||= { b: 0, due: d + 1, n: 1, f: d };
    m.markMet(tk, w, all, d);
  }
  L.verses.forEach((n, k) => { if (!(L.partial && k === L.verses.length - 1)) state.lv[`${L.s}:${n}`] = d; });
  return { L, places, forms };
}

describe.skipIf(!existsSync('public/data/items.json'))('daily lesson', () => {
  it('never teaches the same word twice in 120 days', async () => {
    const places = new Set(), forms = new Set();
    for (let d = 1; d <= 120; d++) {
      const x = await day(d);
      for (const p of x.places) { expect(places.has(p), `day ${d}: ${p} again`).toBe(false); places.add(p); }
      for (const f of x.forms) { expect(forms.has(f), `day ${d}: ${f} again`).toBe(false); forms.add(f); }
    }
  });
  it('does not offer a stuck word again to someone whose saved progress has it (79:13 فَإِنَّمَا)', async () => {
    const { state } = await import('../src/scripts/store');
    for (let d = 1; d <= 37; d++) await day(d);
    delete state.met['l:maA#PREV']; // progress saved by the old version
    expect(state.r['t:79:13:0']).toBeTruthy();
    expect((await m.nextLesson()).teach.some((tk) => tk.s === 79 && tk.v === 13 && tk.i === 0)).toBe(false);
  });
});
