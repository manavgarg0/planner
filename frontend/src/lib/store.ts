// All of the planner's data and the rules for changing it.
//
// Components read from `S` and `UI` and call the functions here. Every change is applied to the
// data in memory and drawn at once (refresh), then sent to the server in the background, one
// request at a time and in the order the changes were made. If a save fails, the planner says so
// and reloads what the server actually has.
import { addDays, fmtDay, monthRange, nextDue, occursOn, quarterOf, relDate, today } from './dates';
import { LOCAL, REVENUE_CATEGORY, clamp, money, pct, plural, sum } from './format';
import { STYLES } from './looks';
import { parseQuick } from './quickAdd';
import { toast } from './toast';
import type { Data, Goal, HabitLog, HealthLog, Invoice, Journal, KeyResult, PlanEvent, RowOf, Table, Task, ViewName } from './types';

type AnyRow = { id: number; _key?: string; [k: string]: any };
export interface Speed { app_region: string; hosted: boolean; database: string; db_region: string; db_ms: number; total: number }
export interface ApiError extends Error { status?: number; info?: any }

export const VIEW_NAMES: ViewName[] = ['today', 'calendar', 'tasks', 'goals', 'habits', 'journal', 'finance', 'business', 'settings'];

export const S = {
  data: {} as Data,
  settings: {} as Record<string, string | null | undefined>,
  view: 'today' as ViewName,
  logs: new Set<string>(),                                   // "habitId|date" for every habit check-in
  sync: 'saved' as 'saved' | 'saving' | 'error',
  auth: false,                                               // true when this copy of the planner has a login
  me: null as null | { email: string | null; name: string | null },   // the account that is signed in
  ways: { google: false, password: true },                   // how this copy lets people sign in
  phase: 'loading' as 'loading' | 'ready' | 'login' | 'error',
  bootError: null as null | { status?: number; message: string },
};
/** The year being planned. Chosen from your data in pickYear(). */
export let YEAR = new Date().getFullYear();

export const UI = {
  calMode: 'month' as 'year' | 'month' | 'week', calDate: today(),
  taskFilter: 'today', taskArea: '',
  goalQ: 1,
  habitYear: new Date().getFullYear(), habitMonth: new Date().getMonth(), habitTab: 'habits' as 'habits' | 'health',
  checkin: '' as '' | 'open',                                // Today's check-in card
  bizYear: new Date().getFullYear(),                         // Business shows the calendar year, not the year being planned
  finYear: new Date().getFullYear(), finMonth: new Date().getMonth() as number | 'year',
  journalDate: today(),
  speed: null as null | 'checking' | Speed | { error: string },
};
const UI_KEEP = ['calMode', 'taskFilter', 'taskArea', 'checkin'] as const;   // remembered between visits
try {
  const saved = JSON.parse(localStorage.getItem('planner.ui') || '{}');
  for (const k of UI_KEEP) if (typeof saved[k] === 'string') (UI as any)[k] = saved[k];
  if (UI.taskFilter === 'overdue') UI.taskFilter = 'today';   // "Overdue" is now the top of the Today list
} catch { /* first visit, or storage unavailable */ }
const saveUI = () => { try { localStorage.setItem('planner.ui', JSON.stringify(Object.fromEntries(UI_KEEP.map(k => [k, UI[k]])))); } catch { /* ignore */ } };

// ---------------------------------------------------------------- telling React that something changed
let version = 0;
const subs = new Set<() => void>();
export const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export const getVersion = () => version;
/** Call after changing S or UI. Everything on screen is redrawn from the current data. */
export function refresh() {
  if (S.data.habit_logs) S.logs = new Set(S.data.habit_logs.map(l => l.habit_id + '|' + l.date));
  saveUI();
  version++;
  subs.forEach(f => f());
}

// ---------------------------------------------------------------- talking to the server
export async function api(method: string, path: string, body?: unknown): Promise<any> {
  try {
    const r = await fetch('/api/' + path, {
      method, headers: { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const j = await r.json().catch(() => null);
    if (!r.ok) { const err: ApiError = new Error(j?.error || r.statusText || 'Request failed'); err.status = r.status; err.info = j; throw err; }
    return j;
  } catch (e) {
    if (e instanceof TypeError) {
      const err: ApiError = new Error(LOCAL ? "Can't reach the planner. Start it again with: python3 backend/server.py" : "Can't reach the planner. Check your internet connection.");
      err.status = 0; throw err;
    }
    if ((e as ApiError).status === 401 && path !== 'login') { needLogin(e as ApiError); refresh(); }
    throw e;
  }
}
/** The server said "not signed in", and which ways of signing in it offers. */
function needLogin(e: ApiError) {
  S.phase = 'login';
  if (e.info && 'google' in e.info) S.ways = { google: !!e.info.google, password: !!e.info.password };
}
export async function loadAll() {
  const data = await api('GET', 'all');
  S.auth = !!data._auth; delete data._auth;
  S.me = data._me || null; delete data._me;
  S.data = data;
  for (const [row, p] of pendingDeletes) (S.data as any)[p.t] = rowsOf(p.t).filter(r => r.id !== row.id);
  S.settings = Object.fromEntries(S.data.settings.map(r => [r.key, r.value]));
}
export async function boot() {
  try { await loadAll(); pickYear(); applyTheme(); S.phase = 'ready'; }
  catch (e) {
    const err = e as ApiError;
    if (err.status === 401) needLogin(err);
    else { S.phase = 'error'; S.bootError = { status: err.status, message: err.message }; }
  }
  refresh();
}
export async function login(password: string) {
  await api('POST', 'login', { password });
  await loadAll(); pickYear(); applyTheme();
  S.phase = 'ready'; refresh();
}
export async function logout() { await whenSaved(); await api('POST', 'logout'); location.reload(); }
/** Deletes the signed-in account and everything in its planner. There is no undo. */
export async function deleteAccount() {
  for (const p of pendingDeletes.values()) clearTimeout(p.timer);
  pendingDeletes.clear();
  await whenSaved();
  await api('DELETE', 'account');
  try { localStorage.removeItem('planner.look'); localStorage.removeItem('planner.ui'); } catch { /* ignore */ }
  location.href = '/';
}
/** Why a Google sign-in did not work: Google sends the browser back with ?signin=reason. */
export const signinProblem = new URLSearchParams(location.search).get('signin');
if (signinProblem) history.replaceState(null, '', location.pathname + location.hash);

// ---------------------------------------------------------------- saving
const DEFAULTS: Partial<Record<Table, AnyRow | object>> = {   // what the database fills in for a new row, so it looks right before the server answers
  tasks: { status: 'todo', priority: 2, area: 'Personal' }, events: { area: 'Personal' },
  goals: { status: 'active', area: 'Personal', sort: 0 }, key_results: { quarter: 1, target: 1, current: 0 },
  habits: { area: 'Health', target_per_week: 7, archived: 0, sort: 0 }, transactions: { type: 'expense', amount: 0 },
  budgets: { type: 'expense', monthly_amount: 0 }, savings_goals: { target: 0, saved: 0 },
  clients: { stage: 'lead', value: 0 }, invoices: { status: 'draft', amount: 0 },
};
const REFS: Partial<Record<Table, [Table, string][]>> = { goals: [['key_results', 'goal_id'], ['tasks', 'goal_id']], habits: [['habit_logs', 'habit_id']], clients: [['invoices', 'client_id']] };
const CASCADE: Partial<Record<Table, [Table, string, 'delete' | 'clear'][]>> = { goals: [['key_results', 'goal_id', 'delete'], ['tasks', 'goal_id', 'clear']], habits: [['habit_logs', 'habit_id', 'delete']], clients: [['invoices', 'client_id', 'clear']] };
const FKS = ['goal_id', 'client_id', 'habit_id'];

interface Job { key: string; send: () => Promise<any>; done: (res: any, last: boolean) => boolean }
const queue: Job[] = [];
const waiting = new Map<string, number>();
const alias = new Map<number, number>();                     // temporary id -> the id the server gave
const idlers: (() => void)[] = [];
let pumping = false, tmpSeq = 0;

const rowsOf = (t: Table) => S.data[t] as AnyRow[];
/** Stable key for a row, even before the server has given it an id. */
export const kid = (r: { id: number; _key?: string }) => r._key || r.id;
/** Sort order by age; rows not saved yet count as the newest. */
export const ord = (r: { id: number }) => r.id < 0 ? 1e15 - r.id : r.id;
export const realId = (id: number | string) => alias.get(+id) ?? +id;
const sendable = (obj: AnyRow | object) => { const o: any = { ...obj }; for (const k of FKS) if (o[k] < 0) o[k] = realId(o[k]); return o; };
export const byId = <T extends Table>(t: T, id: number | string) => { const real = realId(id); return (S.data[t] as RowOf<T>[]).find(r => r.id === real); };

function setSync(state: typeof S.sync) { if (S.sync !== state) { S.sync = state; refresh(); } }
function enqueue(key: string, send: Job['send'], done: Job['done'] = () => false) {
  waiting.set(key, (waiting.get(key) || 0) + 1);
  queue.push({ key, send, done }); setSync('saving'); void pump();
}
async function pump() {
  if (pumping) return; pumping = true;
  while (queue.length) {
    const job = queue[0];
    let res: any;
    try { res = await job.send(); }
    catch (e) { pumping = false; return saveFailed(e as ApiError); }
    if (queue[0] !== job) continue;                          // the queue was reset while this was in flight
    queue.shift();
    const left = (waiting.get(job.key) || 1) - 1;
    if (left) waiting.set(job.key, left); else waiting.delete(job.key);
    if (job.done(res, !left)) refresh();                     // only redraw when the server's answer changes something
  }
  pumping = false;
  setSync('saved'); idlers.splice(0).forEach(f => f());
}
/** Resolves once every change made so far has reached the server. */
export const whenSaved = () => (queue.length || pumping) ? new Promise<void>(r => idlers.push(r)) : Promise.resolve();
export const hasUnsaved = () => queue.length > 0;
async function saveFailed(e: ApiError) {
  queue.length = 0; waiting.clear(); setSync('error'); idlers.splice(0).forEach(f => f());
  if (e.status === 401) return;                              // the login screen is showing; everything reloads after login
  toast(`That change was not saved. ${e.message}`, { kind: 'error', ms: 7000 });
  try { await loadAll(); S.sync = 'saved'; refresh(); } catch { /* still unreachable; reloads when the connection returns */ }
}
export async function reloadIfBroken() {
  if (S.sync !== 'error' || queue.length) return;
  try { await loadAll(); S.sync = 'saved'; refresh(); } catch { /* not yet */ }
}

function localRow(t: Table, obj: object): AnyRow {
  const row: AnyRow = { id: -(++tmpSeq), _key: 'n' + tmpSeq, created_at: new Date().toISOString().slice(0, 19).replace('T', ' '), ...DEFAULTS[t], ...obj };
  rowsOf(t).push(row); return row;
}
function merge(row: AnyRow, srv: AnyRow) { let changed = false; for (const k in srv) if (row[k] !== srv[k]) { row[k] = srv[k]; changed = true; } return changed; }
/** The server answered for a row we drew early: take its real id, and its values if nothing newer is waiting. */
function adopt(t: Table, row: AnyRow, srv: AnyRow | null, last: boolean) {
  if (!srv) return false;
  let changed = false;
  if (row.id !== srv.id) {
    alias.set(row.id, srv.id);
    for (const [ct, fk] of REFS[t] || []) for (const c of rowsOf(ct)) if (c[fk] === row.id) c[fk] = srv.id;
    row.id = srv.id; changed = true;
  }
  return (last ? merge(row, srv) : false) || changed;
}
export function create<T extends Table>(t: T, obj: Partial<RowOf<T>>): RowOf<T> {
  const row = localRow(t, obj); refresh();
  enqueue(`${t}:${row._key}`, () => api('POST', t, sendable(obj)), (srv, last) => adopt(t, row, srv, last));
  return row as RowOf<T>;
}
/** Journal and health: one row per day. */
export function upsert<T extends 'journal' | 'health_logs'>(t: T, obj: Partial<RowOf<T>> & { date: string }): RowOf<T> {
  let row = rowsOf(t).find(r => r.date === obj.date);
  if (row) Object.assign(row, obj); else row = localRow(t, obj);
  const target = row;
  refresh();
  enqueue(`${t}:${kid(target)}`, () => api('POST', t, { ...obj, _upsert: 1 }), (srv, last) => adopt(t, target, srv, last));
  return target as RowOf<T>;
}
/** A to-do moved to another day loses the place it was dragged to in the old day's list. */
function onMove<T extends Table>(t: T, row: AnyRow, obj: Partial<RowOf<T>>): Partial<RowOf<T>> {
  const o = obj as AnyRow;
  return t === 'tasks' && 'due_date' in o && o.due_date !== row.due_date && !('sort' in o) && row.sort != null ? { ...obj, sort: null } : obj;
}
export function patch<T extends Table>(t: T, id: number | string, change: Partial<RowOf<T>>): RowOf<T> | null {
  const row = byId(t, id) as AnyRow | undefined; if (!row) return null;
  const obj = onMove(t, row, change);
  Object.assign(row, obj); refresh();
  enqueue(`${t}:${kid(row)}`, () => api('PUT', `${t}/${row.id}`, sendable(obj)), (srv, last) => last && srv ? merge(row, srv) : false);
  return row as RowOf<T>;
}
export function setSetting(k: string, v: string | number | null) {
  S.settings[k] = v == null ? null : String(v);
  refresh();
  enqueue(`settings:${k}`, () => api('POST', 'settings', { key: k, value: v == null ? null : String(v), _upsert: 1 }));
}
/** Change fields and offer Undo. */
export function patchUndo<T extends Table>(t: T, id: number | string, change: Partial<RowOf<T>>, msg: string) {
  const row = byId(t, id) as AnyRow | undefined; if (!row) return;
  const obj = onMove(t, row, change);
  const prev = Object.fromEntries(Object.keys(obj).map(k => [k, row[k]])) as Partial<RowOf<T>>;
  patch(t, id, obj);
  toast(msg, { action: 'Undo', onAction: () => patch(t, row.id, prev) });
}
/** Hide now, delete on the server a few seconds later unless undone. */
const pendingDeletes = new Map<AnyRow, { t: Table; timer: ReturnType<typeof setTimeout> }>();
export function softDelete(t: Table, id: number | string, label = 'Item') {
  const row = byId(t, id) as AnyRow | undefined; if (!row) return;
  (S.data as any)[t] = rowsOf(t).filter(r => r !== row);
  const commit = () => {
    pendingDeletes.delete(row);
    for (const [ct, fk, mode] of CASCADE[t] || []) {         // what the database does to rows that pointed at this one
      if (mode === 'delete') (S.data as any)[ct] = rowsOf(ct).filter(c => c[fk] !== row.id);
      else for (const c of rowsOf(ct)) if (c[fk] === row.id) c[fk] = null;
    }
    enqueue(`${t}:${kid(row)}`, () => api('DELETE', `${t}/${row.id}`));
    refresh();
  };
  pendingDeletes.set(row, { t, timer: setTimeout(commit, 6000) });
  refresh();
  toast(`${label} deleted`, {
    action: 'Undo', ms: 5500,
    onAction: () => {
      const p = pendingDeletes.get(row); if (!p) return;
      clearTimeout(p.timer); pendingDeletes.delete(row);
      rowsOf(t).push(row); rowsOf(t).sort((x, y) => ord(x) - ord(y)); refresh();
    },
  });
}
/** Delete at once, with no message: for a row the planner itself made a moment ago. */
function remove(t: Table, row: AnyRow) {
  (S.data as any)[t] = rowsOf(t).filter(r => r !== row);
  refresh();
  enqueue(`${t}:${kid(row)}`, () => api('DELETE', `${t}/${row.id}`));
}
/** Deletes still inside their undo window are sent as the page closes. */
export function flushDeletes() {
  for (const [row, p] of pendingDeletes) { clearTimeout(p.timer); if (row.id > 0) void fetch(`/api/${p.t}/${row.id}`, { method: 'DELETE', keepalive: true }); }
  pendingDeletes.clear();
}

// ---------------------------------------------------------------- the planning year
/** Vision, word of the year and revenue target are stored per year, e.g. "vision:2027". */
export const yk = (k: string) => `${k}:${YEAR}`;
export const ySetting = (k: string) => S.settings[yk(k)] ?? '';
/** The revenue target for a year; a year without one carries the previous year's. */
export const revenueTarget = (y = YEAR) => Number(S.settings[`revenue_target:${y}`]) || Number(S.settings[`revenue_target:${y - 1}`]) || 0;
export const yearGoals = () => S.data.goals.filter(g => (g.year || YEAR) === YEAR);
export const inYear = (s?: string | null) => !!s && s.startsWith(String(YEAR));
export const defaultQuarter = () => inYear(today()) ? quarterOf(today()) : (today() < String(YEAR) ? 1 : 4);
/** Open on the year you chose while it is current or still ahead; once it has passed, move to the current year. */
export function pickYear() {
  const cur = new Date().getFullYear(), saved = parseInt(S.settings.year || '', 10);
  YEAR = saved >= cur && saved <= cur + 5 ? saved : cur;
  UI.goalQ = defaultQuarter();
}
export function setYear(y: number) {
  YEAR = clamp(Math.round(y) || new Date().getFullYear(), 2000, 2100);
  UI.goalQ = defaultQuarter();
  setSetting('year', YEAR);
}

// ---------------------------------------------------------------- reading the data
/** Open before done; then the order you dragged them into; then priority, time of day, and age. */
export const taskSort = (a: Task, b: Task) =>
  Number(a.status === 'done') - Number(b.status === 'done')
  || (a.sort != null && b.sort != null ? a.sort - b.sort : Number(a.sort == null) - Number(b.sort == null))
  || (a.priority || 2) - (b.priority || 2)
  || (a.due_time || '~').localeCompare(b.due_time || '~')
  || ord(a) - ord(b);
export const tasksOn = (d: string) => S.data.tasks.filter(t => t.due_date === d).sort(taskSort);
const byStart = (a: PlanEvent, b: PlanEvent) => (a.start_time || '').localeCompare(b.start_time || '');
/** Events on a day, including the ones that repeat onto it. */
export const eventsOn = (d: string) => S.data.events.filter(e => occursOn(e.date, e.repeat, e.repeat_until, d)).sort(byStart);
/** Every day from `a` to `b` that has an event. */
export function eventDays(a: string, b: string) {
  const days = new Set<string>();
  for (const e of S.data.events) {
    if (!e.repeat) { if (e.date >= a && e.date <= b) days.add(e.date); continue; }
    for (let d = e.date > a ? e.date : a; d <= b; d = addDays(d, 1)) if (occursOn(e.date, e.repeat, e.repeat_until, d)) days.add(d);
  }
  return days;
}
export const journalFor = (d: string): Partial<Journal> => S.data.journal.find(j => j.date === d) || {};
export const healthFor = (d: string): Partial<HealthLog> => S.data.health_logs.find(h => h.date === d) || {};
export const activeHabits = () => S.data.habits.filter(h => !h.archived).sort((a, b) => (a.sort || 0) - (b.sort || 0) || ord(a) - ord(b));
export const isOverdue = (t: Task) => t.status !== 'done' && !!t.due_date && t.due_date < today();
export const krPct = (k: KeyResult) => pct(+k.current || 0, +k.target || 0);
export function goalPct(g: Goal, q: number) {
  const krs = S.data.key_results.filter(k => k.goal_id === g.id && (!q || k.quarter === q));
  return krs.length ? sum(krs, krPct) / krs.length : (g.status === 'done' ? 1 : 0);
}
/** Days in a row a habit has been done, ending today or yesterday. */
export function streak(hid: number) {
  let d = today(); if (!S.logs.has(hid + '|' + d)) d = addDays(d, -1);
  let n = 0; while (S.logs.has(hid + '|' + d)) { n++; d = addDays(d, -1); }
  return n;
}
export const txBetween = (a: string, b: string) => S.data.transactions.filter(t => t.date >= a && t.date <= b);
export const budgetType = (cat?: string | null) => S.data.budgets.find(b => b.category === cat)?.type;
export const clientName = (id?: number | null) => (id != null && byId('clients', id)?.name) || '—';
export const invoiceOverdue = (i: Invoice) => i.status === 'sent' && !!i.due_date && i.due_date < today();
// ---------------------------------------------------------------- how the planner looks
// Style, navigation layout, density and light/dark are ordinary settings. They are applied as
// attributes on <html> (data-style, data-layout, data-density, data-theme) which looks.css keys on.
type LookKey = 'style' | 'layout' | 'density' | 'theme';
/** ?style=glass&layout=dock&mode=dark in the address previews a look without saving it. */
const previewLook = new URLSearchParams(location.search);
export const look = () => ({
  style: previewLook.get('style') || S.settings.style || 'classic',
  layout: previewLook.get('layout') || S.settings.layout || 'sidebar',
  density: previewLook.get('density') || S.settings.density || 'comfortable',
  theme: previewLook.get('mode') || S.settings.theme || 'auto',
});
export const alwaysDark = () => !!STYLES.find(x => x.id === look().style)?.alwaysDark;
export const isDark = () => { const t = look().theme; return alwaysDark() || t === 'dark' || (t === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches); };
export function applyTheme() {
  const l = look(), el = document.documentElement;
  const set = (k: string, v: string, standard: string) => { if (v === standard) delete el.dataset[k]; else el.dataset[k] = v; };
  el.dataset.theme = isDark() ? 'dark' : 'light';
  set('style', l.style, 'classic'); set('layout', l.layout, 'sidebar'); set('density', l.density, 'comfortable');
  // Remembered on this device so the right look is on screen before the data has loaded.
  try { localStorage.setItem('planner.look', JSON.stringify({ style: S.settings.style, layout: S.settings.layout, density: S.settings.density, theme: S.settings.theme })); } catch { /* ignore */ }
}
/** Called once at start-up, before anything is drawn. */
export function applyRememberedLook() {
  try {
    const saved = JSON.parse(localStorage.getItem('planner.look') || '{}');
    for (const k of ['style', 'layout', 'density', 'theme'] as LookKey[]) if (typeof saved[k] === 'string') S.settings[k] = saved[k];
  } catch { /* first visit */ }
  const el = document.documentElement, l = look();
  el.dataset.theme = isDark() ? 'dark' : 'light';
  if (l.style !== 'classic') el.dataset.style = l.style;
  if (l.layout !== 'sidebar') el.dataset.layout = l.layout;
  if (l.density !== 'comfortable') el.dataset.density = l.density;
}
export function setLook(key: LookKey, value: string) { setSetting(key, value); applyTheme(); refresh(); }
export const setTheme = (t: string) => setLook('theme', t);
export const monthSpend = (y: number, m: number) => { const [a, b] = monthRange(y, m); return txBetween(a, b); };

// ---------------------------------------------------------------- things you can do
export function go(v: ViewName) { if (S.view === v) refresh(); else location.hash = '#/' + v; }
export function readHash() {
  const v = location.hash.replace(/^#\/?/, '') || 'today';
  S.view = (VIEW_NAMES as string[]).includes(v) ? v as ViewName : 'today';
}
/** Adds a to-do written in plain words. Returns the new row, or null if there was no title. */
export function quickCreate(text: string, defDate?: string | null) {
  const p = parseQuick(text); if (!p.title) return null;
  const due = p.due_date !== undefined ? p.due_date : (defDate || (p.repeat ? today() : null));
  return create('tasks', { title: p.title, due_date: due, due_time: p.due_time || null, repeat: p.repeat || null, priority: p.priority, area: p.area || UI.taskArea || 'Personal' });
}
/** The open to-do that carries a repeating one forward: same title and pattern, made later, due later. A series has at most one. */
const followUp = (t: Task) => S.data.tasks
  .filter(x => x !== t && x.status !== 'done' && x.repeat === t.repeat && x.title === t.title && (x.due_date || '') > (t.due_date || '') && ord(x) > ord(t))
  .sort((a, b) => (a.due_date || '').localeCompare(b.due_date || ''))[0];
/**
 * Ticks a to-do off, or back on. A repeating one stays in the list as done and its next
 * occurrence is added; un-ticking it takes that occurrence away again.
 * Returns true when it said so itself (so the caller need not show its own message).
 */
export function toggleTask(id: number | string, done: boolean) {
  const t = byId('tasks', id); if (!t) return false;
  patch('tasks', id, { status: done ? 'done' : 'todo', done_at: done ? today() : null });
  if (!t.repeat) return false;
  if (!done) { const next = followUp(t); if (next) remove('tasks', next); return false; }
  if (followUp(t)) return false;
  const due = nextDue(t.due_date, t.repeat);
  create('tasks', { title: t.title, notes: t.notes, due_date: due, due_time: t.due_time, repeat: t.repeat, priority: t.priority, area: t.area, goal_id: t.goal_id });
  toast(`Done. Next one: ${relDate(due) === fmtDay(due) ? fmtDay(due) : relDate(due).toLowerCase()}`, { action: 'Undo', onAction: () => { toggleTask(t.id, false); } });
  return true;
}
/** Puts a to-do before (or, moving down, after) another one in the same list, and remembers the order. */
export function reorderTasks(list: Task[], id: number, targetId: number) {
  const from = list.findIndex(x => x.id === id), to = list.findIndex(x => x.id === targetId);
  if (from < 0 || to < 0 || from === to) return;
  const order = [...list]; order.splice(to, 0, order.splice(from, 1)[0]);
  order.forEach((x, i) => { if (x.sort !== i + 1) patch('tasks', x.id, { sort: i + 1 }); });
}
export function toggleHabit(habitId: number | string, date: string) {
  const hid = realId(habitId);
  const find = () => S.data.habit_logs.find(l => l.habit_id === realId(hid) && l.date === date);
  const cur = find(), done = !cur;
  if (cur) S.data.habit_logs = S.data.habit_logs.filter(l => l !== cur); else S.data.habit_logs.push({ id: -(++tmpSeq), habit_id: hid, date });
  refresh();
  enqueue(`habit_logs:${hid}|${date}`, () => api('POST', 'habit_logs/toggle', { habit_id: realId(hid), date, done }), (r: { done: boolean; row?: HabitLog }, last) => {
    if (!last) return false;                                 // tapped again since; the later answer settles it
    const loc = find();
    if (r.done && r.row) { if (loc) { loc.id = r.row.id; return false; } S.data.habit_logs.push(r.row); return true; }
    if (loc) { S.data.habit_logs = S.data.habit_logs.filter(l => l !== loc); return true; }
    return false;
  });
}
export function overdueToToday() {
  const od = S.data.tasks.filter(isOverdue).filter(x => S.view !== 'tasks' || !UI.taskArea || x.area === UI.taskArea).map(x => [x, x.due_date] as const);
  if (!od.length) return;
  for (const [x] of od) patch('tasks', x.id, { due_date: today() });
  toast(`${od.length} ${plural(od.length, 'to-do')} moved to today`, { action: 'Undo', onAction: () => { for (const [x, d] of od) patch('tasks', x.id, { due_date: d }); } });
}
/** Marks an invoice paid and records the money as income in Finance. */
export function recordInvoicePaid(inv: Invoice) {
  const d = today();
  patch('invoices', inv.id, { status: 'paid', paid_date: inv.paid_date || d });
  create('transactions', { date: d, type: 'income', category: REVENUE_CATEGORY, amount: inv.amount, description: `Invoice ${inv.number || ''} — ${clientName(inv.client_id)}`.trim() });
  toast(`${money(inv.amount)} recorded as income`);
}
export function copyGoalsFromLastYear() {
  const prev = S.data.goals.filter(g => g.year === YEAR - 1 && g.status !== 'dropped');
  for (const g of prev) {
    const krs = S.data.key_results.filter(k => k.goal_id === g.id);
    const ng = create('goals', { title: g.title, area: g.area, why: g.why, description: g.description, sort: g.sort, status: 'active', year: YEAR });
    for (const k of krs) create('key_results', { goal_id: ng.id, quarter: k.quarter, title: k.title, target: k.target, current: 0, unit: k.unit });
  }
  toast(`${prev.length} ${plural(prev.length, 'goal')} copied from ${YEAR - 1}`);
}
export async function speedCheck() {
  UI.speed = 'checking'; refresh();
  try {
    await api('GET', 'status');                              // the first call may include a wake-up; time the second
    const t0 = performance.now(), r = await api('GET', 'status');
    UI.speed = { ...r, total: Math.round(performance.now() - t0) };
  } catch (e) { UI.speed = { error: (e as Error).message }; }
  refresh();
}
export async function restoreBackup(file: File) {
  await whenSaved();
  await api('POST', 'import', JSON.parse(await file.text()));
  await loadAll(); pickYear(); applyTheme(); refresh();
}
