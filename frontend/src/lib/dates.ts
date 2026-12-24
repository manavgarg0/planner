// Dates are plain 'YYYY-MM-DD' strings everywhere, in the device's own time zone.
export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const MON3 = MONTHS.map(m => m.slice(0, 3));
export const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export const pad = (n: number) => String(n).padStart(2, '0');
export const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const fromIso = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (s: string, n: number) => { const d = fromIso(s); d.setDate(d.getDate() + n); return iso(d); };
export const today = () => iso(new Date());
/** The Monday of the week containing the date. */
export const mondayOf = (s: string) => { const d = fromIso(s); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return iso(d); };
export const daysInMonth = (y: number, m: number) => new Date(y, m + 1, 0).getDate();
export const monthRange = (y: number, m: number): [string, string] => [`${y}-${pad(m + 1)}-01`, `${y}-${pad(m + 1)}-${pad(daysInMonth(y, m))}`];
export const quarterOf = (s: string) => Math.floor(fromIso(s).getMonth() / 3) + 1;
export const fmt = (s: string, o: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }) => fromIso(s).toLocaleDateString('en-IN', o);
export const fmtDay = (s: string) => fmt(s, { weekday: 'short', day: 'numeric', month: 'short' });
export const fmtLong = (s: string) => fmt(s, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
export const daysBetween = (a: string, b: string) => Math.round((fromIso(b).getTime() - fromIso(a).getTime()) / 864e5);
/** Weekday index with Monday as 0. */
export const weekday = (s: string) => (fromIso(s).getDay() + 6) % 7;

export function isoWeek(s: string) {
  const d = fromIso(s); d.setDate(d.getDate() + 3 - (d.getDay() + 6) % 7);
  const w1 = new Date(d.getFullYear(), 0, 4);
  return 1 + Math.round(((d.getTime() - w1.getTime()) / 864e5 - 3 + (w1.getDay() + 6) % 7) / 7);
}
/** "Today", "Tomorrow", "Yesterday", otherwise "Fri, 8 Jan". */
export function relDate(s: string) {
  const n = daysBetween(today(), s);
  if (n === 0) return 'Today';
  if (n === 1) return 'Tomorrow';
  if (n === -1) return 'Yesterday';
  return fmtDay(s);
}
