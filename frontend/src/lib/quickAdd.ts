// Turns "Call Priya tomorrow ! #business" into a to-do with a date, priority and area.
import { AREAS } from './format';
import { MONTHS, addDays, fromIso, iso, mondayOf, today } from './dates';

const DOWN: Record<string, number> = { mon: 0, monday: 0, tue: 1, tues: 1, tuesday: 1, wed: 2, wednesday: 2, thu: 3, thur: 3, thurs: 3, thursday: 3, fri: 4, friday: 4, sat: 5, saturday: 5, sun: 6, sunday: 6 };
const MONN: Record<string, number> = { sept: 8 };
MONTHS.forEach((m, i) => { MONN[m.toLowerCase()] = i; MONN[m.slice(0, 3).toLowerCase()] = i; });

function dayMonth(d: number, mo: number, y?: string) {
  if (!(mo >= 0 && mo <= 11 && d >= 1 && d <= 31)) return undefined;
  let dt = new Date(y ? +y : new Date().getFullYear(), mo, d);
  if (!y && iso(dt) < today()) dt = new Date(dt.getFullYear() + 1, mo, d);
  return dt.getMonth() === mo ? iso(dt) : undefined;
}

/** An ISO date, null for "no date", or undefined when the words are not a date. */
export function parseDateWords(words: string[]): string | null | undefined {
  const s = words.join(' '), t = today();
  let m: RegExpMatchArray | null;
  if (/^(today|tod|tonight)$/.test(s)) return t;
  if (/^(tomorrow|tmrw|tmr)$/.test(s)) return addDays(t, 1);
  if (/^(someday|no date|nodate)$/.test(s)) return null;
  if (s === 'next week') return addDays(mondayOf(t), 7);
  if (s === 'next month') { const d = fromIso(t); return iso(new Date(d.getFullYear(), d.getMonth() + 1, 1)); }
  if (s === 'this weekend' || s === 'weekend') { const d = addDays(mondayOf(t), 5); return d < t ? addDays(d, 7) : d; }
  if ((m = s.match(/^(next |this )?([a-z]+)$/)) && m[2] in DOWN) {
    const d = addDays(mondayOf(t), DOWN[m[2]]);
    if (m[1] === 'next ') return addDays(d, 7);
    if (m[1] === 'this ') return d < t ? addDays(d, 7) : d;
    return d <= t ? addDays(d, 7) : d;
  }
  if ((m = s.match(/^in (\d{1,3}) (day|week|month)s?$/))) {
    if (m[2] === 'month') { const d = fromIso(t); d.setMonth(d.getMonth() + +m[1]); return iso(d); }
    return addDays(t, +m[1] * (m[2] === 'week' ? 7 : 1));
  }
  if ((m = s.match(/^(\d{1,2})(?:st|nd|rd|th)? ([a-z]+)(?: (\d{4}))?$/)) && m[2] in MONN) return dayMonth(+m[1], MONN[m[2]], m[3]);
  if ((m = s.match(/^([a-z]+) (\d{1,2})(?:st|nd|rd|th)?(?: (\d{4}))?$/)) && m[1] in MONN) return dayMonth(+m[2], MONN[m[1]], m[3]);
  if ((m = s.match(/^(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{4}))?$/))) return dayMonth(+m[1], +m[2] - 1, m[3]);
  return undefined;
}

export interface Quick { title: string; due_date: string | null | undefined; priority: number; area: string | null }

export function parseQuick(text: string): Quick {
  const out: Quick = { title: '', due_date: undefined, priority: 2, area: null };
  let words = text.trim().split(/\s+/).filter(Boolean).filter(w => {
    const l = w.toLowerCase();
    if (/^#\w+$/.test(l)) { const a = AREAS.find(x => x.toLowerCase().startsWith(l.slice(1))); if (a) { out.area = a; return false; } }
    if (['!', '!!', '!!!', '!high', 'p1'].includes(l)) { out.priority = 1; return false; }
    if (['!low', 'p3'].includes(l)) { out.priority = 3; return false; }
    return true;
  });
  const low = () => words.map(w => w.toLowerCase().replace(/[,.]$/, ''));
  let found = false;
  for (const n of [3, 2, 1]) {                       // date words at the end: "… next monday", "… 12 jan"
    if (words.length <= n) continue;
    const d = parseDateWords(low().slice(-n)); if (d === undefined) continue;
    words = words.slice(0, -n);
    if (words.length > 1 && ['on', 'by', 'due', 'for'].includes(words[words.length - 1].toLowerCase())) words.pop();
    out.due_date = d; found = true; break;
  }
  if (!found) for (const n of [3, 2, 1]) {           // or at the start: "tomorrow call …"
    if (words.length <= n) continue;
    const d = parseDateWords(low().slice(0, n)); if (d === undefined) continue;
    words = words.slice(n); out.due_date = d; break;
  }
  out.title = words.join(' ');
  return out;
}
