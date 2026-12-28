// Opens saved progress. The first time after the update it moves v3 progress to the new memory (nothing is thrown away:
// the old records stay in the save, and an untouched copy is kept under BACKUP).
import { state, save, KEY, replace, normalize } from './store';
import { items, surah, itemById, canonOf, type Item } from './data';
import { migrate, passagesFromVerses } from './memory';
import { dayNum } from './util';
export const BACKUP = 'fahm-backup-before-v4';
let p: Promise<number> | null = null;
export const ready = () => (p ||= run().then((n) => { passagesFromVerses(dayNum()); return n; }));
async function run() {
  if (state.mig === 4) return 0;
  const has = Object.keys(state.r).length + Object.keys(state.met).length;
  if (!has) { state.mig = 4; return 0; }
  try { const raw = localStorage.getItem(KEY); if (raw && !localStorage.getItem(BACKUP)) localStorage.setItem(BACKUP, raw); } catch { /* no room: the old records stay in the save anyway */ }
  const all = await items(), byId = await itemById();
  const toks = Object.keys(state.r).filter((k) => k.startsWith('t:')).map((k) => k.split(':').slice(1).map(Number));
  const vs = new Map(await Promise.all([...new Set(toks.map((x) => x[0]))].map(async (s) => [s, await surah(s)] as const)));
  const tokItem = (s: number, v: number, i: number) => { const w = vs.get(s)?.[v - 1]?.w[i]; if (!w) return undefined; return (w[0].map((x) => all[x]).find((x) => x.k === 'l') || all[w[0][0]])?.id; };
  const canon = (id: string) => { const x = byId.get(id) as Item | undefined; return x ? canonOf(all, x).id : id; };
  const n = migrate(state, tokItem, canon, dayNum());
  save();
  return n;
}
/** Go back to the copy made before the update (Settings). It is moved over again on the next page. */
export function restoreOld() { const raw = localStorage.getItem(BACKUP); if (!raw) return false; replace(normalize(JSON.parse(raw))); save(); return true; }
