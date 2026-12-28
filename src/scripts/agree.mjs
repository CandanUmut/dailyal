// Does the sourced meaning at one place agree with the meaning the word is taught with? Used by the app and by the data build.
const low = (/** @type {string} */ s) => s.toLocaleLowerCase('tr-TR').replace(/\([^)]*\)/g, ' ').replace(/şahid/g, 'şahit').replace(/['’`⁎]/g, '').replace(/â/g, 'a').replace(/î/g, 'i').replace(/û/g, 'u').replace(/[^\p{L}\s]/gu, ' ');
/** @type {Record<string, string>} */
const SOFT = { p: '[pb]', b: '[pb]', ç: '[çc]', c: '[çc]', t: '[td]', d: '[td]', k: '[kğg]', ğ: '[kğg]' };
const HELP = /^(etmek|olmak|kılmak|vermek|yapmak|çok|daha|bir|ki|eden|olan)$/;
/** One Turkish word with any ending: "sormak" fits "sorarlar", "kitap" fits "kitabı", "oğul" fits "oğlu". */
const wordRe = (/** @type {string} */ w) => {
  if (w === 'demek') return /(^|\s)(de(di|r|yin|mek|mi|se|yip)|diy)/u;
  const verb = /m[ae]k$/.test(w) && w.length > 4, s = verb ? w.slice(0, -3) : w, a = s.length > 6 ? s.slice(0, 6) : s;
  const drop = !verb && s.length <= 5 ? s.replace(/^(.+)[ıiuü]([^aeıioöuü])$/, '$1$2') : a;
  return new RegExp(`(^|\\s)(${a.slice(0, -1)}${SOFT[a.slice(-1)] || a.slice(-1)}${a.length < 3 && !verb ? '(\\s|$)' : ''}|${drop})`, 'u');
};
/** @param {string | null | undefined} taught @param {string | null | undefined} here */
export function agreesTr(taught, here) {
  if (!taught || !here) return false; const g = low(here);
  return taught.replace(/\([^)]*\)/g, '').split(', ').some((m) => { const all = low(m).split(/\s+/).filter(Boolean), ws = all.filter((w) => !HELP.test(w)); return (ws.length ? ws : all).every((w) => wordRe(w).test(g)); });
}
