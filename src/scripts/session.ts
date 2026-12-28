// The study session (v4). One card at a time, one button to go on; you can leave at any card and come back to it.
//   Remember (up to 25 reviews) → Your surah (next verses) → New words → Practise → A new verse
// The same page also runs extra practice: ?m=review | ear | verses | phrases.
import { state, save, rollDay, bump, sawVerse, isMet } from './store';
import { fatiha } from './coverage';
import { itemById, surah, surahs, places, verbTable, under, type Item, type Place, type Verse, type Surah, items, canonOf } from './data';
import { replaceWord, buildDay, buildExtra, askAgain, puzzleCheck, passageScore, type Sec, type Card, type Ses, type Find, type Ear, type Puzzle, earVerse, lessonDone, lessonsToday, planLesson, DAILY } from './build';
import { ready } from './progress';
import { review, learn, claim, counts, studiedPassage, heardPassage } from './memory';
import { verseChoices, toFind, newVerses } from './plan';
import { grammarLabel, WHO, whoLabel } from './grammar';
import { also, makeQ, mean, face, listening, setQuiet, setPeers, arabicQ, PAIR, type Q } from './ask';
import { playVerse, playRange, playWord, clipOf, stop as stopAudio, playing, SPEEDS } from './audio';
import { line, light } from './line';
import { trText, trName, rangeOnce } from './trans';
import { openWordSheet } from './sheet';
import { t, lang, num, pick, type Key, says, pron } from './i18n';
import { $, base, esc, dayNum, toast, ICON_PLAY, ICON_PAUSE } from './util';

const SKEY = 'fahm-session';
const SECN: Record<Sec, Key> = { remember: 'sRemember', verse: 'sVerseStep', words: 'sWordsStep', practice: 'sPractice', new: 'sNew' };

let shown = -1;
let S: Ses, byId: Map<string, Item>, ss: Surah[], busy = false;
const mode = new URLSearchParams(typeof location === 'undefined' ? '' : location.search).get('m') || 'day';
const store = () => { if (mode === 'day') try { localStorage.setItem(SKEY, JSON.stringify(S)); } catch { /* private mode */ } };
export const saved = (): { left: number } | null => { try { const x = JSON.parse(localStorage.getItem(SKEY) || 'null') as Ses | null; return x && x.d === dayNum() && x.i > 0 && x.i < x.cards.length ? { left: x.cards.length - x.i } : null; } catch { return null; } };

// ---------- drawing ----------
const pBtn = (a: string, label: string, big = false) => `<button class="play ${big ? 'xl' : ''}" data-a="${a}" aria-label="${esc(label)}">${ICON_PLAY}</button>`;
const speeds = () => `<div class="chips" role="group" aria-label="${t('speedL')}">${SPEEDS.map((x) => `<button class="chip" data-a="speed" data-v="${x}" aria-pressed="${(state.set.speed || 1) === x}">${x}×</button>`).join('')}</div>`;
const dock = (a: string, label: string, dis = false) => `<div class="dock"><button class="btn pri big" data-a="${a}" ${dis ? 'disabled' : ''}>${label}</button></div>`;
const fullTr = (p: Place) => (lang() === 'tr' ? null : state.set.en === 113 ? p.r : p.en);
const lenOf = (x: Item) => x.len || 1;
/** The word of a place as it is recited there, and its pronunciation. */
const tokOf = (p: Place, x: Item) => p.t.slice(p.w - (p.a || 0), p.w - (p.a || 0) + lenOf(x)).join(' ');
const sayAt = (p: Place, x: Item) => pron(says(p.p).slice(p.w - (p.a || 0), p.w - (p.a || 0) + lenOf(x)).join(' '), true);
const sayDict = (x: Item) => pron(says(x.say)[0], true);
/** The card has a sound of its own: the word cut out of a recitation, or a short verse. */
const hasSound = (q: Q) => q.mode !== 'reverse' && (q.mode === 'ear' || q.mode === 'listen' || (q.mode !== 'gap' && listening() && !noSound && !!q.p.c));
const placeLine = (p: Place, x: Item, o: { gloss?: boolean; mark?: boolean; /** pronunciation under the underlined word */ say?: boolean } = {}) => line(p.t, { from: p.a, total: p.n, key: `${p.s}:${p.v}`, ...(o.mark !== false ? { mark: [p.w, lenOf(x)] } : {}), ...(o.gloss ? { g: p.g, p: says(p.p), show: () => true } : o.say ? { p: says(p.p), show: (i: number) => i >= p.w && i < p.w + lenOf(x) } : {}) });
/** Explains the mark ⁎ on a Turkish meaning that does not fit its word (reviewed list). */
const flagNote = (V: Verse) => (lang() === 'tr' && V.w.some((w) => w[5] && w[1]) ? `<p class="note">${t('flagN', { x: V.w.flatMap((w, i) => (w[5] && w[1] ? [`${esc(V.t[i])} = ${esc(w[2] || '—')}`] : [])).join(' · ') })}</p>` : '');
/** What a wrongly chosen Arabic word means. */
const choseMean = (q: Q) => { if (q.mode !== 'reverse') return ''; const y = [...byId.values()].find((z) => z.k === 'l' && z.id !== q.id && !z.hm && face(z) === q.chosen && mean(z)); return y ? ` (${esc(mean(y))})` : ''; };
const arTr = (s: string) => `<span class="ar">${esc(s)}</span>`;
const rootMate = (x: Item) => { if (!x.root) return null; for (const id of Object.keys(state.w)) { const y = byId.get(id); if (y && y.id !== x.id && y.root === x.root && y.ar !== x.ar && mean(y)) return y; } return null; };
const partFace = (x: Item) => (x.k === 'pr' ? x.ar.split(' · ').pop()! : x.ar);

function head() {
  // Questions asked once more are not counted, so a mistake never moves the bar backwards.
  const once = (c: Card) => !(c.k === 'q' && c.q.again), secs = [...new Set(S.cards.map((c) => c.sec))], cur = S.cards[S.i], extra = !!cur && !once(cur);
  const seg = secs.map((s) => { const ix = S.cards.map((c, i) => (c.sec === s && once(c) ? i : -1)).filter((i) => i >= 0), dn = ix.filter((i) => i < S.i).length; const left = S.cards.some((c, i) => i >= S.i && c.sec === s); return `<i style="flex:${Math.max(3, Math.sqrt(ix.length) * 2)}"><b style="width:${Math.min(left ? 94 : 100, (100 * dn) / ix.length)}%"></b></i>`; }).join('');
  const inSec = cur ? S.cards.filter((c) => c.sec === cur.sec && once(c)) : [], k = cur ? inSec.indexOf(cur) + 1 : 0;
  return `<header class="shead"><a class="x" href="${base()}${mode === 'day' ? '' : 'words/'}" aria-label="${t('close4')}">✕</a><div class="segs" role="img" aria-label="${cur ? `${t(SECN[cur.sec])} ${extra ? t('onceMore') : t('stepOf', { k, n: inSec.length })}` : ''}">${seg}</div></header>${cur ? `<p class="slab"><b>${t(SECN[cur.sec])}</b><span>${cur.k === 'start' ? '' : extra ? t('onceMore') : t('stepOf', { k, n: inSec.length })}</span></p>` : ''}`;
}

/** Play buttons under a word that is shown and heard. */
const hearRow = (both: boolean) => noSound || !listening() ? '' : `<div class="prow hear"><button class="btn sm" data-a="word">${ICON_PLAY} ${t(both ? 'hearWord' : 'hearVerse')}</button>${both ? `<button class="btn sm" data-a="verse">${ICON_PLAY} ${t('hearVerse')}</button>` : ''}</div>`;
function cardQ(c: Card & { k: 'q' }) {
  const q = c.q, x = byId.get(q.id)!, ans = q.chosen != null, ok = q.chosen === q.right, ph = x.k === 'ph', part = x.k === 'p' || x.k === 'pr', arab = arabicQ(q);
  const title = q.mode === 'gap' ? t('qGap') : q.mode === 'listen' ? t(arab ? 'qListen' : 'qListen2') : ph ? t('qPhrase') : q.whole && q.mode === 'ear' ? t('qRecall') : part && q.mode === 'ear' ? t('qEarPart') : q.mode === 'read' || q.mode === 'ear' ? t('qRead') : q.mode === 'reverse' ? t('qReverse') : part ? t('qRecallPart', { x: '§' }).replace('§', arTr(partFace(x))) : t('qRecall');
  let top = '';
  // A word cut out of a recitation is stretched by its rhythm: it is always shown as well, exactly as it is recited, and the whole verse is one tap away.
  if (q.mode === 'ear' && !ans) top = `<div class="tablet">${q.whole ? placeLine(q.p, x, { say: true }) : `<p class="word">${esc(tokOf(q.p, x))}</p>${sayAt(q.p, x)}`}</div>${hearRow(!q.whole)}`;
  else if (q.mode === 'listen' && !arab && !ans) top = `<div class="tablet"><p class="word">${esc(tokOf(q.p, x))}</p>${sayAt(q.p, x)}<p class="tnote">${q.hear!.chosen === q.hear!.right ? '✓ ' + t('heardOk') : q.hear!.chosen ? `<b>${t('heardNo')}</b><br>${t('youChose', { x: '§' }).replace('§', `<span class="ar big-ar">${esc(q.hear!.chosen)}</span>`)}` : t('heardIdk')}</p></div>${hearRow(true)}`;
  else if (q.mode === 'listen' && !ans) top = `<div class="tablet"><div class="earbox">${pBtn('word', t('hearWord'), true)}</div></div>`;
  else if (q.mode === 'gap' && !ans) { const tr = fullTr(q.p); top = `<div class="tablet">${line(q.p.t, { gap: q.p.w, end: q.p.v })}</div>${tr ? `<p class="tl lead">${esc(tr)}</p>` : `<p class="tl lead" data-trk="${q.p.s}:${q.p.v}"></p>`}`; }
  else if (q.mode === 'reverse') top = ans ? `<div class="tablet"><p class="word">${esc(face(x))}</p>${sayDict(x)}<p class="tm">${esc(mean(x))}</p></div>` : `<div class="tablet"><p class="ask-mean">${esc(mean(x))}</p></div>`;
  else if (q.mode === 'recall' && !ans) top = `<div class="tablet">${placeLine(q.p, x, { say: true })}</div>${hasSound(q) ? hearRow(true) : ''}`;
  else if (ans && !ph && !part && !x.id.includes('#') && here(q.p, x)) top = `<div class="tablet"><p class="word">${esc(q.p.t[q.p.w - (q.p.a || 0)])}</p>${sayAt(q.p, x)}<p class="tm">${esc(here(q.p, x))}</p><p class="tnote">${t('dictF')}: <span class="ar big-ar">${esc(x.ar)}</span> ${esc(mean(x))}</p></div>`;
  else {
    // Unanswered, the word stands as it is recited, so letters, pronunciation and sound belong together.
    const tok = !ph && !part && (arab || q.mode === 'listen' || (!ans && hasSound(q)) || (q.first && c.sec === 'practice') || (x.pos === 'V' && q.mode !== 'recall'));
    top = `<div class="tablet"><p class="word ${ph ? 'ph' : ''}">${esc(ph ? x.ar : part ? partFace(x) : tok ? tokOf(q.p, x) : x.ar)}</p>${tok || ph ? sayAt(q.p, x) : part ? '' : sayDict(x)}${ans ? `<p class="tm">${esc(mean(x))}</p>` : ''}</div>${!ans && hasSound(q) ? hearRow(true) : ''}`;
  }
  if (ans) top = top.replace('class="tablet"', 'class="tablet ansd"');
  let h = `<h1 class="ask">${title}</h1>${top}`;
  if (!ans) {
    const opts4 = arab && q.hear ? q.hear.opts : q.opts, say4 = q.os && arab ? opts4.map((o) => pron(says(q.os![o])[0])) : q.mode === 'reverse' ? q.opts.map((o) => pron([...byId.values()].filter((y) => y.k === 'l' && face(y) === o).map((y) => says(y.say)[0])[0])) : [], sayO = say4.length && say4.every(Boolean) ? say4 : null; // all four or none, so that it gives nothing away
    const wait = !q.ready && !q.first && q.mode !== 'listen', opts = `<div class="opts ${arab ? 'two' : ''}">${opts4.map((o, i) => `<button class="opt ${arab ? 'arab' : ''}" ${arab ? 'lang="ar"' : ''} data-a="ans" data-k="${i}">${esc(o)}${sayO?.[i] || ''}</button>`).join('')}<button class="opt quiet ${arab ? 'wide' : ''}" data-a="ans" data-k="-1">${t('idk')}</button></div>`;
    // First say it yourself, then the choices: they appear after a few seconds, or with a tap.
    h += wait ? `<div id="late" hidden>${opts}</div><div id="think"><p class="think">${t(arab ? 'thinkAr' : 'think')}</p>${dock('ready', t('showChoices'))}</div>` : opts;
    if (hasSound(q)) h += `<p class="center"><button class="linkbtn" data-a="quiet">${t('cantListen')}</button></p>`;
    return h;
  }
  const m = state.w[q.id], gap = m ? m.due - dayNum() : 1;
  // Recognised in a verse that was not studied: that is the goal, so it is said.
  const far = ok && !q.near && (q.mode === 'recall' || q.mode === 'gap') && !ph && !state.lv[`${q.p.s}:${q.p.v}`] && !S.cards.some((y) => y.k === 'verse' && y.s === q.p.s && y.v === q.p.v);
  h += `<div class="fb ${ok ? 'good' : q.chosen ? 'no' : 'idk'}" role="status"><b>${ok ? '✓ ' + t(far ? 'rightFar' : 'right') : t(q.chosen ? (arab ? 'wrongIsAr' : 'wrongIs') : arab ? 'idkSaidAr' : 'idkSaid')}${ok ? '' : ` <span class="${arab ? 'ar' : ''}">${esc(q.right)}</span>`}</b><span class="note">${ok ? (q.first || q.again || S.early ? ''  : gap <= 1 ? t('nextIn1') : t('nextIn', { n: gap })) : `${q.chosen ? `${t('youChose', { x: '§' }).replace('§', arab ? `${arTr(q.chosen)}${choseMean(q)}` : esc(q.chosen))} · ` : ''}${!q.back ? t('nextIn1') : q.first || q.again || S.early ? t('comesBackSoon') : t('comesBack')}`}</span></div>`;
  // Raḥmān and raḥīm mixed up: both, side by side.
  const two = byId.get(PAIR[q.id] || ''); if (!ok && two && (q.chosen === mean(two) || q.chosen === face(two))) h += `<p class="help">${t('mixUp')} ${[x, two].map((y) => `<span class="nb"><span class="ar big-ar">${esc(y.ar)}</span> ${esc(mean(y))}</span>`).join(' · ')}</p>`;
  // مَا taken for "not" where it is "what": both are meanings of the same letters.
  const hom = !ok && q.mode !== 'reverse' && x.hm ? [...byId.values()].find((y) => y.id !== x.id && y.ar === x.ar && mean(y) === q.chosen) : undefined; if (hom) h += `<p class="help">${t('homo', { a: esc(mean(hom)), b: esc(q.right) }).replace('§', `<span class="ar big-ar">${esc(x.ar)}</span>`)}</p>`;
  h += proof(q.p, x, q.mode !== 'reverse' && x.k === 'l' && !x.id.includes('#') && !!here(q.p, x)) + alsoLine(x);
  return h + dock('next', t('next'));
}
/** The meaning in this verse, when it differs from the dictionary meaning: يَخْلُقُ "He creates" beside خَلَقَ "create". Empty where the source's meaning does not fit the word. */
function here(p: Place, x: Item) {
  const g = (p.g[p.w - (p.a || 0)]?.[lang() === 'tr' ? 1 : 0] || '').trim(), plain = (s: string) => s.toLocaleLowerCase().replace(/[()[\]]/g, '').trim();
  return !g || /⁎|olumsuz/.test(g) || (lang() === 'tr' && p.x) || x.nat || (x.len || 1) > 1 || mean(x).split(', ').some((m) => plain(m) === plain(g)) ? '' : g;
}
/** The word in its verse, with the meaning there and the translation. */
function proof(p: Place, x: Item, said = false) {
  const g = p.g.slice(p.w - (p.a || 0), p.w - (p.a || 0) + lenOf(x)).map((y) => y[lang() === 'tr' ? 1 : 0]).filter(Boolean).join(' '), tr = fullTr(p);
  return `<div class="proof">${placeLine(p, x)}<p><b>${!(lang() === 'tr' && p.x && (x.k !== 'l' || x.id.includes('#'))) && esc(p.t.slice(p.w - (p.a || 0), p.w - (p.a || 0) + lenOf(x)).join(' ')) && g && !x.nat && !said ? t('hereMeans', { x: esc(g) }) : ''}</b>${p.f ? ` <span class="note">(${esc(grammarLabel(p.f))})</span>` : ''}</p>${tr ? `<p class="tl">${esc(tr)}</p>${rahmanNote(x, tr)}` : lang() === 'tr' ? `<p class="tl" data-trk="${p.s}:${p.v}"></p>` : ''}<div class="prow">${pBtn('verse', t('hearVerse'))}<span class="note">${esc(ss[p.s - 1][lang() === 'tr' ? 'tr' : 'tname'])} ${p.s}:${p.v}</span></div></div>`;
}
function cardVerse(c: Card & { k: 'verse' }, V: Verse, tr: string, /** the verse just before today's first one: a sentence may go on from it */ was: Verse | null = null) {
  const s = ss[c.s - 1];
  if (c.solo && !c.open) return `<h1 class="ask">${t('soloT')}</h1><p class="note">${t('soloS')}</p><div class="tablet tall">${line(V.t, { key: `${c.s}:${c.v}`, end: V.n, cls: 'c', ...(says(V.p).length ? { p: says(V.p), show: () => true } : {}) })}</div><div class="prow">${pBtn('verse', t('listenV'), true)}${speeds()}</div>` + dock('open', t('soloGo'));
  return `<h1 class="ask">${esc(lang() === 'tr' ? s.tr : s.tname)} <span class="note">${c.s}:${c.v}</span></h1>${S.cards.findIndex((x) => x.k === 'verse') === S.i ? `<p class="note">${t('verseS')}</p>` : ''}${was && trText(was) !== tr ? `<div class="before"><p class="note">${t('beforeV', { n: was.n })}</p><p class="ar" dir="rtl" lang="ar">${esc(was.t.join(' '))}</p><p class="tl">${esc(trText(was))}</p></div>` : ''}<div class="tablet tall">${V.b && V.bt ? `<p class="bas" lang="ar">${esc(V.bt)}</p>` : ''}${line(V.t, { key: `${c.s}:${c.v}`, p: says(V.p), g: under(V), show: () => true, end: V.n, cls: 'c' })}</div><p class="tl lead">${esc(tr)}</p>${flagNote(V)}<p class="src">${esc(trName())} · ${t('srcAk')}</p>${Object.keys(state.lv).length < 3 && S.cards.findIndex((x) => x.k === 'verse') === S.i ? `<p class="note">${t(c.s === 1 && lang() === 'en' && state.set.en !== 113 ? 'twoTr1' : 'twoTr')}</p>` : ''}<div class="prow">${pBtn('verse', t('listenV'), true)}${speeds()}</div>` + dock('next', t('next'));
}
/** Other forms of a verb you will meet, from its real places: يَقُولُ (he says), قُلْ (say). */
const verbForms = (x: Item, ps: Place[]) => { if (x.pos !== 'V') return ''; const got = new Set(['PERF', ...ps.filter((p) => p.t[p.w - (p.a || 0)] === x.ar).map((p) => p.f?.split('|')[0] || '')]), li: string[] = []; for (const p of ps) { const T = p.f?.split('|')[0]; if (!T || got.has(T)) continue; got.add(T); const k = p.w - (p.a || 0), g = p.g[k][lang() === 'tr' ? 1 : 0]; if (g) li.push(`<li><span class="ar big-ar">${esc(p.t[k])}</span><span>${pron(says(p.p)[k])} ${esc(g)} <span class="note">${esc(grammarLabel(p.f))}</span></span></li>`); } return li.length ? `<div class="forms"><span class="lh">${t('alsoF')}</span><ul>${li.join('')}</ul></div>` : ''; };
const alsoLine = (x: Item) => { const a = also(x); return a.length ? `<p class="note">${t('alsoM', { x: esc(a.join(' · ')) })}</p>` : ''; };
/** The meaning in this verse, when it uses other words than the meaning taught ("worlds" / "of the universe"). */
const plainW = (s: string) => s.toLocaleLowerCase().replace(/[^\p{L}\s]/gu, ' ').split(/\s+/).filter((w) => w.length > 2);
const hereOther = (p: Place, x: Item): string => { if (x.k !== 'l' || lenOf(x) !== 1) return ''; const g = p.g[p.w - (p.a || 0)]?.[lang() === 'tr' ? 1 : 0] || '', A = plainW(mean(x)); return g && !plainW(g).some((w) => A.some((z) => z.slice(0, 4) === w.slice(0, 4))) ? g : ''; };
/** On the first days: why the word looks different in the verse. A joined word in front, or another ending. */
function shapeTip(p: Place, x: Item): string {
  const n = Object.keys(state.w).length, T = tokOf(p, x); if (n > 6 || T === x.ar || x.k !== 'l') return '';
  const sun = lang() === 'en' && /^ٱل[تثدذرزسشصضطظلن]/.test(T) ? ` ${t('sunL')}` : '';
  const f = /^ٱل/.test(T) && !/^ٱل/.test(x.ar) ? 'p:al' : /^بِ/.test(T) && !/^ب/.test(x.ar) ? 'p:bi' : '', y = byId.get(f);
  if (f && y) return state.w[f] || S.cards.slice(0, S.i).some((c) => c.k === 'word' && c.p.v === p.v && c.p.s === p.s && f === 'p:al' && /^ٱل/.test(tokOf(c.p, byId.get(c.id)!))) ? '' : `<p class="note">${t('frontTip', { x: '§', m: esc(mean(y)) }).replace('§', `<span class="ar big-ar">${esc(y.ar)}</span>`)}${sun}</p>`;
  return `<p class="note">${t('endTip')}</p>`;
}
/** Sahih International writes "Most Merciful" for ٱلرَّحْمَٰن as well, the word-by-word meaning is "Most Gracious": said where both are on the screen. */
const rahmanNote = (x: Item | null, tr: string | null | undefined) => (x?.id === 'l:r~aHoma`n' && lang() === 'en' && tr && /Merciful/.test(tr) && !/Gracious/.test(tr) && state.set.en !== 113 ? `<p class="note">${t('rahN')}</p>` : '');
function cardWord(c: Card & { k: 'word' }, ps: Place[]) {
  const x = byId.get(c.id)!, p = c.p, ph = x.k === 'ph', part = x.k === 'p' || x.k === 'pr', mate = x.id === 'l:malak' ? undefined : rootMate(x), /* the root of مَلَك is disputed */ tr = fullTr(p);
  const forms = x.k === 'pr' ? x.ar.split(' · ') : null, just = S.cards.some((y, k) => k < S.i && y.k === 'verse' && y.s === p.s && y.v === p.v); // its verse was on the screen a moment ago
  let h = `<h1 class="ask">${t(c.from === 'again' ? 'leechT' : ph ? 'newPhrase' : part ? 'newPart' : 'newT')}</h1><div class="tablet"><p class="word ${ph ? 'ph' : ''}">${forms ? `${esc(forms[1])}<small>${t('joinedL')}</small>` : esc(x.ar)}</p>${ph ? sayAt(p, x) : part ? '' : sayDict(x)}<p class="tm">${esc(mean(x))}</p><p class="tnote">${x.n === 1 ? t('nTimes1') : t('nTimes', { n: num(x.n) })}${x.fl ? ` · ${esc(grammarLabel(x.fl))}` : ''}</p></div>`;
  if (x.nat) h += `<p class="src">${t('phSrc')}</p>`;
  if (c.from === 'again') h += `<p class="note">${t('leechS', { n: state.w[c.id]?.m || 0 })}</p>`;
  const say = part ? '' : `<button class="btn sm" data-a="word">${ICON_PLAY}${t('hearWord')}</button>`, skip = c.from !== 'again' && !ph ? `<button class="linkbtn" data-a="know">${t('knowIt')}</button>` : '';
  if (say && tokOf(p, x) !== x.ar) h += `<p class="note center">${t('asRecited')}: <span class="ar big-ar">${esc(tokOf(p, x))}</span> ${sayAt(p, x)}</p>`; // what the sound below really says
  if (say || skip) h += `<div class="prow mid">${say}${skip}</div>`;
  if (forms) h += `<p class="note center">${t('alone')}: <span class="ar big-ar">${esc(forms[0])}</span></p>`; else if (part) h += `<p class="note center">${t('attached')}</p>`;
  if (mate) h += `<p class="note center">${t('sameRoot', { w: '§', m: esc(mean(mate).split(',')[0]) }).replace('§', `<span class="ar big-ar">${esc(mate.ar)}</span>`)}</p>`;
  h += alsoLine(x).replace('class="note"', 'class="note center"') + verbForms(x, ps);
  h += `<div class="proof"><span class="lh">${c.from === 'surah' ? t(c.p.s === 1 ? 'fromFat' : S.cards.some((y) => y.k === 'verse' && y.s === c.p.s && y.v === c.p.v) ? 'fromToday' : 'fromStud') : c.from === 'freq' ? t('fromFreq') : t('inVerse')}</span>${placeLine(p, x, just ? { say: true } : { gloss: true })}${hereOther(p, x) ? `<p><b>${t('hereMeans', { x: esc(hereOther(p, x)) })}</b></p>` : ''}${just ? shapeTip(p, x) : tr ? `<p class="tl">${esc(tr)}</p>` : lang() === 'tr' ? `<p class="tl" data-trk="${p.s}:${p.v}"></p>` : ''}${lang() === 'tr' && !just && p.g.some((g) => g[1]?.endsWith('⁎')) ? `<p class="note">${t('flagN', { x: p.g.flatMap((g, i) => (g[1]?.endsWith('⁎') ? [`${esc(p.t[i])} = ${esc(g[0] || '—')}`] : [])).join(' · ') })}</p>` : ''}${just ? '' : `<div class="prow"><button class="btn sm" data-a="verse">${ICON_PLAY}${t('hearVerse')}</button></div><p class="src">${p.s}:${p.v} · ${t('srcAk')}</p>`}</div>`;
  if (c.from === 'again') { const q = ps.find((y) => y.s !== p.s && !y.a) || ps.find((y) => y !== p && (y.s !== p.s || y.v !== p.v)); if (q) h += proof(q, x); }
  return h + dock('next', t('next'));
}
/** The by-ear step of a passage: play it, then choose which of four meanings was in it. */
const earStep = (e: Ear) => `${e.heard ? `<div class="prow">${pBtn('range', t('listenV'))}${speeds()}</div>` : `<p class="note">${t(e.one ? 'earS1' : 'earS')}</p><div class="tablet"><div class="earbox">${pBtn('range', t('listenV'), true)}</div></div><div class="center">${speeds()}</div>`}${e.heard ? `<h2 class="ask two">${t(e.one ? 'earOneT' : e.m ? 'earMT' : 'earT')}</h2><div class="opts">${e.opts.map((o, i) => `<button class="opt ${e.m ? 'sm' : ''}" data-a="earans" data-k="${i}">${esc(o)}</button>`).join('')}<button class="opt quiet" data-a="earans" data-k="-1">${t('idk')}</button></div>${e.m ? `<p class="src">${esc(e.m)}</p>` : ''}` : ''}<p class="center"><button class="linkbtn" data-a="earskip">${t('showText')}</button></p>`;
const earFb = (e: Ear, V: Verse) => { const ok = e.chosen === e.right; return `<div class="fb ${ok ? 'good' : 'no'}" role="status"><b>${ok ? '✓ ' + t('right') : t(e.chosen ? 'tapNo' : 'idkSaidAr')}</b>${e.m ? `<span>${esc(e.right)}</span>` : `<span><span class="ar">${esc(V.t[e.i])}</span> ${esc(e.right)}</span>`}${!ok && e.chosen ? `<span class="note">${t('youChose', { x: esc(e.chosen) })}</span>` : ''}</div>`; };
const asksEar = (e: Ear | undefined): e is Ear => !!e && listening() && e.chosen == null;
function cardNv(c: Card & { k: 'nv' }, V: Verse) {
  const read = c.read || !listening(), ans = c.chosen != null, ok = c.chosen === c.right, key = `${c.nv.s}:${c.nv.v}`;
  let h = `<h1 class="ask">${t(!c.nv.back ? 'nvT' : state.nv[key]?.[6] ? 'nvBackH' : 'nvBackT')}</h1>`;
  if (!ans) {
    // Once you have heard it the player gets small, so that the choices fit on the screen.
    const small = !read && !!c.heard; if (!small) h += `<p class="note">${read ? t('nvRead') : t('nvS')}</p>`;
    if (c.nv.unknown.length) h += `<p class="help">${t('nvHelp')} ${c.nv.unknown.map((i) => `<span class="ar big-ar">${esc(V.t[i])}</span>`).join(' · ')}</p>`;
    if (small) h += `<div class="prow">${pBtn('nvplay', t('listenV'))}${speeds()}</div>`;
    else h += `<div class="tablet">${read ? line(V.t, { key, end: V.n, cls: 'c' }) : `<div class="earbox">${pBtn('nvplay', t('listenV'), true)}</div>`}</div>${read && listening() ? `<div class="prow">${pBtn('nvplay', t('listenV'))}${speeds()}</div>` : ''}`;
    if (!read && !small) h += `<div class="center">${speeds()}</div>`;
    if (read || c.heard) h += `<div class="opts">${c.opts!.map((o, i) => `<button class="opt sm" data-a="nvans" data-k="${i}">${esc(o)}</button>`).join('')}<button class="opt sm quiet" data-a="nvans" data-k="-1">${t('idk')}</button></div><p class="src">${esc(c.by!)}</p>`;
    else h += `<p class="note center">${t('nvListenFirst')}</p>`;
    if (!read) h += `<p class="center"><button class="linkbtn" data-a="nvread">${t('showText')}</button></p>`;
    return h;
  }
  // Then the words, one tap each. Words that were waiting for review are reviewed here, in a real verse.
  const at = c.taps.length, hit = (i: number) => c.taps[i] === c.finds[i].i, say = (i: number) => `<div class="fb slim ${hit(i) ? 'good' : 'no'}" role="status"><b>${hit(i) ? '✓' : t(c.taps[i] < 0 ? 'idkSaidAr' : 'tapNo')}</b> <span class="ar">${esc(V.t[c.finds[i].i])}</span> <span>${esc(c.finds[i].g)}</span></div>`;
  if (at < c.finds.length) return h + (at ? say(at - 1) : `<p class="note">${t('nvThen')}</p>`) + `<h2 class="ask two">${t('tapT', { x: esc(c.finds[at].g) })} <span class="note">${t('stepOf', { k: at + 1, n: c.finds.length })}</span></h2><div class="tablet tall tapq">${line(V.t, { key, end: V.n, cls: 'c' })}</div><p class="center"><button class="linkbtn" data-a="tapno">${t('idk')}</button></p>`;
  const words = c.finds.map((_, i) => i), all = words.every(hit);
  h += `<div class="fb ${ok ? 'good' : 'no'}" role="status"><b>${!ok ? t('nvWrong') : all ? '✓ ' + t('nvRight') : t('nvHalf')}</b>${words.filter((i) => !hit(i)).map((i) => `<span>${arTr(V.t[c.finds[i].i])} ${esc(c.finds[i].g)}</span>`).join('')}${!ok && c.chosen ? `<span class="note">${t('youChose', { x: esc(c.chosen) })}</span>` : ''}</div><div class="tablet tall">${line(V.t, { key, end: V.n, p: says(V.p), g: under(V), show: () => true, cls: 'c' })}</div><p class="tl lead">${esc(c.right!)}</p>${flagNote(V)}<p class="src">${esc(c.by!)} · ${t('srcAk')} · ${key}</p><div class="prow">${pBtn('verse', t('listenV'), true)}${speeds()}</div>`;
  return h + dock('next', t('next'));
}
/** Put the meanings in place: one word after the other is underlined, its meaning is tapped below. */
function puzzle(z: Puzzle, V: Verse, s: number) {
  const L = lang() === 'tr' ? 1 : 0, g = under(V), left = z.ord.filter((i) => !z.put.includes(i));
  return `<h1 class="ask">${t('plT')}</h1><p class="note">${t('plS')}</p><div class="tablet tall plq">${line(V.t, { key: `${s}:${V.n}`, end: V.n, cls: 'c', p: says(V.p), g: z.put.map((i) => (i == null ? ['‒‒‒', '‒‒‒'] : g[i])) as [string, string][], show: () => true, room: g.map((x) => x[L] || '').sort((a, b) => b.length - a.length)[0], ...(left.length ? { mark: [z.at, 1] as [number, number] } : {}) })}</div><div class="chips bank">${z.ord.map((i) => `<button class="chip" data-a="put" data-k="${i}" ${z.put.includes(i) ? 'disabled' : ''}>${esc(g[i][L] || '')}</button>`).join('')}</div><p class="center"><button class="linkbtn" data-a="putno">${t('idk')}</button></p>` + dock('putok', t('plOk'), left.length > 0);
}
/** Before the first lesson: words you know already are not taught again. A tap shows the meaning, so you can check yourself. */
function cardStart(c: Card & { k: 'start' }) {
  return `<h1 class="ask">${t('stT')}</h1><p class="note">${t('stS')}</p><div class="pairs three">${c.ids.map((id, i) => { const p = c.ps[i], on = c.on.includes(i), k = p.w - (p.a || 0); return `<button class="opt pair arab ${on ? 'done' : ''}" lang="ar" data-a="st" data-k="${i}" aria-pressed="${on}">${esc(p.t[k])}${pron(says(p.p)[k])}${on ? `<span class="stm" dir="ltr" lang="${lang()}">✓ ${esc(mean(byId.get(id)!).split(',')[0])}</span>` : ''}</button>`; }).join('')}</div>` + dock('next', c.on.length ? t(c.on.length === 1 ? 'stGo1' : 'stGoN', { n: c.on.length }) : t('stGo0'));
}
/** Match pairs: a word on the left, its meaning on the right. */
function cardMatch(c: Card & { k: 'match' }) {
  const n = c.ids.length, all = c.got.length === n, cls = (s: 'a' | 'm', i: number) => (c.got.includes(i) ? 'done' : c.sel?.[0] === s && c.sel[1] === i ? 'sel' : c.bad?.[s === 'a' ? 0 : 1] === i ? 'bad' : '');
  const cell = (s: 'a' | 'm', i: number, body: string) => `<button class="opt pair ${s === 'a' ? 'arab' : ''} ${cls(s, i)}" ${s === 'a' ? 'lang="ar"' : ''} data-a="pair" data-s="${s}" data-k="${i}" aria-pressed="${c.sel?.[0] === s && c.sel[1] === i}" ${c.got.includes(i) ? 'disabled' : ''}>${c.got.includes(i) ? `<span class="pn" aria-hidden="true">${c.got.indexOf(i) + 1}</span>` : ''}${body}</button>`;
  return `<h1 class="ask">${t('mT')}</h1><p class="note">${t('mS')}</p><div class="pairs">${c.ids.map((id, k) => { const p = c.ps[k], m = all ? k : c.r[k] /* the finished board shows every word beside its own meaning */; return cell('a', k, `${esc(p.t[p.w - (p.a || 0)])}${pron(says(p.p)[p.w - (p.a || 0)])}`) + cell('m', m, esc(mean(byId.get(c.ids[m])!))); }).join('')}</div><p class="note center" role="status">${all ? '✓ ' + t('mAll') : c.bad ? t('mNo') : '&nbsp;'}</p>` + dock('next', t('next'), !all);
}
/** Verses studied some days ago: first by ear, then find two words in the text, then the meanings. */
function cardFind(c: Card & { k: 'find' }, vs: Verse[]) {
  const s = ss[c.s - 1], name = `${lang() === 'tr' ? s.tr : s.tname} ${c.a === c.b ? c.a : `${c.a}–${c.b}`}`;
  const h = `<h1 class="ask">${esc(c.today ? t('againT') : t('backT', { x: name }))}</h1>`;
  const shown = c.shown || (!listening() && c.ear?.chosen == null); // "I can't listen now" holds for passages too
  if (!shown && asksEar(c.ear)) return h + earStep(c.ear);
  if (!shown && c.ear?.chosen != null) return h + earFb(c.ear, vs[c.ear.v - c.a]) + `<div class="tablet tall">${(c.ear.m ? [vs[c.ear.v - c.a]] : vs).map((V) => line(V.t, { key: `${c.s}:${V.n}`, end: V.n, cls: 'c', ...(c.ear!.v === V.n && !c.ear!.m ? { mark: [c.ear!.i, 1] as [number, number] } : {}) })).join('')}</div>` + dock('text', t('next'));
  if (!shown) return h + `<p class="note">${t('backS')}</p><div class="tablet"><div class="earbox">${pBtn('range', t('listenV'), true)}</div></div><div class="center">${speeds()}</div>` + dock('text', t(c.pz ? 'next' : 'backGo'));
  if (c.pz && !c.pz.res) return puzzle(c.pz, vs.find((V) => V.n === c.pz!.v)!, c.s);
  const verses = (all: boolean, mark?: Find) => vs.map((V) => line(V.t, { key: `${c.s}:${V.n}`, end: V.n, cls: 'c', ...(all ? { p: says(V.p), g: under(V), show: () => true } : {}), ...(mark?.v === V.n ? { mark: [mark.i, 1] as [number, number] } : {}) })).join('');
  if (c.at < c.qs.length) {
    const q = c.qs[c.at]; if (!c.tap) return h + `<h2 class="ask two">${t('tapT', { x: esc(q.g) })}</h2><div class="tablet tall tapq">${verses(false)}</div><p class="center"><button class="linkbtn" data-a="tapno">${t('idk')}</button></p>`;
    const ok = c.tap[0] === q.v && c.tap[1] === q.i;
    return h + `<div class="fb ${ok ? 'good' : 'no'}" role="status"><b>${ok ? '✓ ' + t('right') : t(c.tap[1] < 0 ? 'idkSaidAr' : 'tapNo')}</b><span><span class="ar">${esc(vs[q.v - c.a].t[q.i])}</span> ${esc(q.g)}</span></div><div class="tablet tall">${verses(false, q)}</div>` + dock('next', t('next'));
  }
  const once = rangeOnce(vs), p = state.pas[c.key], z = c.pz, Z = z && vs.find((V) => V.n === z.v)!, bad = z ? Z!.t.map((_, i) => i).filter((i) => z.put[i] !== i) : [];
  const shownV = z ? vs.map((V) => line(V.t, { key: `${c.s}:${V.n}`, end: V.n, cls: 'c', p: says(V.p), g: under(V), show: () => true, ...(V === Z ? { under: (i: number) => (z.put[i] === i ? 'okw' : 'badw') } : {}) })).join('') : verses(true);
  const fb = z ? `<div class="fb ${bad.length ? 'no' : 'good'}" role="status"><b>${bad.length ? t('plN', { k: Z!.t.length - bad.length, n: Z!.t.length }) : '✓ ' + t('plAll')}</b>${bad.map((i) => `<span>${arTr(Z!.t[i])} ${esc(under(Z!)[i][lang() === 'tr' ? 1 : 0] || '')}</span>`).join('')}</div>` : '';
  return h + `${fb}<div class="prow">${pBtn('range', t('listenV'), true)}${speeds()}</div><div class="tablet tall">${shownV}</div>${vs.map((V) => (once.get(V.n) ? `<p class="tl">${esc(once.get(V.n)!)}</p>` : '')).join('')}${vs.map(flagNote).find(Boolean) || ''}<p class="src">${esc(trName())} · ${t('srcAk')}</p>${p ? `<p class="note">${t('backN', { n: p[1] - dayNum() })}</p>` : ''}` + dock('next', t('next'));
}
/** The end of the lesson: today's verses once more, only by ear. */
function cardEars(c: Card & { k: 'ears' }, vs: Verse[]) {
  const e = c.e[c.at], V = vs[e.v - 1], n = c.e.length, h = `<h1 class="ask">${t('eaT')}</h1>${n > 1 ? `<p class="note">${t('eaN', { k: c.at + 1, n })}</p>` : ''}`;
  if (e.chosen != null) return h + earFb(e, V) + `<div class="prow">${pBtn('ears', t('listenV'))}${speeds()}</div><div class="tablet tall">${line(V.t, { key: `${c.s}:${V.n}`, end: V.n, cls: 'c', p: says(V.p), g: under(V), show: () => true })}</div>` + dock('next', t('next'));
  const skip = `<p class="center"><button class="linkbtn" data-a="earsskip">${t('eaSkip')}</button></p>`;
  if (!e.heard) return h + `<p class="note">${t('eaS')}</p><div class="tablet"><div class="earbox">${pBtn('ears', t('listenV'), true)}</div></div><div class="center">${speeds()}</div>${skip}`;
  return h + `<div class="prow">${pBtn('ears', t('listenV'))}${speeds()}</div><h2 class="ask two">${t('earOneT')}</h2><div class="opts">${e.opts.map((o, i) => `<button class="opt sm" data-a="earsans" data-k="${i}">${esc(o)}</button>`).join('')}<button class="opt quiet" data-a="earsans" data-k="-1">${t('idk')}</button></div><p class="src">${esc(e.m || '')}</p>`;
}
/** Verses of today understood by ear: right ones and all that were asked. */
const heardOf = (): [number, number] => { const c = S.cards.find((x): x is Card & { k: 'ears' } => x.k === 'ears'), a = c?.e.filter((e) => e.chosen != null) || []; return [a.filter((e) => e.chosen === e.right).length, a.length]; };
/** The twelve forms of one verb: the letters at the edges say who is doing it. */
/** All six persons, or after an answer only "he", the right one and the one that was chosen. */
async function formsTable(on?: string, chosen?: string, past = !state.who[3]) {
  const T = await verbTable(), x = byId.get(T.id)!, cut = (w: string) => esc(w);
  return `<div class="tablet"><p class="tnote">${esc(x.ar)} · ${esc(mean(x))}</p><table class="who"><thead><tr><th scope="col"></th><th scope="col">${t('wPast')}</th>${past ? '' : `<th scope="col">${t('wPres')}</th>`}</tr></thead><tbody>${WHO.filter((p) => !on || p === '3MS' || p === on || p === chosen).map((p) => `<tr class="${on === p ? 'on' : ''}"><th scope="row">${esc(whoLabel(p))}</th>${(past ? ['PERF'] : ['PERF', 'IMPF']).map((a) => { const f = T.f[`${a}|${p}`]; return `<td lang="ar" class="ar">${f ? `<button class="say" data-a="form" data-k="${a}|${p}">${cut(f[0])}</button>` : ''}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div>`;
}
const cardForms = async (c: Card & { k: 'forms' }) => `<h1 class="ask">${t(c.two ? 'wT2' : 'wT0')}</h1><p class="note">${t(c.two ? 'wS2' : 'wS0')}</p>${await formsTable(undefined, undefined, !c.two)}<p class="src">${t('wSrc')}</p>` + dock('next', t('next'));
async function cardWho(c: Card & { k: 'who' }) {
  const x = byId.get(c.id)!, h = `<h1 class="ask">${t('wQ')}</h1><div class="tablet">${placeLine(c.p, x, { say: true })}</div>${c.ear && c.chosen == null ? hearRow(true) : ''}`;
  if (c.chosen == null) return h + `<p class="note center">${x.fl ? '' /* that form names a person: it would give the answer away */ : `${esc(x.ar)} = `}${esc(mean(x))}</p><div class="opts">${c.opts.map((o, i) => `<button class="opt" data-a="whoans" data-k="${i}">${esc(whoLabel(o))}</button>`).join('')}<button class="opt quiet" data-a="whoans" data-k="-1">${t('idk')}</button></div>${c.ear ? `<p class="center"><button class="linkbtn" data-a="quiet">${t('cantListen')}</button></p>` : ''}`;
  const ok = c.chosen === c.right, k = c.p.w - (c.p.a || 0);
  return h + `<div class="fb ${ok ? 'good' : 'no'}" role="status"><b>${ok ? '✓ ' + t('right') : t(c.chosen ? 'tapNo' : 'idkSaidAr')} ${ok ? '' : esc(whoLabel(c.right))}</b><span><span class="ar">${esc(c.p.t[k])}</span> ${esc(c.p.g[k][lang() === 'tr' ? 1 : 0] || '')} <span class="note">(${esc(grammarLabel(c.p.f))})</span></span></div>${await formsTable(c.right, c.chosen)}` + dock('next', t('next'));
}
/** What today's lesson was for: the verses of today, or a new verse that was understood, with the words you know underlined. */
async function gain(): Promise<string> {
  const all = await items(), vs = S.cards.filter((c): c is Card & { k: 'verse' } => c.k === 'verse'), nv = S.cards.find((c): c is Card & { k: 'nv' } => c.k === 'nv' && c.chosen === c.right && c.chosen != null);
  const s = vs[0]?.s ?? nv?.nv.s; if (s == null) return ''; const V = (await surah(s)).filter((x) => (vs.length ? vs.some((c) => c.v === x.n) : x.n === nv!.nv.v)), has = (x: Verse, i: number) => { const l = x.w[i][0].map((ix) => canonOf(all, all[ix])).filter((y) => y.k === 'l'); return !!l.length && l.every((y) => isMet(y.id)); };
  const n = V.reduce((a, x) => a + x.t.length, 0), k = V.reduce((a, x) => a + x.t.filter((_, i) => has(x, i)).length, 0), S0 = ss[s - 1], name = `<span class="nb">${lang() === 'tr' ? S0.tr : S0.tname} ${V[0].n}${V.length > 1 ? `–${V[V.length - 1].n}` : ''}</span>`;
  const [hk, hn] = heardOf();
  return `<section class="gain">${hk ? `<p class="heard">${t(hn === 1 ? 'eaDone1' : hk === hn ? 'eaDoneAll' : 'eaDone', { k: hk, n: hn, x: name })}</p>` : ''}<h2 class="ask two">${t(vs.length ? (k === n ? 'dAllW' : 'gSome') : 'dNewV', { k, n, x: name })}</h2><p class="note">${t(vs.length ? 'gS' : 'gNewS')}</p><div class="tablet tall">${V.map((x) => line(x.t, { key: `${s}:${x.n}`, end: x.n, cls: 'c', under: (i) => (has(x, i) ? 'okw' : '') })).join('')}</div><div class="prow">${pBtn('gain', t('listenV'), true)}<span class="note">${t(k === n ? 'gPlay' : 'gPlay2')}</span></div></section>`;
}
/** The words learned today, how often they come in the Quran, and how far Al-Fatiha is. */
async function reach(): Promise<string> {
  const n = S.fresh.reduce((a, id) => a + (byId.get(id)?.n || 0), 0), f = await fatiha(); let h = '';
  if (S.fresh.length) h += `<p class="lead center">${t(S.fresh.length === 1 ? 'gTimes1' : 'gTimes', { k: S.fresh.length, n: num(n) })}</p>`;
  if (f.met < f.all || S.cards.some((c) => c.k === 'verse' && c.s === 1)) h += `<div class="cov"><p><b>${t(f.met === f.all ? 'gFatAll' : 'gFat', { k: f.met, n: f.all })}</b></p><div class="kbar" aria-hidden="true"><i style="width:${(100 * f.met) / f.all}%"></i></div></div>`;
  return h;
}
async function cardEnd() {
  const li = (id: string) => { const x = byId.get(id)!; return `<li><a href="${base()}words/?id=${encodeURIComponent(id)}"><span class="ar la">${esc(partFace(x))}</span><span>${esc(mean(x))}</span></a></li>`; };
  if (!S.cards.length) return `<div class="endbox"><h1 class="h1">${t('emptyT')}</h1><p class="sub">${t('emptyS')}</p><div class="stackb"><a class="btn pri big" href="${base()}">${t('home')}</a></div></div>`;
  let h = `<div class="endbox"><div class="seal" aria-hidden="true">✓</div><h1 class="h1">${mode === 'day' ? t('doneT') : t('doneX')}</h1></div>${mode === 'day' ? (await gain().catch(() => '')) + (await reach().catch(() => '')) : ''}<div class="trio">${S.rev && mode !== 'verses' ? `<div><b>${S.rev}</b><span>${t('dRev')}</span></div><div><b>${lang() === 'tr' ? '%' : ''}${Math.round((100 * S.ok) / S.rev)}${lang() === 'tr' ? '' : '%'}</b><span>${t('dRight')}</span></div>` : ''}${S.fresh.length && mode !== 'day' ? `<div><b>${S.fresh.length}</b><span>${t(S.fresh.length === 1 ? 'dNew1' : 'dNew')}</span></div>` : ''}</div>`;
  if (S.nvN) h += `<p class="help">${t(S.nvN[2] === 1 ? 'dNv1' : 'dNvN', { n: S.nvN[2], m: S.nvN[1], u: S.nvN[0] })}</p>`;
  if (S.miss.length) h += `<div class="sec"><h2 class="sh">${t('dMissed')}</h2><ul class="list">${S.miss.slice(0, 8).map(li).join('')}</ul></div>`;
  if (S.fresh.length) h += `<div class="sec"><h2 class="sh">${t('dNewL')}</h2><ul class="list">${S.fresh.map(li).join('')}</ul></div>`;
  h += `<p class="note sec">${t(S.miss.length || !S.fresh.length ? 'dTomorrow' : 'dTomorrow0')}</p><div class="stackb"><a class="btn pri big" href="${base()}">${t('home')}</a>${mode === 'day' && lessonsToday() < DAILY ? `<a class="btn quiet" href="${base()}lesson/">${t('dGo2', { n: await planLesson().then((p) => p.min, () => 9) })}</a>` : mode !== 'ear' && Object.keys(state.w).length > 5 ? `<a class="btn quiet" href="${base()}lesson/?m=ear">${t('moreEar')}</a>` : ''}${mode === 'verses' ? `<a class="btn quiet" href="${base()}lesson/?m=verses">${t('moreNv')}</a>` : ''}${mode === 'day' ? `<button class="btn quiet" data-share>${t('share')}</button>` : ''}</div>`;
  return h;
}

async function prepNv(c: Card & { k: 'nv' }) {
  if (c.opts) return;
  // Shown on another card since the session was built: take a verse that is still new.
  if (!c.nv.back && state.sv[`${c.nv.s}:${c.nv.v}`]) { const other = (await newVerses(1, S.cards.flatMap((x) => (x.k === 'nv' ? [`${x.nv.s}:${x.nv.v}`] : []))))[0]; if (other) { c.nv = other; c.finds = await toFind([(await surah(other.s))[other.v - 1]], 3, { skip: other.unknown }); } }
  const q = await verseChoices(c.nv.s, (await surah(c.nv.s))[c.nv.v - 1], new Set(), !!c.nv.back); c.right = q.right; c.opts = q.opts; c.by = q.by;
}

/** Shows the choices of a question that waited for you to say the meaning first. */
function reveal(c: Card) { if (c.k !== 'q' || S.cards[S.i] !== c || c.q.chosen != null || c.q.ready) return; c.q.ready = 1; const l = $('#late'); if (l) l.hidden = false; $('#think')?.remove(); store(); }
/** What a card needs before it can be shown. The next card is prepared while you look at this one, so there is no wait after "Next". */
const prepared = new WeakMap<Card, Promise<void>>();
const prep = (c: Card) => { let p = prepared.get(c); if (!p) { p = prepNow(c); prepared.set(c, p); p.catch(() => prepared.delete(c)); } return p; };
async function prepNow(c: Card) {
  if (c.k === 'nv') await prepNv(c);
  else if (c.k === 'find' && !c.today && !c.shown && asksEar(c.ear) && !c.ear.m && !c.ear.heard) try { c.ear = (await earVerse(c.s, (await surah(c.s)).slice(c.a - 1, c.b))) || c.ear; } catch { /* offline: the word question stays */ }
}
async function render() {
  const c = S.cards[S.i], el = $('#lesson')!; let body = '';
  if (!c) body = await cardEnd();
  else if (c.k === 'q') {
    // A missed word comes back with other wrong choices and in another verse, so it cannot be found by elimination.
    if (c.q.again && !c.q.mixed) { setPeers(c.q.conf ? [c.q.conf] : [], S.cards.slice(S.i).flatMap((z) => (z.k === 'word' && z.from !== 'again' ? [z.id] : []))); let y = await makeQ(c.q.id, { mode: c.q.mode, salt: 3 }); for (let k = 4; y && k < 8 && y.p.s === c.q.p.s && y.p.v === c.q.p.v; k++) y = await makeQ(c.q.id, { mode: c.q.mode, salt: k }); if (y && y.mode === c.q.mode && y.os && !S.cards.some((z) => z.k === 'nv' && z.nv.s === y.p.s && z.nv.v === y.p.v)) { c.q.opts = y.opts; c.q.right = y.right; c.q.os = y.os; c.q.p = y.p; } else if (y && y.right === c.q.right && y.mode === c.q.mode) { c.q.opts = y.opts; if (!S.cards.some((z) => z.k === 'nv' && z.nv.s === y.p.s && z.nv.v === y.p.v)) c.q.p = y.p; } c.q.mixed = 1; }
    body = cardQ(c);
  }
  else if (c.k === 'verse') { const all = await surah(c.s), V = all[c.v - 1], was = S.cards.findIndex((x) => x.k === 'verse') === S.i && c.v > 1 ? all[c.v - 2] : null; body = cardVerse(c, V, trText(V), was && was.t.length <= 14 ? was : null); }
  else if (c.k === 'start') body = cardStart(c);
  else if (c.k === 'ears') body = cardEars(c, await surah(c.s));
  else if (c.k === 'match') body = cardMatch(c);
  else if (c.k === 'word') body = cardWord(c, await places(byId.get(c.id)!));
  else if (c.k === 'find') { await prep(c); store(); body = cardFind(c, (await surah(c.s)).slice(c.a - 1, c.b)); }
  else if (c.k === 'forms') body = await cardForms(c);
  else if (c.k === 'who') body = await cardWho(c);
  else if (c.k === 'nv') { await prep(c); body = cardNv(c, (await surah(c.nv.s))[c.nv.v - 1]); }
  el.innerHTML = head() + `<div class="cardin ${shown === S.i ? '' : 'new'}">${body}</div>`;
  const nx = S.cards[S.i + 1]; if (nx) prep(nx).catch(() => { /* tried again when it is shown */ });
  shown = S.i; el.dataset.card = c ? c.k : 'end';
  for (const e of el.querySelectorAll<HTMLElement>('[data-trk]')) { const [s, v] = e.dataset.trk!.split(':').map(Number); surah(s).then((vs) => { e.textContent = trText(vs[v - 1]); }); }
}

// ---------- sound ----------
async function sound(b: HTMLElement | null, run: () => Promise<boolean>) {
  if (playing() && b?.dataset.on) { stopAudio(); return false; }
  const icon = (on: boolean) => { if (!b) return; if (on) { b.dataset.on = '1'; b.setAttribute('aria-pressed', 'true'); } else { delete b.dataset.on; b.setAttribute('aria-pressed', 'false'); } const s = b.querySelector('svg'); if (s) s.outerHTML = on ? ICON_PAUSE : ICON_PLAY; };
  icon(true); try { return await run(); } catch (e) { if ((e as Error)?.name === 'NotAllowedError') return false; toast(t('audioBad')); return null; } finally { icon(false); }
}
const lit = (s: number, v: number) => (i: number) => light(`${s}:${v}`, i);
/** Sound that belongs to a card when it opens: the word of a listening question. */
/** The sound did not load: no more tries on every card. */
let noSound = false;
function autoplay() { const c = S.cards[S.i]; if (c?.k === 'q' && listening() && !noSound && hasSound(c.q) && c.q.chosen == null) void playEar(c); if (c?.k === 'who' && c.ear && c.chosen == null) void playWho(c); if (c?.k === 'word' && listening() && !/^(p|pr):/.test(c.id)) void sound($('[data-a="word"]'), () => playWord(c.p, lenOf(byId.get(c.id)!))).catch(() => {}); }
async function playWho(c: Card & { k: 'who' }) { const r = await sound($('[data-a="word"]'), () => playWord(c.p)); if (r === null && S.cards[S.i] === c && c.chosen == null) { c.ear = undefined; await render(); } }
async function playEar(c: Card & { k: 'q' }) {
  const r = await sound($('[data-a="word"]'), () => (c.q.whole ? playVerse(c.q.p.s, c.q.p.v) : playWord(c.q.p, lenOf(byId.get(c.q.id)!))));
  if (r === null && S.cards[S.i] === c && c.q.chosen == null) { noSound = true; await noEar(); await render(); } // no connection: ask by reading instead
}
/** From here on nothing is asked by ear. "Which word do you hear?" becomes a question about the meaning. */
function noEar() {
  for (const x of S.cards.slice(S.i)) if (x.k === 'q' && x.q.mode === 'ear') x.q.mode = 'recall'; else if (x.k === 'q' && x.q.mode === 'listen' && x.q.chosen == null) { x.q.mode = 'read'; x.q.hear = undefined; x.q.os = undefined; } // its choices are meanings already
}

// ---------- answering ----------
function answered(c: Card & { k: 'q' }, ok: boolean) {
  const q = c.q, day = dayNum();
  if (!q.again && !q.first) { review(q.id, ok, day, !!S.early && (state.w[q.id]?.due ?? 0) > day); S.rev++; if (ok) S.ok++; else if (!S.miss.includes(q.id)) S.miss.push(q.id); }
  // What it was mixed up with is a choice again next time: that is the real test.
  const z = ok || !q.chosen ? undefined : Object.keys(state.w).map((id) => byId.get(id)).find((y) => y && y.id !== q.id && (mean(y) === q.chosen || y.ar === q.chosen)); if (z) q.conf = z.id;
  if (!ok && askAgain(S, c, byId)) q.back = 1;
  sawVerse(q.p.s, q.p.v); save();
}
/** A new verse counts as understood when its meaning was chosen and every word asked in it was found. */
function nvDone(c: Card & { k: 'nv' }) {
  const ok = c.chosen === c.right && c.finds.every((f, i) => c.taps[i] === f.i), ear = !!c.heard && !c.read, key = `${c.nv.s}:${c.nv.v}`, old = state.nv[key];
  if (old) state.nv[key] = [old[0], old[1], old[2], dayNum(), ok ? 1 : 0, (old[5] || 0) + 1, old[6] ?? old[1]]; else { state.nv[key] = [dayNum(), ok ? 1 : 0, ear ? 1 : 0, dayNum(), ok ? 1 : 0, 0, c.chosen === c.right ? 1 : 0]; rollDay(); bump(3); if (ok) bump(2); }
  S.nvN = [(S.nvN?.[0] || 0) + (ok ? 1 : 0), (S.nvN?.[1] || 0) + (c.chosen === c.right ? 1 : 0), (S.nvN?.[2] || 0) + 1]; save();
}
/** One tapped word: a review of that word when it was waiting for one. */
function nvTap(c: Card & { k: 'nv' }, i: number) {
  const f = c.finds[c.taps.length], day = dayNum(), m = f.id ? state.w[f.id] : undefined, ok = i === f.i; c.taps.push(i);
  if (m && m.due <= day && m.l < day) { review(f.id!, ok, day); S.rev++; if (ok) S.ok++; else if (!S.miss.includes(f.id!)) S.miss.push(f.id!); }
  if (c.taps.length === c.finds.length) nvDone(c);
}
async function finish() {
  rollDay(); const c = counts(); state.grow[dayNum()] = [c.rem, c.learning];
  if (mode === 'day') { state.day.done4 = 1; lessonDone(S); try { localStorage.removeItem(SKEY); } catch { /* private mode */ } }
  save();
}
/** The passage is finished: it comes back later, sooner when little of it was right. */
function passageDone(c: Card & { k: 'find' }, day: number) { if (c.today) studiedPassage(c.s, c.a, c.b, day); else heardPassage(c.key, passageScore(c), day); const [ok, n] = c.pz?.res || [c.ok, c.qs.length]; S.back = [(S.back?.[0] || 0) + ok, (S.back?.[1] || 0) + n]; save(); }
/** On to the next card, without counting this one. */
async function leave() { S.i++; if (S.i >= S.cards.length) await finish(); else store(); await render(); window.scrollTo(0, 0); }
async function next() {
  const c = S.cards[S.i], day = dayNum(); stopAudio();
  if (c.k === 'find' && c.at < c.qs.length) { c.at++; c.tap = undefined; if (c.at === c.qs.length) passageDone(c, day); store(); await render(); window.scrollTo(0, 0); return; }
  if (c.k === 'ears' && c.at < c.e.length - 1) { c.at++; store(); await render(); window.scrollTo(0, 0); return; }
  if (c.k === 'match' && c.got.length < c.ids.length) return;
  if (c.k === 'start') { c.on.forEach((i) => claim(c.ids[i], day)); save(); if (c.on.length) S = await buildDay(false); else S.cards.shift(); shown = -1; store(); await render(); window.scrollTo(0, 0); autoplay(); return; }
  if (c.k === 'forms') { state.who[c.two ? 3 : 0] = day; state.who[1] ||= 0; state.who[2] ||= 0; save(); }
  if (c.k === 'word') { learn(c.id, day); sawVerse(c.p.s, c.p.v); if (c.from !== 'again' && !S.fresh.includes(c.id)) S.fresh.push(c.id); save(); }
  if (c.k === 'verse') { state.lv[`${c.s}:${c.v}`] = day; save(); }
  S.i++;
  if (S.i >= S.cards.length) await finish(); else store();
  await render(); window.scrollTo(0, 0); autoplay();
}

document.addEventListener('click', async (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-a]'); if (!b || !$('#lesson') || !S) return;
  const a = b.dataset.a!, c = S.cards[S.i];
  if (!c && (a === 'gain' || a === 'w')) { // the ending: listen once more, or look a word up
    if (a === 'w') { const [q, v] = b.closest<HTMLElement>('[data-vk]')!.dataset.vk!.split(':').map(Number); stopAudio(); openWordSheet(q, v, +b.dataset.i!); return; }
    const vk = [...document.querySelectorAll<HTMLElement>('.gain [data-vk]')].map((x) => x.dataset.vk!.split(':').map(Number)); if (vk.length) await sound(b, () => playRange(vk[0][0], vk[0][1], vk[vk.length - 1][1], () => {}, (v, i) => light(`${vk[0][0]}:${v}`, i))); return;
  }
  if (!c) return;
  if (a === 'next') { if (busy) return; busy = true; try { await next(); } finally { busy = false; } return; }
  if (a === 'speed') { state.set.speed = +b.dataset.v!; save(); b.parentElement!.querySelectorAll('.chip').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); return; }
  if (c.k === 'start' && a === 'st') { const k = +b.dataset.k!; c.on = c.on.includes(k) ? c.on.filter((x) => x !== k) : [...c.on, k]; store(); await render(); $(`[data-a="st"][data-k="${k}"]`)?.focus({ preventScroll: true }); return; }
  if (c.k === 'verse' && a === 'open') { c.open = 1; store(); await render(); window.scrollTo(0, 0); return; }
  if (c.k === 'match' && a === 'pair') {
    const s = b.dataset.s as 'a' | 'm', k = +b.dataset.k!; if (c.got.includes(k)) return; c.bad = undefined;
    if (!c.sel || c.sel[0] === s) c.sel = c.sel?.[1] === k ? undefined : [s, k];
    else { if (c.sel[1] === k) c.got.push(k); else c.bad = s === 'a' ? [k, c.sel[1]] : [c.sel[1], k]; c.sel = undefined; }
    store(); await render(); $(`[data-s="${s}"][data-k="${k}"]`)?.focus({ preventScroll: true });
    if (s === 'a' && listening() && !noSound && c.ps[k].c) { stopAudio(); playWord(c.ps[k]).catch(() => { noSound = true; }); }
    return;
  }
  // Meanings in place: a tap on a meaning puts it under the underlined word; a tap on a word chooses it, or takes its meaning away again.
  if (c.k === 'find' && c.pz && !c.pz.res && ((a === 'w' && b.closest('.plq')) || /^put/.test(a))) {
    const z = c.pz;
    if (a === 'w') { z.at = +b.dataset.i!; z.put[z.at] = null; }
    else if (a === 'put') { const k = +b.dataset.k!; if (z.put.includes(k)) return; if (z.put[z.at] != null) z.at = z.put.indexOf(null); if (z.at < 0) return; z.put[z.at] = k; const nx = z.put.findIndex((x, i) => x == null && i > z.at); z.at = nx >= 0 ? nx : z.put.indexOf(null); if (z.at < 0) z.at = 0; }
    else { stopAudio(); z.res = await puzzleCheck(z, (await surah(c.s))[z.v - 1]); passageDone(c, dayNum()); }
    store(); await render(); if (z.res) window.scrollTo(0, 0); return;
  }
  // Finding a word in a verse: a tap on a word is the answer.
  if ((a === 'w' && b.closest('.tapq')) || a === 'tapno') {
    const [, v] = (b.closest<HTMLElement>('[data-vk]')?.dataset.vk || '0:0').split(':').map(Number), i = a === 'w' ? +b.dataset.i! : -1; stopAudio();
    if (c.k === 'find') { c.tap = [v, i]; const q = c.qs[c.at]; if (v === q.v && i === q.i) c.ok++; }
    if (c.k === 'nv' && c.taps.length < c.finds.length) nvTap(c, i);
    store(); await render(); window.scrollTo(0, 0); return;
  }
  if (a === 'w') { const k = b.closest<HTMLElement>('[data-vk]')?.dataset.vk; if (!k || (c.k === 'q' && c.q.chosen == null) || (c.k === 'who' && c.chosen == null) || (c.k === 'verse' && c.solo && !c.open) || (c.k === 'nv' && (c.chosen == null || c.taps.length < c.finds.length))) return; const [s, v] = k.split(':').map(Number); stopAudio(); openWordSheet(s, v, +b.dataset.i!); return; }
  if (a === 'verse') { const [s, v] = c.k === 'q' ? [c.q.p.s, c.q.p.v] : c.k === 'word' ? [c.p.s, c.p.v] : c.k === 'verse' ? [c.s, c.v] : c.k === 'nv' ? [c.nv.s, c.nv.v] : c.k === 'who' ? [c.p.s, c.p.v] : [0, 0]; await sound(b, () => playVerse(s, v, lit(s, v))); return; }
  if (a === 'range' && c.k === 'find') {
    const asking = !!c.ear?.one && asksEar(c.ear) && !c.shown; // while it is a question, only the verse that is asked
    const r = await sound(b, () => playRange(c.s, asking ? c.ear!.v : c.a, asking ? c.ear!.v : c.b, () => {}, (v, i) => light(`${c.s}:${v}`, i)));
    // No connection: go on with the text.
    if (c.ear && c.ear.chosen == null && !c.ear.heard && S.cards[S.i] === c && !c.shown && r !== false) { if (r === null) c.shown = 1; else c.ear.heard = 1; store(); await render(); }
    return;
  }
  if (c.k === 'ears' && a === 'ears') {
    const e = c.e[c.at], r = await sound(b, () => playVerse(c.s, e.v, lit(c.s, e.v)));
    if (e.heard || e.chosen != null || S.cards[S.i] !== c || c.e[c.at] !== e) return;
    if (r === null) { noSound = true; await leave(); return; } // no connection: this exercise is left out
    e.heard = 1; store(); await render(); return;
  }
  if (c.k === 'ears' && a === 'earsans') { const e = c.e[c.at]; if (e.chosen != null) return; stopAudio(); e.chosen = e.opts[+b.dataset.k!] ?? ''; store(); await render(); window.scrollTo(0, 0); return; }
  if (c.k === 'ears' && a === 'earsskip') { stopAudio(); await leave(); return; }
  if (c.k === 'find' && c.ear && a === 'earans' && c.ear.chosen == null) { stopAudio(); c.ear.chosen = c.ear.opts[+b.dataset.k!] ?? ''; store(); await render(); window.scrollTo(0, 0); return; }
  if (c.k === 'find' && a === 'earskip') { stopAudio(); c.shown = 1; store(); await render(); window.scrollTo(0, 0); return; }
  if (a === 'text' && c.k === 'find') { c.shown = 1; stopAudio(); store(); await render(); window.scrollTo(0, 0); return; }
  if (c.k === 'word' && a === 'know') { if (busy) return; busy = true; try { stopAudio(); claim(c.id, dayNum()); sawVerse(c.p.s, c.p.v); await replaceWord(S, c.id); save(); store(); toast(t('knowOk')); if (S.i >= S.cards.length) await finish(); await render(); window.scrollTo(0, 0); } finally { busy = false; } return; }
  if (c.k === 'word' && a === 'word') { await sound(b, () => playWord(c.p, lenOf(byId.get(c.id)!))); return; }
  if (c.k === 'nv') {
    if (a === 'nvplay') { const r = await sound(b, () => playVerse(c.nv.s, c.nv.v)); if (r === null) c.read = 1; else if (r) c.heard = 1; if (r !== false && S.cards[S.i] === c && !c.chosen) await render(); return; }
    if (a === 'nvread') { stopAudio(); c.read = 1; await render(); return; }
    if (a === 'nvans' && !c.chosen) {
      stopAudio(); c.chosen = c.opts![+b.dataset.k!] ?? ''; if (!c.finds.length) nvDone(c); store(); await render(); window.scrollTo(0, 0);
    }
    return;
  }
  if (a === 'form') { const f = (await verbTable()).f[b.dataset.k!], V = (await surah(f[1]))[f[2] - 1]; await sound(null, () => playWord({ s: f[1], v: f[2], w: f[3], n: V.t.length, t: V.t, g: [] })); return; }
  if (a === 'quiet') { stopAudio(); setQuiet(true); save(); toast(t('quietOn')); noEar(); S.cards = S.cards.filter((x, i) => i <= S.i || x.k !== 'ears'); for (const x of S.cards.slice(S.i)) if (x.k === 'who') x.ear = undefined; store(); await render(); return; }
  if (c.k === 'who') { if (a === 'word') { await playWho(c); return; } if (a === 'whoans' && c.chosen == null) { c.chosen = c.opts[+b.dataset.k!] ?? ''; state.who[1] = (state.who[1] || 0) + 1; if (c.chosen === c.right) state.who[2] = (state.who[2] || 0) + 1; save(); store(); await render(); window.scrollTo(0, 0); } return; }
  if (c.k !== 'q') return;
  if (a === 'word') { await playEar(c); return; }
  if (a === 'ready') { reveal(c); return; }
  if (a === 'ans' && c.q.hear && c.q.mode === 'listen' && c.q.hear.chosen == null) { c.q.hear.chosen = c.q.hear.opts[+b.dataset.k!] ?? ''; store(); await render(); window.scrollTo(0, 0); return; }
  if (a === 'ans' && c.q.chosen == null) {
    c.q.chosen = c.q.opts[+b.dataset.k!] ?? ''; const ok = c.q.chosen === c.q.right; answered(c, ok); store(); stopAudio(); await render(); window.scrollTo(0, 0);
    if (listening() && !hasSound(c.q) && !noSound && byId.get(c.q.id)!.k === 'l' && (await clipOf(c.q.p).catch(() => null)) && S.cards[S.i] === c) playWord(c.q.p).catch(() => {});
  }
});

const AHEAD = 'fahm-ahead';
/** Today's study is made in advance and kept: each study is put together anew, and without a connection it could ask for a surah that is not on the phone. */
export async function makeAhead() {
  const x = await buildDay(); S = x; for (const c of x.cards) if (c.k === 'nv' || c.k === 'find') await prepNow(c);
  try { localStorage.setItem(AHEAD, JSON.stringify(x)); } catch { /* private mode */ }
}
const fromAhead = (e: unknown): Ses => { let x: Ses | null = null; try { x = JSON.parse(localStorage.getItem(AHEAD) || 'null') as Ses | null; } catch { /* unreadable */ } if (mode === 'day' && x && x.d === dayNum() && (x.n || 0) === lessonsToday() && x.cards.every((c) => (c.k !== 'q' && c.k !== 'word') || byId.has(c.k === 'q' ? c.q.id : c.id))) return x; throw e; };
/** Never a blank page: when something cannot load, it says so. */
export const start = () => begin().catch((e) => {
  console.warn(e); $('#lesson')!.innerHTML = `<h1 class="h2">${t('noNet')}</h1><p><button class="btn" id="retry">${t('retry')}</button></p><p><a class="lnk" href="${base()}">${t('tPlan')} ›</a></p>`;
  $('#retry')!.addEventListener('click', () => location.reload());
});
async function begin() {
  if (!$('#lesson')) return;
  document.body.classList.add('focus');
  await ready(); [byId, ss] = await Promise.all([itemById(), surahs()]); 
  const old = mode === 'day' ? (() => { try { return JSON.parse(localStorage.getItem(SKEY) || 'null') as Ses | null; } catch { return null; } })() : null;
  // Both lessons of today are done and nothing is open: Today says so and offers extra practice.
  if (mode === 'day' && lessonsToday() >= DAILY && !(old && old.d === dayNum() && old.i > 0 && old.i < old.cards.length)) { location.replace(base()); return; }
  S = old && old.d === dayNum() && (old.i > 0 || old.n === lessonsToday()) && old.i < old.cards.length && old.cards.every((c) => (c.k !== 'q' && c.k !== 'word') || byId.has(c.k === 'q' ? c.q.id : c.id)) ? old : mode === 'day' ? await buildDay().catch(fromAhead) : await buildExtra(mode);
  store(); await render();
}

document.addEventListener('click', async (e) => {
  if (!(e.target as HTMLElement).closest('[data-share]') || !S) return;
  const n = S.fresh.reduce((a, id) => a + (byId.get(id)?.n || 0), 0), [hk, hn] = heardOf(), text = hk && hk === hn && S.cards.some((c) => c.k === 'ears' && c.s === 1) ? t('shareE') : S.fresh.length > 1 ? t('shareN', { k: S.fresh.length, n: num(n) }) : t('share0'), url = location.origin + base();
  try { if (navigator.share) await navigator.share({ text, url }); else { await navigator.clipboard.writeText(`${text} ${url}`); toast(t('copied')); } } catch { /* closed without sharing */ }
});
