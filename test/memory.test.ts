// @ts-nocheck
// The memory rules, one by one.
import { beforeAll, beforeEach, expect, test } from 'vitest';
import { setup, goto } from './fake';
setup(); let S, M, A, D, P;
beforeAll(async () => { S = await import('../src/scripts/store'); M = await import('../src/scripts/memory'); A = await import('../src/scripts/ask'); D = await import('../src/scripts/data'); P = await import('../src/scripts/plan'); });
beforeEach(() => { goto(100); S.replace(S.blank()); });
const w = (id) => S.state.w[id];
test('remembered needs three right answers on different days, over a week or more', () => {
  M.learn('a', 100); expect(w('a').due).toBe(101); expect(S.isKnown('a')).toBe(false);
  M.answer('a', true, 101); expect(S.isKnown('a')).toBe(false); expect(w('a').due).toBe(103);
  M.answer('a', true, 103); expect(S.isKnown('a')).toBe(false); expect(w('a').due).toBe(108); M.answer('a', true, 108); expect(S.isKnown('a')).toBe(true);
});
test('one right answer after a long gap makes the gap longer, but does not count as remembered', () => {
  M.learn('a', 100); M.answer('a', true, 130); expect(w('a').due - 130).toBeGreaterThan(5); expect(S.isKnown('a')).toBe(false);
});
test('a miss brings it back tomorrow and it no longer counts as remembered', () => {
  S.state.w.a = { b: 4, due: 100, f: 50, l: 70, n: 5, m: 0 }; M.answer('a', false, 100);
  expect(w('a')).toMatchObject({ b: 2, due: 101, x: 2, m: 1 }); expect(S.isKnown('a')).toBe(false);
});
test('extra practice: a right answer before the due day changes nothing, a miss does', () => {
  S.state.w.a = { b: 3, due: 110, f: 50, l: 98, n: 5, m: 0 }; const b = { ...w('a') };
  M.review('a', true, 100, true); expect(w('a')).toEqual(b); M.review('a', false, 100, true); expect(w('a').due).toBe(101);
});
test('new words slow down while reviews wait, never to zero', () => { S.state.lessonDays = {}; expect([0, 15, 20, 30, 45, 400].map((d) => M.budget(d, 5, 100))).toEqual([5, 5, 3, 2, 1, 1]); S.state.lessonDays = { 98: 2, 99: 2 }; expect([0, 30, 35, 45, 60, 400].map((d) => M.budget(d, 5, 100))).toEqual([5, 5, 3, 2, 1, 1]); expect(M.budget(400, 3)).toBe(1); });
test('the same word is never asked twice on one day by the due list', async () => {
  const byId = await D.itemById(), id = [...byId.keys()][30]; S.state.w[id] = { b: 0, due: 90, f: 80, l: 89, n: 0, m: 0 };
  expect(M.dueList(byId, 100)).toEqual([id]); M.answer(id, false, 100); expect(M.dueList(byId, 100)).toEqual([]);
});
test('questions: four different choices, no second right answer, for the 400 most frequent words in both languages', async () => {
  const all = (await D.items()).filter((x) => x.al == null && x.c).slice(0, 400);
  for (const lang of ['en', 'tr']) { S.state.set.lang = lang; document.documentElement.lang = lang;
    for (const x of all) for (const b of [0, 1, 2, 4]) { S.state.w[x.id] = { b, due: 100, f: 90, l: 95, n: b, m: 0 }; const q = await A.makeQ(x.id); if (!q) continue;
      expect(new Set(q.opts).size, x.id).toBe(4); expect(q.opts.filter((o) => o === q.right).length).toBe(1); expect(q.p.t[q.p.w - (q.p.a || 0)], x.id).toBeTruthy(); }
    for (const x of all) delete S.state.w[x.id]; }
  document.documentElement.lang = 'en';
});
test('verbs: the past form is taught first, present forms and commands are asked after one right answer', async () => {
  const id = 'l:qaAla', forms = async (b, k) => { const o = []; for (let n = 0; n < k; n++) { S.state.w[id] = { b, due: 100, f: 90, l: 95, n, m: 0 }; o.push((await A.makeQ(id, { mode: 'recall' })).p.f.split('|')[0]); } return new Set(o); };
  expect([...(await forms(0, 6))]).toEqual(['PERF']); expect((await forms(3, 8)).size).toBeGreaterThan(1);
});
test('studied verses come back: a right passage later, a missed one in 2 days', () => {
  S.state.lv = { '112:1': 90, '112:2': 90, '113:1': 95 }; M.passagesFromVerses(100); expect(M.duePassages(102).sort()).toEqual(['112:1-2', '113:1-1']);
  M.heardPassage('112:1-2', 1, 100); expect(S.state.pas['112:1-2']).toEqual([1, 130]); M.heardPassage('112:1-2', 2 / 3, 130); expect(S.state.pas['112:1-2']).toEqual([2, 214]); M.heardPassage('112:1-2', 1 / 3, 214); expect(S.state.pas['112:1-2']).toEqual([1, 244]);
});
test('wrong choices for a new verse share its words', async () => {
  goto(100); const all = await D.items(); for (const x of all.filter((y) => y.al == null && y.c).slice(0, 120)) S.state.w[x.id] = { b: 2, due: 120, f: 50, l: 95, n: 3, m: 0 };
  for (const x of await P.newVerses(20)) { const near = await P.lookalikes(x.s, x.v); expect(near.length, `${x.s}:${x.v}`).toBeGreaterThanOrEqual(3); expect(near).not.toContainEqual([x.s, x.v]); }
});
test('new verses hold at most one word you were not taught', async () => {
  goto(100); const all = await D.items(); for (const x of all.filter((y) => y.al == null && y.c).slice(0, 150)) S.state.w[x.id] = { b: 2, due: 120, f: 50, l: 95, n: 3, m: 0 };
  const nv = await P.newVerses(20); expect(nv.length).toBe(20); for (const x of nv) expect(x.unknown.length).toBeLessThanOrEqual(1);
});
