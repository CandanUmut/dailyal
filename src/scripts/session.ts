// The study session (v4). One card at a time, one button to go on; you can leave at any card and come back to it.
//   Remember (up to 25 reviews) → Your surah (next verses) → New words → Practise → A new verse
// The same page also runs extra practice: ?m=review | ear | verses | phrases.
import { state, save, rollDay, bump } from './store';
import { itemById, surah, surahs, TRANSLATORS, type Item, type Place, type Verse, type Surah } from './data';
import { buildDay, buildExtra, askAgain, type Sec, type Card, type Ses } from './build';
import { ready } from './progress';
import { review, learn, counts, CAP } from './memory';
import { mean, face, listening, setQuiet } from './ask';
import { playVerse, playRange, playWord, clipOf, stop as stopAudio, playing, SPEEDS } from './audio';
import { line, light } from './line';
import { checkSet, similar, trText, trName, rangeOnce } from './trans';
import { openWordSheet } from './sheet';
import { t, lang, num, pick, type Key } from './i18n';
import { $, base, esc, dayNum, shuffle, toast, ICON_PLAY, ICON_PAUSE } from './util';

const SKEY = 'fahm-session';
const SECN: Record<Sec, Key> = { remember: 'sRemember', verse: 'sVerseStep', words: 'sWordsStep', practice: 'sPractice', new: 'sNew' };

let shown = -1;
let S: Ses, byId: Map<string, Item>, ss: Surah[], textShown = false, busy = false;
const mode = new URLSearchParams(typeof location === 'undefined' ? '' : location.search).get('m') || 'day';
const store = () => { if (mode === 'day') try { localStorage.setItem(SKEY, JSON.stringify(S)); } catch { /* private mode */ } };
export const saved = (): { left: number } | null => { try { const x = JSON.parse(localStorage.getItem(SKEY) || 'null') as Ses | null; return x && x.d === dayNum() && x.i > 0 && x.i < x.cards.length ? { left: x.cards.length - x.i } : null; } catch { return null; } };

// ---------- drawing ----------
const pBtn = (a: string, label: string, big = false) => `<button class="play ${big ? 'xl' : ''}" data-a="${a}" aria-label="${esc(label)}">${ICON_PLAY}</button>`;
const speeds = () => `<div class="chips" role="group" aria-label="${t('speedL')}">${SPEEDS.map((x) => `<button class="chip" data-a="speed" data-v="${x}" aria-pressed="${(state.set.speed || 1) === x}">${x}×</button>`).join('')}</div>`;
const dock = (a: string, label: string, dis = false) => `<div class="dock"><button class="btn pri big" data-a="${a}" ${dis ? 'disabled' : ''}>${label}</button></div>`;
const fullTr = (p: Place) => (lang() === 'tr' ? null : state.set.en === 113 ? p.r : p.en);
const lenOf = (x: Item) => x.len || 1;
const placeLine = (p: Place, x: Item, o: { gloss?: boolean; mark?: boolean } = {}) => line(p.t, { from: p.a, total: p.n, key: `${p.s}:${p.v}`, ...(o.mark !== false ? { mark: [p.w, lenOf(x)] } : {}), ...(o.gloss ? { g: p.g, show: () => true } : {}) });
const arTr = (s: string) => `<span class="ar">${esc(s)}</span>`;
const rootMate = (x: Item) => { if (!x.root) return null; for (const id of Object.keys(state.w)) { const y = byId.get(id); if (y && y.id !== x.id && y.root === x.root && y.ar !== x.ar && mean(y)) return y; } return null; };
const partFace = (x: Item) => (x.k === 'pr' ? x.ar.split(' · ').pop()! : x.ar);

function head() {
  const secs = [...new Set(S.cards.map((c) => c.sec))], cur = S.cards[S.i];
  const seg = secs.map((s) => { const ix = S.cards.map((c, i) => (c.sec === s ? i : -1)).filter((i) => i >= 0), dn = ix.filter((i) => i < S.i).length; return `<i style="flex:${Math.max(3, Math.sqrt(ix.length) * 2)}"><b style="width:${(100 * dn) / ix.length}%"></b></i>`; }).join('');
  const inSec = cur ? S.cards.filter((c) => c.sec === cur.sec) : [], k = cur ? inSec.indexOf(cur) + 1 : 0;
  return `<header class="shead"><a class="x" href="${base()}${mode === 'day' ? '' : 'words/'}" aria-label="${t('close4')}">✕</a><div class="segs" role="img" aria-label="${cur ? `${t(SECN[cur.sec])} ${t('stepOf', { k, n: inSec.length })}` : ''}">${seg}</div></header>${cur ? `<p class="slab"><b>${t(SECN[cur.sec])}</b><span>${t('stepOf', { k, n: inSec.length })}</span></p>` : ''}`;
}

function cardQ(c: Card & { k: 'q' }) {
  const q = c.q, x = byId.get(q.id)!, ans = q.chosen != null, ok = q.chosen === q.right, ph = x.k === 'ph', part = x.k === 'p' || x.k === 'pr';
  const title = ph ? t('qPhrase') : q.mode === 'read' ? t('qRead') : q.mode === 'ear' ? t('qEar') : q.mode === 'reverse' ? t('qReverse') : part ? t('qRecallPart', { x: '§' }).replace('§', arTr(partFace(x))) : t('qRecall');
  let top = '';
  if (q.mode === 'ear' && !ans) top = `<div class="tablet"><div class="earbox">${pBtn('word', t('playAgain'), true)}</div></div>`;
  else if (q.mode === 'reverse') top = ans ? `<div class="tablet"><p class="word">${esc(face(x))}</p><p class="tm">${esc(mean(x))}</p></div>` : `<div class="tablet"><p class="ask-mean">${esc(mean(x))}</p></div>`;
  else if (q.mode === 'recall' && !ans) top = `<div class="tablet">${placeLine(q.p, x)}</div>`;
  else top = `<div class="tablet"><p class="word ${ph ? 'ph' : ''}">${esc(ph ? x.ar : part ? partFace(x) : q.first && c.sec === 'practice' ? q.p.t[q.p.w - (q.p.a || 0)] : x.ar)}</p>${ans ? `<p class="tm">${esc(mean(x))}</p>` : ''}</div>`;
  let h = `<h1 class="ask">${title}</h1>${top}`;
  if (!ans && q.mode === 'recall' && !q.ready && !q.first) return h + `<p class="think">${t('think')}</p>` + dock('ready', t('showChoices'));
  if (!ans) {
    h += `<div class="opts ${q.mode === 'reverse' ? 'two' : ''}">${q.opts.map((o, i) => `<button class="opt ${q.mode === 'reverse' ? 'arab' : ''}" ${q.mode === 'reverse' ? 'lang="ar"' : ''} data-a="ans" data-k="${i}">${esc(o)}</button>`).join('')}</div>`;
    if (q.mode === 'ear') h += `<p class="center"><button class="linkbtn" data-a="quiet">${t('cantListen')}</button></p>`;
    return h;
  }
  const m = state.w[q.id], gap = m ? m.due - dayNum() : 1;
  h += `<div class="fb ${ok ? 'good' : 'no'}" role="status"><b>${ok ? '✓ ' + t('right') : t(q.mode === 'reverse' ? 'wrongIsAr' : 'wrongIs')}${ok ? '' : ` <span class="${q.mode === 'reverse' ? 'ar' : ''}">${esc(q.right)}</span>`}</b><span class="note">${ok ? (q.first || q.again || S.early ? '' : gap <= 1 ? t('nextIn1') : t('nextIn', { n: gap })) : `${t('youChose', { x: '§' }).replace('§', q.mode === 'reverse' ? arTr(q.chosen!) : esc(q.chosen!))} · ${q.first || q.again || S.early ? t('comesBackSoon') : t('comesBack')}`}</span></div>`;
  h += proof(q.p, x);
  return h + dock('next', t('next'));
}
/** The word in its verse, with the meaning there and the translation. */
function proof(p: Place, x: Item) {
  const g = p.g.slice(p.w - (p.a || 0), p.w - (p.a || 0) + lenOf(x)).map((y) => y[lang() === 'tr' ? 1 : 0]).filter(Boolean).join(' '), tr = fullTr(p);
  return `<div class="proof">${placeLine(p, x)}<p><b>${esc(p.t.slice(p.w - (p.a || 0), p.w - (p.a || 0) + lenOf(x)).join(' ')) && t('hereMeans', { x: esc(g) })}</b></p>${tr ? `<p class="tl">${esc(tr)}</p>` : lang() === 'tr' ? `<p class="tl" data-trk="${p.s}:${p.v}"></p>` : ''}<div class="prow">${pBtn('verse', t('hearVerse'))}<span class="note">${esc(ss[p.s - 1][lang() === 'tr' ? 'tr' : 'tname'])} ${p.s}:${p.v}</span></div></div>`;
}
function cardVerse(c: Card & { k: 'verse' }, V: Verse, tr: string) {
  const s = ss[c.s - 1];
  return `<h1 class="ask">${esc(lang() === 'tr' ? s.tr : s.tname)} <span class="note">${c.s}:${c.v}</span></h1>${S.cards.findIndex((x) => x.k === 'verse') === S.i ? `<p class="note">${t('verseS')}</p>` : ''}<div class="tablet tall">${V.b && V.bt ? `<p class="bas" lang="ar">${esc(V.bt)}</p>` : ''}${line(V.t, { key: `${c.s}:${c.v}`, g: V.w.map((w) => [w[2], w[1]]), show: () => true, end: V.n, cls: 'c' })}</div><p class="tl lead">${esc(tr)}</p><p class="src">${esc(trName())} · ${t('srcAk')}</p><div class="prow">${pBtn('verse', t('listenV'), true)}${speeds()}</div>` + dock('next', t('next'));
}
function cardWord(c: Card & { k: 'word' }) {
  const x = byId.get(c.id)!, p = c.p, ph = x.k === 'ph', part = x.k === 'p' || x.k === 'pr', mate = rootMate(x), tr = fullTr(p);
  const forms = x.k === 'pr' ? x.ar.split(' · ') : null;
  let h = `<h1 class="ask">${t(ph ? 'newPhrase' : part ? 'newPart' : 'newT')}</h1><div class="tablet"><p class="word ${ph ? 'ph' : ''}">${forms ? `${esc(forms[1])}<small>${t('joinedL')}</small>` : esc(x.ar)}</p><p class="tm">${esc(mean(x))}</p><p class="tnote">${t('nTimes', { n: num(x.n) })}</p></div>`;
  if (forms) h += `<p class="note center">${t('alone')}: <span class="ar big-ar">${esc(forms[0])}</span></p>`; else if (part) h += `<p class="note center">${t('attached')}</p>`;
  if (mate) h += `<p class="note center">${t('sameRoot', { w: '§', m: esc(mean(mate).split(',')[0]) }).replace('§', `<span class="ar big-ar">${esc(mate.ar)}</span>`)}</p>`;
  h += `<div class="proof"><span class="lh">${c.from === 'surah' ? t('fromToday') : c.from === 'freq' ? t('fromFreq') : t('inVerse')}</span>${placeLine(p, x, { gloss: true })}${tr ? `<p class="tl">${esc(tr)}</p>` : lang() === 'tr' ? `<p class="tl" data-trk="${p.s}:${p.v}"></p>` : ''}<div class="prow">${part ? '' : `<button class="btn sm" data-a="word">${ICON_PLAY}${t('hearWord')}</button>`}<button class="btn sm" data-a="verse">${ICON_PLAY}${t('hearVerse')}</button></div><p class="src">${p.s}:${p.v} · ${t('srcAk')}</p></div>`;
  return h + dock('next', t('next'));
}
function cardAgain(c: Card & { k: 'again' }, vs: Verse[]) {
  const once = rangeOnce(vs);
  let h = `<h1 class="ask">${t('againT')}</h1><p class="note">${t('againS')}</p><div class="tablet"><div class="earbox">${pBtn('range', t('listenV'), true)}</div></div><div class="center">${speeds()}</div>`;
  h += textShown ? vs.map((V) => `<div class="proof">${line(V.t, { key: `${c.s}:${V.n}`, end: V.n, g: V.w.map((w) => [w[2], w[1]]), show: () => true })}<p class="tl">${esc(once.get(V.n) || '')}</p></div>`).join('') : `<p class="center"><button class="btn quiet" data-a="text">${t('showText')}</button></p>`;
  return h + dock('next', t('next'));
}
function cardNv(c: Card & { k: 'nv' }, V: Verse) {
  const read = c.read || !listening(), ans = c.chosen != null, ok = c.chosen === c.right, key = `${c.nv.s}:${c.nv.v}`;
  let h = `<h1 class="ask">${t('nvT')}</h1>`;
  if (!ans) {
    h += `<p class="note">${read ? t('nvRead') : t('nvS')}</p>`;
    if (c.nv.unknown.length) h += `<p class="help">${t('nvHelp')} ${c.nv.unknown.map((i) => `<span class="ar big-ar">${esc(V.t[i])}</span> = <b>${esc(pick(V.w[i][1], V.w[i][2]))}</b>`).join(' · ')}</p>`;
    h += `<div class="tablet">${read ? line(V.t, { key, end: V.n, cls: 'c' }) : `<div class="earbox">${pBtn('nvplay', t('listenV'), true)}</div>`}</div>`;
    if (!read) h += `<div class="center">${speeds()}</div>`;
    if (read || c.heard) h += `<div class="opts">${c.opts!.map((o, i) => `<button class="opt sm" data-a="nvans" data-k="${i}">${esc(o)}</button>`).join('')}</div><p class="src">${esc(c.by!)}</p>`;
    else h += `<p class="note center">${t('nvListenFirst')}</p>`;
    if (!read) h += `<p class="center"><button class="linkbtn" data-a="nvread">${t('cantListen')}</button></p>`;
    return h;
  }
  h += `<div class="fb ${ok ? 'good' : 'no'}" role="status"><b>${ok ? '✓ ' + t('nvRight') : t('nvWrong')}</b></div><div class="tablet tall">${line(V.t, { key, end: V.n, g: V.w.map((w) => [w[2], w[1]]), show: () => true, cls: 'c' })}</div><p class="tl lead">${esc(c.right!)}</p><p class="src">${esc(c.by!)} · ${t('srcAk')} · ${key}</p><div class="prow">${pBtn('verse', t('listenV'), true)}${speeds()}</div>`;
  return h + dock('next', t('next'));
}
async function cardEnd() {
  const n = Object.values(state.w).filter((m) => m.due <= S.d + 1).length, li = (id: string) => { const x = byId.get(id)!; return `<li><a href="${base()}words/?id=${encodeURIComponent(id)}"><span class="ar la">${esc(partFace(x))}</span><span>${esc(mean(x))}</span></a></li>`; };
  if (!S.cards.length) return `<div class="endbox"><h1 class="h1">${t('emptyT')}</h1><p class="sub">${t('emptyS')}</p><div class="stackb"><a class="btn pri big" href="${base()}">${t('home')}</a></div></div>`;
  let h = `<div class="endbox"><div class="seal" aria-hidden="true">✓</div><h1 class="h1">${mode === 'day' ? t('doneT') : t('doneX')}</h1></div><div class="trio">${S.rev ? `<div><b>${S.rev}</b><span>${t('dRev')}</span></div><div><b>${Math.round((100 * S.ok) / S.rev)}%</b><span>${t('dRight')}</span></div>` : ''}${S.fresh.length ? `<div><b>${S.fresh.length}</b><span>${t(S.fresh.length === 1 ? 'dNew1' : 'dNew')}</span></div>` : ''}</div>`;
  if (S.nvOk) h += `<p class="help">${t('dNvOk', { how: t(S.nvOk === 'ear' ? 'byEar' : 'byRead') })}</p>`;
  if (S.miss.length) h += `<div class="sec"><h2 class="sh">${t('dMissed')}</h2><ul class="list">${S.miss.slice(0, 8).map(li).join('')}</ul></div>`;
  if (S.fresh.length) h += `<div class="sec"><h2 class="sh">${t('dNewL')}</h2><ul class="list">${S.fresh.map(li).join('')}</ul></div>`;
  h += `<p class="note sec">${n > S.fresh.length ? t('dTomorrow', { n: Math.min(n, CAP) }) : t('dTomorrow0')}</p><div class="stackb"><a class="btn pri big" href="${base()}">${t('home')}</a>${mode !== 'ear' && Object.keys(state.w).length > 5 ? `<a class="btn quiet" href="${base()}lesson/?m=ear">${t('moreEar')}</a>` : ''}${mode === 'verses' ? `<a class="btn quiet" href="${base()}lesson/?m=verses">${t('moreNv')}</a>` : ''}</div>`;
  return h;
}

async function prepNv(c: Card & { k: 'nv' }) {
  if (c.opts) return; const vs = await surah(c.nv.s), V = vs[c.nv.v - 1], n = V.t.length;
  // Wrong choices: other verses of the same surah of about the same length (or a neighbouring surah if there are too few).
  let pool = vs.filter((x) => x.n !== V.n); if (pool.length < 12) for (const s of [c.nv.s - 1, c.nv.s + 1]) if (s >= 1 && s <= 114) pool = pool.concat(await surah(s));
  const cand = pool.filter((x) => x.t.length >= 2).sort((a, b) => Math.abs(a.t.length - n) - Math.abs(b.t.length - n)).slice(0, 14), out: Verse[] = [], R = checkSet([V]).texts[0];
  for (const x of shuffle(cand)) { if (out.length === 3) break; const y = checkSet([x]).texts[0]; if (y && similar(y, R) < 0.4 && !out.some((o) => similar(checkSet([o]).texts[0], y) > 0.5)) out.push(x); }
  const set = checkSet([V, ...out]); c.right = set.texts[0]; c.opts = shuffle(set.texts); c.by = TRANSLATORS[set.id].name;
}

async function render() {
  const c = S.cards[S.i], el = $('#lesson')!; let body = '';
  if (!c) body = await cardEnd();
  else if (c.k === 'q') body = cardQ(c);
  else if (c.k === 'verse') { const V = (await surah(c.s))[c.v - 1]; body = cardVerse(c, V, trText(V)); }
  else if (c.k === 'word') body = cardWord(c);
  else if (c.k === 'again') body = cardAgain(c, (await surah(c.s)).slice(c.a - 1, c.b));
  else { await prepNv(c); body = cardNv(c, (await surah(c.nv.s))[c.nv.v - 1]); }
  el.innerHTML = head() + `<div class="cardin ${shown === S.i ? '' : 'new'}">${body}</div>`;
  shown = S.i; el.dataset.card = c ? c.k : 'end';
  for (const e of el.querySelectorAll<HTMLElement>('[data-trk]')) { const [s, v] = e.dataset.trk!.split(':').map(Number); surah(s).then((vs) => { e.textContent = trText(vs[v - 1]); }); }
}

// ---------- sound ----------
async function sound(b: HTMLElement | null, run: () => Promise<boolean>) {
  if (playing() && b?.dataset.on) { stopAudio(); return false; }
  const icon = (on: boolean) => { if (!b) return; if (on) b.dataset.on = '1'; else delete b.dataset.on; const s = b.querySelector('svg'); if (s) s.outerHTML = on ? ICON_PAUSE : ICON_PLAY; };
  icon(true); try { return await run(); } catch (e) { if ((e as Error)?.name === 'NotAllowedError') return false; toast(t('audioBad')); return null; } finally { icon(false); }
}
const lit = (s: number, v: number) => (i: number) => light(`${s}:${v}`, i);
/** Sound that belongs to a card when it opens: the word of a listening question. */
function autoplay() { const c = S.cards[S.i]; if (c?.k === 'q' && c.q.mode === 'ear' && !c.q.chosen) void playEar(c); }
async function playEar(c: Card & { k: 'q' }) {
  const r = await sound($('[data-a="word"]'), () => playWord(c.q.p, lenOf(byId.get(c.q.id)!)));
  if (r === null && S.cards[S.i] === c && !c.q.chosen) { c.q.mode = 'recall'; await render(); } // no connection: ask it by reading instead
}

// ---------- answering ----------
function answered(c: Card & { k: 'q' }, ok: boolean) {
  const q = c.q, day = dayNum();
  if (!q.again && !q.first) { review(q.id, ok, day, !!S.early && (state.w[q.id]?.due ?? 0) > day); S.rev++; if (ok) S.ok++; else if (!S.miss.includes(q.id)) S.miss.push(q.id); }
  if (!ok) askAgain(S, c, byId);
}
async function finish() {
  rollDay(); const c = counts(); state.grow[dayNum()] = [c.rem, c.learning];
  if (mode === 'day') { state.day.done4 = 1; state.lessonDays[dayNum()] = (state.lessonDays[dayNum()] || 0) + 1; try { localStorage.removeItem(SKEY); } catch { /* private mode */ } }
  save();
}
async function next() {
  const c = S.cards[S.i], day = dayNum(); stopAudio();
  if (c.k === 'word') { learn(c.id, day); if (!S.fresh.includes(c.id)) S.fresh.push(c.id); save(); }
  if (c.k === 'verse') { state.lv[`${c.s}:${c.v}`] = day; save(); }
  S.i++; textShown = false;
  if (S.i >= S.cards.length) await finish(); else store();
  await render(); window.scrollTo(0, 0); autoplay();
}

document.addEventListener('click', async (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-a]'); if (!b || !$('#lesson') || !S) return;
  const a = b.dataset.a!, c = S.cards[S.i]; if (!c) return;
  if (a === 'next') { if (busy) return; busy = true; try { await next(); } finally { busy = false; } return; }
  if (a === 'speed') { state.set.speed = +b.dataset.v!; save(); b.parentElement!.querySelectorAll('.chip').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); return; }
  if (a === 'w') { const k = b.closest<HTMLElement>('[data-vk]')?.dataset.vk; if (!k || (c.k === 'q' && c.q.chosen == null) || (c.k === 'nv' && c.chosen == null)) return; const [s, v] = k.split(':').map(Number); stopAudio(); openWordSheet(s, v, +b.dataset.i!); return; }
  if (a === 'verse') { const [s, v] = c.k === 'q' ? [c.q.p.s, c.q.p.v] : c.k === 'word' ? [c.p.s, c.p.v] : c.k === 'verse' ? [c.s, c.v] : c.k === 'nv' ? [c.nv.s, c.nv.v] : [0, 0]; await sound(b, () => playVerse(s, v, lit(s, v))); return; }
  if (a === 'range' && c.k === 'again') { await sound(b, () => playRange(c.s, c.a, c.b, () => {}, (v, i) => light(`${c.s}:${v}`, i))); return; }
  if (a === 'text') { textShown = true; await render(); return; }
  if (c.k === 'word' && a === 'word') { await sound(b, () => playWord(c.p, lenOf(byId.get(c.id)!))); return; }
  if (c.k === 'nv') {
    if (a === 'nvplay') { const r = await sound(b, () => playVerse(c.nv.s, c.nv.v)); if (r === null) c.read = 1; else if (r) c.heard = 1; if (r !== false && S.cards[S.i] === c && !c.chosen) await render(); return; }
    if (a === 'nvread') { stopAudio(); c.read = 1; await render(); return; }
    if (a === 'nvans' && !c.chosen) {
      stopAudio(); c.chosen = c.opts![+b.dataset.k!]; const ok = c.chosen === c.right, ear = !!c.heard && !c.read;
      state.nv[`${c.nv.s}:${c.nv.v}`] = [dayNum(), ok ? 1 : 0, ear ? 1 : 0]; rollDay(); bump(3); if (ok) { bump(2); S.nvOk = ear ? 'ear' : 'read'; } save(); store(); await render(); window.scrollTo(0, 0);
    }
    return;
  }
  if (c.k !== 'q') return;
  if (a === 'word') { await playEar(c); return; }
  if (a === 'ready') { c.q.ready = 1; await render(); return; }
  if (a === 'quiet') { stopAudio(); setQuiet(true); save(); toast(t('quietOn')); for (const x of S.cards.slice(S.i)) if (x.k === 'q' && x.q.mode === 'ear') x.q.mode = 'recall'; store(); await render(); return; }
  if (a === 'ans' && c.q.chosen == null) {
    c.q.chosen = c.q.opts[+b.dataset.k!]; const ok = c.q.chosen === c.q.right; answered(c, ok); store(); stopAudio(); await render(); window.scrollTo(0, 0);
    if (listening() && c.q.mode !== 'ear' && byId.get(c.q.id)!.k === 'l' && (await clipOf(c.q.p).catch(() => null)) && S.cards[S.i] === c) playWord(c.q.p).catch(() => {});
  }
});

export async function start() {
  if (!$('#lesson')) return;
  document.body.classList.add('focus');
  await ready(); [byId, ss] = await Promise.all([itemById(), surahs()]); 
  const old = mode === 'day' ? (() => { try { return JSON.parse(localStorage.getItem(SKEY) || 'null') as Ses | null; } catch { return null; } })() : null;
  S = old && old.d === dayNum() && old.i < old.cards.length && old.cards.every((c) => (c.k !== 'q' && c.k !== 'word') || byId.has(c.k === 'q' ? c.q.id : c.id)) ? old : mode === 'day' ? await buildDay() : await buildExtra(mode);
  store(); await render();
}
