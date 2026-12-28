// The mark on Today: a dot while today's study is still open.
import { state } from './store';
import { $, dayNum } from './util';
export function badge() { const a = $('.nav a[data-tab="today"]'); if (a) a.classList.toggle('todo', !state.lessonDays[dayNum()] && Object.keys(state.lessonDays).length > 0); }
