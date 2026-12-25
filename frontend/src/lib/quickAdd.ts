// Turns "Call Priya tomorrow 5pm ! #business" into a to-do with a date, time, priority and area.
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

/** "5pm", "5:30pm" or "17:30" as "17:00" / "17:30"; undefined when the word is not a time. */
export function parseTimeWord(w: string): string | undefined {
  let m = /^(\d{1,2})(?::(\d{2}))?(am|pm)$/.exec(w);
  if (m) {
    const h = +m[1], min = +(m[2] || 0);
    if (h < 1 || h > 12 || min > 59) return undefined;
    return `${String((h % 12) + (m[3] === 'pm' ? 12 : 0)).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
  }
  m = /^(\d{1,2}):(\d{2})$/.exec(w);
  if (m && +m[1] < 24 && +m[2] < 60) return `${m[1].padStart(2, '0')}:${m[2]}`;
  return undefined;
}
const REPEAT_WORDS: Record<string, string> = {
  daily: 'daily', weekly: 'weekly', monthly: 'monthly', yearly: 'yearly',
  'every day': 'daily', 'every weekday': 'weekdays', 'every week': 'weekly', 'every month': 'monthly', 'every year': 'yearly',
};

export interface Quick { title: string; due_date: string | null | undefined; priority: number; area: string | null; due_time?: string; repeat?: string }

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
  const dropJoiner = (list: string[]) => { if (words.length > 1 && list.includes(words[words.length - 1].toLowerCase())) words.pop(); };
  // The end of the line may carry a date, a time and a repeat, in any order: "… tomorrow 5pm", "… 1 jan every month".
  let dated = false;
  for (let again = true; again;) {
    again = false;
    for (const n of [2, 1]) {
      if (out.repeat || words.length <= n) continue;
      const r = REPEAT_WORDS[low().slice(-n).join(' ')]; if (!r) continue;
      words = words.slice(0, -n); out.repeat = r; again = true; break;
    }
    if (!out.due_time && words.length > 1) {
      const t = parseTimeWord(low()[words.length - 1]);
      if (t) { words.pop(); dropJoiner(['at', 'by']); out.due_time = t; again = true; }
    }
    if (!dated) for (const n of [3, 2, 1]) {
      if (words.length <= n) continue;
      const d = parseDateWords(low().slice(-n)); if (d === undefined) continue;
      words = words.slice(0, -n); dropJoiner(['on', 'by', 'due', 'for']);
      out.due_date = d; dated = true; again = true; break;
    }
  }
  if (!dated) for (const n of [3, 2, 1]) {           // or the date first: "tomorrow call …"
    if (words.length <= n) continue;
    const d = parseDateWords(low().slice(0, n)); if (d === undefined) continue;
    words = words.slice(n); out.due_date = d; break;
  }
  out.title = words.join(' ');
  return out;
}
