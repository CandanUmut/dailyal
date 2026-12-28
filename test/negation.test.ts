import { readFileSync } from 'node:fs';
import { test, expect } from 'vitest';
import { agreesTr } from '../src/scripts/agree.mjs';
const read = (f: string) => JSON.parse(readFileSync(`public/data/${f}`, 'utf8'));

test('Turkish: a verb that carries the "not" of لَا is marked, and لَا shows it', () => {
  const V = read('s/3.json')[31], i = V.w.findIndex((w: unknown[]) => w[1] === 'sevmez');
  expect(i).toBeGreaterThan(0); expect(V.w[i][6]).toBe(1); expect(V.w[i - 1][1]).toBe('(olumsuz)');
});
test('Turkish: the verse a frequent verb is taught with never says the opposite', () => {
  const items = read('items.json'), bad: string[] = [];
  items.slice(0, 1000).forEach((x: { id: string; pos: string; al?: number; r: number; ar: string; c?: { tr: string } }, i: number) => {
    if (x.pos !== 'V' || x.al != null) return; const p = read(`x/${Math.floor(i / 25)}.json`)[i]?.[0]; if (!p) return;
    const g = p.g[p.w - (p.a || 0)][1] || ''; if (/\p{L}m[ae]z|\p{L}m[ae]d[ıi]|\p{L}m[ae]y[ıi]n/iu.test(g) && agreesTr(x.c?.tr, g)) bad.push(`${x.ar} ${p.s}:${p.v} ${g}`);
  });
  expect(bad).toEqual([]);
});
