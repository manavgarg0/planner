export const AREAS = ['Personal', 'Business', 'Health', 'Finance', 'Learning', 'Relationships'];
export const STAGES: [string, string][] = [['lead', 'Lead'], ['proposal', 'Proposal'], ['active', 'Active'], ['completed', 'Completed'], ['lost', 'Lost']];
export const REVENUE_CATEGORY = 'Consulting';
export const MOD = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl ';
/** True when the planner is running on your own computer rather than hosted. */
export const LOCAL = typeof location !== 'undefined' && ['127.0.0.1', 'localhost'].includes(location.hostname);

export const sum = <T>(arr: T[], f: (x: T) => unknown = x => x) => arr.reduce((a, x) => a + (Number(f(x)) || 0), 0);
export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const pct = (a: number, b: number) => b > 0 ? clamp(a / b, 0, 1) : 0;

const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
export const money = (v: unknown) => inr.format(Math.round(Number(v) || 0));
/** Short rupee amounts: ₹1.2L, ₹3.4Cr, ₹25K. */
export const compact = (v: number) => {
  const a = Math.abs(v);
  if (a >= 1e7) return `₹${+(v / 1e7).toFixed(1)}Cr`;
  if (a >= 1e5) return `₹${+(v / 1e5).toFixed(1)}L`;
  if (a >= 1e3) return `₹${+(v / 1e3).toFixed(0)}K`;
  return `₹${Math.round(v)}`;
};
export const numFmt = (v: unknown) => (Math.round((Number(v) || 0) * 10) / 10).toLocaleString('en-IN');
export const areaColor = (a?: string | null) => `var(--a-${String(a || 'Personal').toLowerCase()})`;
export const plural = (n: number, one: string, many = one + 's') => n === 1 ? one : many;
