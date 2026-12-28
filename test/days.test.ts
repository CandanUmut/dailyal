// @ts-nocheck
// The daily program, day by day, on the real data and the real session builder (rule in CLAUDE.md: at least 90 days before calling it done).
import { beforeAll, expect, test, vi } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { setup, goto, rng } from './fake';
setup();
const D0 = 20600;
let M: any, OLD4 = '';
beforeAll(async () => { goto(D0); const store = await import('../src/scripts/store'); M = { ...store, ...(await import('../src/scripts/memory')), ...(await import('../src/scripts/build')), ...(await import('../src/scripts/ask')), ...(await import('../src/scripts/data')), ...(await import('../src/scripts/progress')), ...(await import('../src/scripts/coverage')) }; Object.defineProperty(M, 'state', { get: () => store.state }); });

/** A learner whose memory fades: the chance of a right answer falls with the time since the last look, and more slowly after each right answer. */
async function live(days: number, first: number, skip: number, seed: number, log = false, /** chance of the second lesson */ two = 1) {
  const R = rng(seed), st = () => M.state, byId = await M.itemById(); vi.spyOn(Math, 'random').mockImplementation(R);
  const vr = await M.vreq(), ss = await M.surahs(), texts = new Set(); const half = new Map<string, number>(), taught: string[] = [], out: any = { due: [], cards: [], ids: new Map(), same: 0, nv: [0, 0], main: 0, small: 0 }; let last = '';
  for (const id of Object.keys(st().w)) half.set(id, 1.5 * 2 ** st().w[id].b);
  for (let d = first; d < first + days; d++) {
    if (R() < skip) continue; goto(d); M.rollDay();
    out.due.push(M.dueList(byId, d).length); const news: string[] = [];
    for (let L = 0; L < M.DAILY; L++) { if (L && R() >= two) break; const plan = await M.planLesson(d); out.min = [...(out.min || []), plan.min]; const S = await M.buildDay(); let n = 0;
    // Different exercises: never more than two of the same look in a row in the lesson as it was made.
    { const l = S.cards.map((c: any) => (c.k === 'q' ? M.look(c.q) : c.k)); let run = 1; out.looks ||= {}; out.kinds = [...(out.kinds || []), new Set(l.filter((x: string) => !['word', 'verse', 'forms'].includes(x))).size]; l.forEach((x: string, i: number) => { out.looks[x] = (out.looks[x] || 0) + 1; run = i && l[i - 1] === x ? run + 1 : 1; if (run > 2 && S.cards[i].k === 'q') out.rows = [...(out.rows || []), x]; }); }
    for (S.i = 0; S.i < S.cards.length; S.i++) {
      const c = S.cards[S.i]; n++;
      if (c.k === 'verse') { st().lv[`${c.s}:${c.v}`] = d; if (c.last) out.fresh = (out.fresh || 0) + 1; } if (c.k === 'who') out.who = (out.who || 0) + 1;
      if (c.k === 'word' && c.from === 'again') { expect(st().w[c.id].m).toBeGreaterThan(3); out.hard = (out.hard || 0) + 1; }
      if (c.k === 'word' && c.from !== 'again') { M.learn(c.id, d); half.set(c.id, 1.6); news.push(c.id); expect(taught).not.toContain(c.id); taught.push(c.id); if (/^(p|pr):|#/.test(c.id)) out.small++; else out.main++; expect(c.p.t.length).toBeGreaterThan(0); }
      if (c.k === 'q') {
        expect(c.q.p.t.length).toBeGreaterThan(0); expect(new Set(c.q.opts).size).toBe(c.q.opts.length); expect(c.q.opts.length).toBeGreaterThanOrEqual(c.q.first && Object.keys(M.state.w).length < 14 ? 3 : 4); // three only in the very first lessons expect(c.q.opts).toContain(c.q.right);
        const m = st().w[c.q.id], h = half.get(c.q.id) || 1.5, pr = c.q.first || c.q.again ? 0.92 : Math.max(0.25, 0.25 + 0.75 * 2 ** (-(d - m.l) / h)), ok = R() < pr; if (!c.q.first && !c.q.again) { out.rv = (out.rv || 0) + 1; if (ok) out.rt = (out.rt || 0) + 1; }
        expect(M.given.has(c.q.id)).toBe(false); if (c.q.os) { const o = c.q.hear || c.q; expect(Object.keys(c.q.os).sort()).toEqual([...o.opts].sort()); expect(c.q.p.t[c.q.p.w - (c.q.p.a || 0)]).toBe(o.right); if (c.q.mode === 'gap') expect(c.q.p.t.filter((t: string) => c.q.opts.includes(t))).toEqual([c.q.right]); } if (c.q.mode === 'listen') expect(c.q.first).toBe(1);
        if (!c.q.first && !c.q.again) { M.review(c.q.id, ok, d); half.set(c.q.id, ok ? h * 2.1 : Math.max(1.5, h * 0.6)); }
        if (!ok) M.askAgain(S, c, byId);
      }
      if (c.k === 'start') continue;
      if (c.k === 'match') { expect(c.ids.length).toBeGreaterThan(3); expect(new Set(c.ids).size).toBe(c.ids.length); expect([...c.r].sort()).toEqual(c.ids.map((_: string, i: number) => i)); }
      if (c.k === 'find') { out.back = (out.back || 0) + 1; if (c.today) M.studiedPassage(c.s, c.a, c.b, d); else { const parts = (c.pz ? 2 : c.qs.length) + (c.ear ? 1 : 0); let good = 0; for (let k = 0; k < parts; k++) if (R() < 0.75) good++; M.heardPassage(c.key, good / parts, d); } expect(c.ear === undefined || (new Set(c.ear.opts).size === 4 && c.ear.opts.includes(c.ear.right))).toBe(true); }
      if (c.k === 'q') M.sawVerse(c.q.p.s, c.q.p.v); if (c.k === 'word') M.sawVerse(c.p.s, c.p.v);
      if (c.k === 'nv') {
        const key = `${c.nv.s}:${c.nv.v}`, V = vr[ss[c.nv.s - 1].start + c.nv.v - 1].join('|'), old = st().nv[key]; let all = R() < 0.75;
        if (c.nv.back) expect(old).toBeTruthy(); else { expect(st().sv[key]).toBeUndefined(); expect(texts.has(V)).toBe(false); texts.add(V); out.nv[c.nv.unknown.length]++; }
        for (const f of c.finds) { const m = f.id ? st().w[f.id] : undefined, h = half.get(f.id) || 1.5, ok = R() < (m ? Math.max(0.3, 0.3 + 0.7 * 2 ** (-(d - m.l) / h)) : 0.5); all &&= ok; if (m && m.due <= d && m.l < d) { M.review(f.id, ok, d); out.inv = (out.inv || 0) + 1; out.rv = (out.rv || 0) + 1; if (ok) out.rt = (out.rt || 0) + 1; half.set(f.id, ok ? h * 2.1 : Math.max(1.5, h * 0.6)); } }
        if (old) { st().nv[key] = [old[0], old[1], old[2], d, all ? 1 : 0, (old[5] || 0) + 1]; out.again = (out.again || 0) + 1; } else st().nv[key] = [d, all ? 1 : 0, 0];
      }
    }
    M.lessonDone(S, d); out.cards.push(n); }
    const key = news.join(); if (key && key === last) out.same++; last = key; out.days = (out.days || 0) + 1;
    if (log && (d - first) % 10 === 9) { const c = M.counts(), o = await M.overview(); console.log(`day ${d - first + 1}: due ${out.due.at(-1)} cards ${out.cards.at(-1)} remembered ${c.rem} solid ${c.solid} learning ${c.learning} all ${(o.all * 100).toFixed(0)}% main ${(o.main * 100).toFixed(0)}% clear verses ${o.clear}`); }
  }
  vi.mocked(Math.random).mockRestore(); out.end = first + days - 1; out.right = Math.round((100 * out.rt) / out.rv) + '%'; out.really = Math.round(Object.entries(st().w).reduce((a, [id, m]) => a + 2 ** (-(out.end + 1 - m.l) / (half.get(id) || 1.5)), 0)); out.taught = taught; return out;
}
const never = (day: number) => Object.values(M.state.w).filter((m: any) => m.n === 0 && day - m.f > 10).length;

test('a new learner, 120 days, misses 1 day in 7: no word taught twice, reviews keep up, words stay', async () => {
  M.replace(M.blank()); M.state.mig = 4;
  const r = await live(120, D0, 1 / 7, 7, true), c = M.counts();
  // The seven surahs said in most prayers: nearly all their main words are taught, also the rare ones.
  { const { items, surah, canonOf } = await import('../src/scripts/data'), all = await items(), left: string[] = []; let n = 0;
    for (let q = 108; q <= 114; q++) for (const V of await surah(q)) for (const w of V.w) for (const ix of w[0]) { const y = canonOf(all, all[ix]); if (y.k !== 'l' || y.id.includes('#')) continue; if (M.given.has(y.id)) continue; n++; if (!r.taught.includes(y.id)) left.push(y.ar); }
    console.log('PRAYED', n - left.length, 'of', n, 'left:', left.join(' ')); expect(left.length / n).toBeLessThan(0.1); }
  console.log('FIRST', r.taught.slice(0, 50).join(' ')); for (const id of ['l:min#P', 'l:fiY#P']) expect(r.taught.indexOf(id)).toBeLessThan(25);
  console.log('NEW', JSON.stringify({ min: [Math.min(...r.min), Math.max(...r.min)], right: r.right, really: r.really, lastDue: r.due.at(-1), rem: c.rem, taught: r.taught.length, main: r.main, small: r.small, nv: r.nv, hard: r.hard, inVerses: r.inv, retried: r.again, back: r.back, waitingPassages: M.duePassages(r.end).length, verses: Object.keys(M.state.lv).length, maxDue: Math.max(...r.due), cards: [Math.min(...r.cards), Math.max(...r.cards)] }), c);
  expect(r.same).toBe(0); expect(Math.max(...r.due)).toBeLessThan(110); expect(r.due.slice(-20).reduce((a, b) => a + b) / 20).toBeLessThan(75); expect(never(r.end)).toBe(0);
  expect(M.duePassages(r.end).length).toBeLessThan(15);
  // Most study days bring new verses of the surah, and questions about who is doing it.
  console.log('SURAH', r.fresh, 'WHO', r.who, 'of', r.days); expect(r.fresh / r.days).toBeGreaterThan(0.6); expect(r.who).toBeGreaterThan(80);
  expect(r.main).toBeGreaterThan(r.small); expect(c.rem).toBeGreaterThan(180); expect(Math.max(...r.cards)).toBeLessThan(55); expect(Math.max(...r.min)).toBeLessThanOrEqual(10);
}, 60000);

test('old progress: nothing is lost, the backlog shrinks, 90 days', async () => {
  const f = new URL('./v3-day37.json', import.meta.url); expect(existsSync(f)).toBe(true);
  const old = JSON.parse(readFileSync(f, 'utf8')), day = Math.max(...Object.keys(old.lessonDays).map(Number)) + 1; goto(day);
  M.replace(M.normalize(old)); const words = Object.keys(old.met).length;
  const n = await (await import('../src/scripts/progress')).ready(); OLD4 = JSON.stringify(M.state); const c0 = M.counts(), due0 = M.dueList(await M.itemById(), day).length;
  expect(Object.keys(M.state.w).length).toBeGreaterThanOrEqual(words - 5); expect(M.state.lv).toEqual(old.lv); expect(M.state.r).toEqual(old.r);
  const r = await live(90, day, 1 / 7, 11, true), c = M.counts(); let k = r.due.findIndex((x: number) => x <= 25);
  console.log('OLD', JSON.stringify({ right: r.right, really: r.really, k, lastDue: r.due.at(-1), hard: r.hard, inVerses: r.inv, retried: r.again, back: r.back, waitingPassages: M.duePassages(r.end).length, main: r.main, small: r.small, rem: c.rem, solid: c.solid, due30: r.due[29], due60: r.due[59] }), n, 'of', words, c0, 'waiting', due0, 'caught up after', k, 'study days', { main: r.main, small: r.small, cards: Math.max(...r.cards) }, c);
  expect(never(r.end)).toBe(0); expect(M.duePassages(r.end).length).toBeLessThan(15); expect(r.due.slice(-10).reduce((a, b) => a + b) / 10).toBeLessThan(due0 / 2); expect(c.rem).toBeGreaterThan(c0.rem + 80);
}, 60000);

/** Different habits: the lesson split must work for someone who does only one lesson a day. */
for (const [name, two] of [['one lesson a day', 0], ['two lessons on half of the days', 0.5]] as const) for (const old of [false, true]) test(`${old ? 'old progress' : 'a new learner'}, ${name}, 120 days`, async () => {
  let day = D0; if (old) { const o = JSON.parse(readFileSync(new URL('./v3-day37.json', import.meta.url), 'utf8')); day = Math.max(...Object.keys(o.lessonDays).map(Number)) + 1; goto(day); M.replace(JSON.parse(OLD4)); } else { goto(D0); M.replace(M.blank()); M.state.mig = 4; }
  const c0 = M.counts(), r = await live(120, day, 1 / 7, 5, false, two), c = M.counts(), min = r.min.slice(5).sort((a, b) => a - b);
  console.log('LOOKS', old ? 'OLD' : 'NEW', two, JSON.stringify(r.looks), 'three in a row', JSON.stringify((r.rows || []).reduce((a: any, x: string) => ({ ...a, [x]: (a[x] || 0) + 1 }), {})), 'kinds per lesson', Math.min(...r.kinds.slice(3)), r.kinds.sort((a: number, b: number) => a - b)[r.kinds.length >> 1]);
  console.log('HABIT', old ? 'OLD' : 'NEW', two, JSON.stringify({ lessons: r.min.length, days: r.days, right: r.right, really: r.really, fresh: r.fresh, rem: c.rem, solid: c.solid, learning: c.learning, taught: r.taught.length, nv: r.nv, verses: Object.keys(M.state.lv).length, who: r.who, back: r.back, waitingPassages: M.duePassages(r.end).length, due: [0, 14, 29, 59, 89, r.due.length - 1].map((k) => r.due[k]), min: [min[0], min[min.length >> 1], min.at(-1)], cards: [Math.min(...r.cards), Math.max(...r.cards)] }), 'from', c0);
  expect(never(r.end)).toBe(0); expect(c.rem).toBeGreaterThan(c0.rem + 60); expect(Math.max(...r.min)).toBeLessThanOrEqual(10); expect(M.duePassages(r.end).length).toBeLessThan(15); expect(r.nv[0] + r.nv[1]).toBeGreaterThan(r.days / 4);
}, 60000);
