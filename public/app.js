'use strict';
/* Planner — single-page app. Data is saved through /api (see backend/app.py). */

// ================================================================ constants
let YEAR = new Date().getFullYear();   // the year being planned; chosen from your data in pickYear()
const AREAS = ['Personal', 'Business', 'Health', 'Finance', 'Learning', 'Relationships'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const MON3 = MONTHS.map(m => m.slice(0, 3));
const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const STAGES = [['lead', 'Lead'], ['proposal', 'Proposal'], ['active', 'Active'], ['completed', 'Completed'], ['lost', 'Lost']];
const REVENUE_CATEGORY = 'Consulting';
const MOD = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl ';
const LOCAL = ['127.0.0.1', 'localhost'].includes(location.hostname);   // running on your own computer

// ================================================================ utils
const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const fromIso = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = fromIso(s); d.setDate(d.getDate() + n); return iso(d); };
const today = () => iso(new Date());
const mondayOf = s => { const d = fromIso(s); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return iso(d); };
const daysInMonth = (y, m) => new Date(y, m + 1, 0).getDate();
const monthRange = (y, m) => [`${y}-${pad(m + 1)}-01`, `${y}-${pad(m + 1)}-${pad(daysInMonth(y, m))}`];
const quarterOf = s => Math.floor(fromIso(s).getMonth() / 3) + 1;
const fmt = (s, o = { day: 'numeric', month: 'short' }) => fromIso(s).toLocaleDateString('en-IN', o);
const fmtDay = s => fmt(s, { weekday: 'short', day: 'numeric', month: 'short' });
const fmtLong = s => fmt(s, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const daysBetween = (a, b) => Math.round((fromIso(b) - fromIso(a)) / 864e5);
const sum = (arr, f = x => x) => arr.reduce((a, x) => a + (Number(f(x)) || 0), 0);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const pct = (a, b) => b > 0 ? clamp(a / b, 0, 1) : 0;
const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
const money = v => inr.format(Math.round(v || 0));
const compact = v => {
  const a = Math.abs(v);
  if (a >= 1e7) return `₹${+(v / 1e7).toFixed(1)}Cr`;
  if (a >= 1e5) return `₹${+(v / 1e5).toFixed(1)}L`;
  if (a >= 1e3) return `₹${+(v / 1e3).toFixed(0)}K`;
  return `₹${Math.round(v)}`;
};
const numFmt = v => (Math.round((v || 0) * 10) / 10).toLocaleString('en-IN');
const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
function isoWeek(s) {
  const d = fromIso(s); d.setDate(d.getDate() + 3 - (d.getDay() + 6) % 7);
  const w1 = new Date(d.getFullYear(), 0, 4);
  return 1 + Math.round(((d - w1) / 864e5 - 3 + (w1.getDay() + 6) % 7) / 7);
}
function relDate(s) {
  const n = daysBetween(today(), s);
  if (n === 0) return 'Today';
  if (n === 1) return 'Tomorrow';
  if (n === -1) return 'Yesterday';
  return fmtDay(s);
}
const areaColor = a => `var(--a-${String(a || 'Personal').toLowerCase()})`;
const areaChip = a => a ? `<span class="chip"><span class="dot" style="background:${areaColor(a)}"></span>${esc(a)}</span>` : '';

// ================================================================ icons
const svg = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const I = {
  today: svg('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'),
  calendar: svg('<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>'),
  tasks: svg('<path d="M9 11l3 3 8-8"/><path d="M20 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>'),
  goals: svg('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>'),
  habits: svg('<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>'),
  journal: svg('<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V2H6.5A2.5 2.5 0 0 0 4 4.5v15z"/><path d="M8 7h8M8 11h6"/>'),
  finance: svg('<rect x="2" y="6" width="20" height="14" rx="2"/><path d="M2 10h20M16 15h2M6 6V4h12v2"/>'),
  business: svg('<rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2M2 13h20"/>'),
  settings: svg('<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  minus: svg('<path d="M5 12h14"/>'),
  x: svg('<path d="M18 6L6 18M6 6l12 12"/>'),
  left: svg('<path d="M15 18l-6-6 6-6"/>'),
  right: svg('<path d="M9 18l6-6-6-6"/>'),
  search: svg('<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>'),
  trash: svg('<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6"/>'),
  later: svg('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
  moon: svg('<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>'),
  more: svg('<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>'),
  check: svg('<path d="M20 6L9 17l-5-5"/>'),
  keyboard: svg('<rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/>'),
};

// ================================================================ state & API
const S = { data: {}, settings: {}, view: 'today', logs: new Set(), sync: 'saved', auth: false };
const D = () => S.data;
const inYear = s => s && s.startsWith(String(YEAR));
const UI = {
  calMode: 'month', calDate: today(),
  taskFilter: 'today', taskArea: '',
  goalQ: inYear(today()) ? quarterOf(today()) : 1,
  habitYear: new Date().getFullYear(), habitMonth: new Date().getMonth(),
  finYear: new Date().getFullYear(), finMonth: new Date().getMonth(),
  journalDate: today(),
  speed: null,
};
const UI_KEEP = ['calMode', 'taskFilter', 'taskArea'];   // remembered between visits
try { const saved = JSON.parse(localStorage.getItem('planner.ui') || '{}'); for (const k of UI_KEEP) if (typeof saved[k] === 'string') UI[k] = saved[k]; } catch { /* ignore */ }
const saveUI = () => { try { localStorage.setItem('planner.ui', JSON.stringify(Object.fromEntries(UI_KEEP.map(k => [k, UI[k]])))); } catch { /* ignore */ } };

function setSync(state) {
  S.sync = state;
  const el = $('#sync'); if (!el) return;
  el.className = 'sync ' + state;
  el.textContent = state === 'saving' ? 'Saving…' : state === 'error' ? 'Not saved' : 'All changes saved';
}
async function api(method, path, body) {
  try {
    const r = await fetch('/api/' + path, {
      method, headers: { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const j = await r.json().catch(() => null);
    if (!r.ok) { const err = new Error(j?.error || r.statusText || 'Request failed'); err.status = r.status; throw err; }
    return j;
  } catch (e) {
    if (e instanceof TypeError) { const err = new Error(LOCAL ? "Can't reach the planner. Start it again with ./start.sh" : "Can't reach the planner. Check your internet connection."); err.status = 0; throw err; }
    if (e.status === 401 && path !== 'login') showLogin();
    throw e;
  }
}
async function loadAll() {
  const data = await api('GET', 'all');
  S.auth = !!data._auth; delete data._auth;
  S.data = data; lastSaved.clear();
  for (const [row, p] of pendingDeletes) S.data[p.t] = S.data[p.t].filter(r => r.id !== row.id);
  S.settings = Object.fromEntries(S.data.settings.map(r => [r.key, r.value]));
}

// ---------------------------------------------------------------- saving
// Every change is applied to the data in memory and drawn at once. It is then sent to the
// server in the background, one request at a time and in the order you made the changes.
// If a save fails, the planner says so and reloads what the server actually has.
const DEFAULTS = {   // what the database fills in for a new row, so it looks right before the server answers
  tasks: { status: 'todo', priority: 2, area: 'Personal' }, events: { area: 'Personal' },
  goals: { status: 'active', area: 'Personal', sort: 0 }, key_results: { quarter: 1, target: 1, current: 0 },
  habits: { area: 'Health', target_per_week: 7, archived: 0, sort: 0 }, transactions: { type: 'expense', amount: 0 },
  budgets: { type: 'expense', monthly_amount: 0 }, savings_goals: { target: 0, saved: 0 },
  clients: { stage: 'lead', value: 0 }, invoices: { status: 'draft', amount: 0 },
};
const REFS = { goals: [['key_results', 'goal_id'], ['tasks', 'goal_id']], habits: [['habit_logs', 'habit_id']], clients: [['invoices', 'client_id']] };
const FKS = ['goal_id', 'client_id', 'habit_id'];
const queue = [], waiting = new Map(), alias = new Map(), idlers = [];
let pumping = false, tmpSeq = 0;
const kid = r => r._key || r.id;                       // stable key for a row, even before the server has given it an id
const ord = r => r.id < 0 ? 1e15 - r.id : r.id;        // rows not saved yet sort as the newest
const realId = id => alias.get(+id) ?? +id;
const sendable = obj => { const o = { ...obj }; for (const k of FKS) if (o[k] < 0) o[k] = realId(o[k]); return o; };
const byId = (t, id) => { id = realId(id); return S.data[t].find(r => r.id === id); };

function enqueue(key, send, done = () => false) {
  waiting.set(key, (waiting.get(key) || 0) + 1);
  queue.push({ key, send, done }); setSync('saving'); pump();
}
async function pump() {
  if (pumping) return; pumping = true;
  while (queue.length) {
    const job = queue[0];
    let res;
    try { res = await job.send(); }
    catch (e) { pumping = false; return saveFailed(e); }
    if (queue[0] !== job) continue;                    // the queue was reset while this was in flight
    queue.shift();
    const left = (waiting.get(job.key) || 1) - 1;
    if (left) waiting.set(job.key, left); else waiting.delete(job.key);
    if (job.done(res, !left)) render();                // only redraw when the server's answer changes something
  }
  pumping = false;
  setSync('saved'); idlers.splice(0).forEach(f => f());
}
const whenSaved = () => (queue.length || pumping) ? new Promise(r => idlers.push(r)) : Promise.resolve();
async function saveFailed(e) {
  queue.length = 0; waiting.clear(); setSync('error'); idlers.splice(0).forEach(f => f());
  if (e.status === 401) return;                        // the login screen is showing; everything reloads after login
  toast(`That change was not saved. ${e.message}`, { kind: 'error', ms: 7000 });
  try { await loadAll(); render(); setSync('saved'); } catch { /* still unreachable; reloads when the connection returns */ }
}
window.addEventListener('online', async () => { if (S.sync === 'error' && !queue.length) { try { await loadAll(); render(); setSync('saved'); } catch { /* not yet */ } } });
window.addEventListener('beforeunload', e => { if (queue.length) { e.preventDefault(); e.returnValue = ''; } });

function localRow(t, obj) {
  const row = { id: -(++tmpSeq), _key: 'n' + tmpSeq, created_at: new Date().toISOString().slice(0, 19).replace('T', ' '), ...DEFAULTS[t], ...obj };
  S.data[t].push(row); return row;
}
function merge(row, srv) { let changed = false; for (const k in srv) if (row[k] !== srv[k]) { row[k] = srv[k]; changed = true; } return changed; }
/** The server answered for a row we drew early: take its real id, and its values if nothing newer is waiting. */
function adopt(t, row, srv, last) {
  if (!srv) return false;
  let changed = false;
  if (row.id !== srv.id) {
    alias.set(row.id, srv.id);
    for (const [ct, fk] of REFS[t] || []) for (const c of S.data[ct]) if (c[fk] === row.id) c[fk] = srv.id;
    row.id = srv.id; changed = true;
  }
  return (last ? merge(row, srv) : false) || changed;
}
function create(t, obj) {
  const row = localRow(t, obj); render();
  enqueue(`${t}:${row._key}`, () => api('POST', t, sendable(obj)), (srv, last) => adopt(t, row, srv, last));
  return row;
}
function upsert(t, obj) {   // journal and health: one row per day
  let row = S.data[t].find(r => r.date === obj.date);
  if (row) Object.assign(row, obj); else row = localRow(t, obj);
  render();
  enqueue(`${t}:${kid(row)}`, () => api('POST', t, { ...obj, _upsert: 1 }), (srv, last) => adopt(t, row, srv, last));
  return row;
}
function patch(t, id, obj) {
  const row = byId(t, id); if (!row) return null;
  Object.assign(row, obj); render();
  enqueue(`${t}:${kid(row)}`, () => api('PUT', `${t}/${row.id}`, sendable(obj)), (srv, last) => last && srv ? merge(row, srv) : false);
  return row;
}
function setSetting(k, v) {
  S.settings[k] = v;
  enqueue(`settings:${k}`, () => api('POST', 'settings', { key: k, value: v == null ? null : String(v), _upsert: 1 }));
}

// ---------------------------------------------------------------- the planning year
const yk = k => `${k}:${YEAR}`;   // vision, word of the year and revenue target are stored per year
const ySetting = k => S.settings[yk(k)] ?? '';
const revenueTarget = () => +S.settings[yk('revenue_target')] || +S.settings[`revenue_target:${YEAR - 1}`] || 0;
const yearGoals = () => D().goals.filter(g => (g.year || YEAR) === YEAR);
const defaultQuarter = () => inYear(today()) ? quarterOf(today()) : (today() < String(YEAR) ? 1 : 4);
/** Open on the year you chose while it is current or still ahead; once it has passed, move to the current year. */
function pickYear() {
  const cur = new Date().getFullYear(), saved = parseInt(S.settings.year, 10);
  YEAR = saved >= cur && saved <= cur + 5 ? saved : cur;
  UI.goalQ = defaultQuarter();
}
function setYear(y) {
  YEAR = clamp(Math.round(y) || new Date().getFullYear(), 2000, 2100);
  UI.goalQ = defaultQuarter();
  render();
  setSetting('year', YEAR);
}
const yearStepper = () => `<span class="year-step"><button class="btn ghost sm icon" data-act="setYear" data-v="${YEAR - 1}" aria-label="Go to ${YEAR - 1}" data-tip="${YEAR - 1}">${I.left}</button><b class="num">${YEAR}</b><button class="btn ghost sm icon" data-act="setYear" data-v="${YEAR + 1}" aria-label="Go to ${YEAR + 1}" data-tip="${YEAR + 1}">${I.right}</button></span>`;

/** Change fields and offer Undo. */
function patchUndo(t, id, obj, msg) {
  const row = byId(t, id); if (!row) return;
  const prev = Object.fromEntries(Object.keys(obj).map(k => [k, row[k]]));
  patch(t, id, obj);
  toast(msg, { action: 'Undo', onAction: () => patch(t, row.id, prev) });
}
/** Hide now, delete on the server a few seconds later unless undone. */
const CASCADE = { goals: [['key_results', 'goal_id', 'delete'], ['tasks', 'goal_id', 'clear']], habits: [['habit_logs', 'habit_id', 'delete']], clients: [['invoices', 'client_id', 'clear']] };
const pendingDeletes = new Map();   // row -> { t, timer }
function softDelete(t, id, label = 'Item') {
  const row = byId(t, id); if (!row) return;
  S.data[t] = S.data[t].filter(r => r !== row);
  const commit = () => {
    pendingDeletes.delete(row);
    for (const [ct, fk, mode] of CASCADE[t] || []) {   // what the database does to rows that pointed at this one
      if (mode === 'delete') S.data[ct] = S.data[ct].filter(c => c[fk] !== row.id);
      else for (const c of S.data[ct]) if (c[fk] === row.id) c[fk] = null;
    }
    enqueue(`${t}:${kid(row)}`, () => api('DELETE', `${t}/${row.id}`));
    render();
  };
  pendingDeletes.set(row, { t, timer: setTimeout(commit, 6000) });
  render();
  toast(`${label} deleted`, {
    action: 'Undo', ms: 5500,
    onAction: () => {
      const p = pendingDeletes.get(row); if (!p) return;
      clearTimeout(p.timer); pendingDeletes.delete(row);
      S.data[t].push(row); S.data[t].sort((x, y) => ord(x) - ord(y)); render();
    },
  });
}
window.addEventListener('pagehide', () => {
  for (const [row, p] of pendingDeletes) { clearTimeout(p.timer); if (row.id > 0) fetch(`/api/${p.t}/${row.id}`, { method: 'DELETE', keepalive: true }); }
  pendingDeletes.clear();
});

// ================================================================ selectors
const taskSort = (a, b) => (a.status === 'done') - (b.status === 'done') || (a.priority || 2) - (b.priority || 2) || ord(a) - ord(b);
const tasksOn = d => D().tasks.filter(t => t.due_date === d).sort(taskSort);
const eventsOn = d => D().events.filter(e => e.date === d).sort((a, b) => (a.start_time || '').localeCompare(b.start_time || ''));
const journalFor = d => D().journal.find(j => j.date === d) || {};
const healthFor = d => D().health_logs.find(h => h.date === d) || {};
const activeHabits = () => D().habits.filter(h => !h.archived).sort((a, b) => (a.sort || 0) - (b.sort || 0) || ord(a) - ord(b));
const isOverdue = t => t.status !== 'done' && t.due_date && t.due_date < today();
const krPct = k => pct(+k.current || 0, +k.target || 0);
function goalPct(g, q) {
  const krs = D().key_results.filter(k => k.goal_id === g.id && (!q || k.quarter === q));
  return krs.length ? sum(krs, krPct) / krs.length : (g.status === 'done' ? 1 : 0);
}
function streak(hid) {
  let d = today(); if (!S.logs.has(hid + '|' + d)) d = addDays(d, -1);
  let n = 0; while (S.logs.has(hid + '|' + d)) { n++; d = addDays(d, -1); }
  return n;
}
const txBetween = (a, b) => D().transactions.filter(t => t.date >= a && t.date <= b);
const budgetType = cat => D().budgets.find(b => b.category === cat)?.type;
const clientName = id => byId('clients', id)?.name || '—';
const invoiceOverdue = i => i.status === 'sent' && i.due_date && i.due_date < today();
const isDark = () => { const t = S.settings.theme || 'auto'; return t === 'dark' || (t === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches); };

// ================================================================ rendering (morph: update the page in place, keep focus and scroll)
let animateInserts = false;
const mark = n => { if (animateInserts && n.nodeType === 1 && n.dataset.key) n.classList.add('enter'); return n; };
function morphNode(a, b) {
  if (a.nodeType !== b.nodeType || a.nodeName !== b.nodeName) { a.replaceWith(b); return; }
  if (a.nodeType !== 1) { if (a.nodeValue !== b.nodeValue) a.nodeValue = b.nodeValue; return; }
  // A field you are typing in keeps its text, unless it now stands for something else (another day, year or record).
  const sameField = ['data-k', 'data-date', 'data-id'].every(n => a.getAttribute(n) === b.getAttribute(n));
  for (const { name, value } of [...b.attributes]) if (a.getAttribute(name) !== value) a.setAttribute(name, value);
  for (const { name } of [...a.attributes]) if (!b.hasAttribute(name) && !(name === 'open' && a.nodeName === 'DETAILS')) a.removeAttribute(name);
  const focused = a === document.activeElement && sameField;
  if (a.nodeName === 'INPUT') {
    if (a.type === 'checkbox' || a.type === 'radio') a.checked = b.hasAttribute('checked');
    else if (!focused && a.type !== 'file') { const v = b.getAttribute('value') ?? ''; if (a.value !== v) a.value = v; }
    return;
  }
  if (a.nodeName === 'TEXTAREA') { if (!focused && a.value !== b.value) a.value = b.value; return; }
  morphChildren(a, b);
  if (a.nodeName === 'SELECT' && !focused) { const s = b.querySelector('option[selected]'); if (s) a.value = s.value; }
}
function morphChildren(a, b) {
  const next = [...b.childNodes];
  for (let i = 0; i < next.length; i++) {
    const n = next[i], cur = a.childNodes[i];
    if (!cur) { a.appendChild(mark(n)); continue; }
    const key = n.nodeType === 1 ? n.dataset.key : undefined;
    const curKey = cur.nodeType === 1 ? cur.dataset.key : undefined;
    if (key !== curKey) {
      let match = null;
      if (key) for (let s = cur.nextSibling; s; s = s.nextSibling) if (s.nodeType === 1 && s.dataset.key === key) { match = s; break; }
      if (match) { a.insertBefore(match, cur); morphNode(match, n); } else a.insertBefore(mark(n), cur);
      continue;
    }
    morphNode(cur, n);
  }
  while (a.childNodes.length > next.length) a.lastChild.remove();
}
function paint(el, html, fresh) {
  if (fresh) { el.innerHTML = html; return; }
  const t = document.createElement('template'); t.innerHTML = html;
  animateInserts = true; morphChildren(el, t.content); animateInserts = false;
}
const grow = el => { el.style.height = 'auto'; el.style.height = Math.max(el.scrollHeight + 2, 40) + 'px'; };
const growAll = () => document.querySelectorAll('textarea[data-grow]').forEach(grow);

// ================================================================ login (hosted version only)
function showLogin() {
  if ($('#login')) return;
  closePalette();
  document.querySelectorAll('.modal-back').forEach(x => x.remove()); modals.length = 0;
  const el = document.createElement('div'); el.id = 'login';
  el.innerHTML = `<form class="login-card" novalidate>
    <div class="brand"><b>Planner</b></div>
    <div><h1>Welcome back</h1><p class="muted" style="margin-top:4px">Enter your password to open your planner.</p></div>
    <input type="text" name="username" autocomplete="username" value="planner" hidden>
    <label class="field"><span class="flabel">Password</span><input type="password" name="password" autocomplete="current-password" autofocus></label>
    <p class="login-error" role="alert"></p>
    <button class="btn primary" type="submit">Log in</button></form>`;
  document.body.appendChild(el); document.body.classList.add('locked');
  const form = el.querySelector('form'), input = form.elements.password, msg = el.querySelector('.login-error'), btn = form.querySelector('button');
  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (!input.value) return input.focus();
    btn.disabled = true; btn.textContent = 'Checking…'; msg.textContent = '';
    try {
      await api('POST', 'login', { password: input.value });
      await loadAll(); pickYear();
      el.remove(); document.body.classList.remove('locked');
      applyTheme(); route();
    } catch (err) {
      msg.textContent = err.message; btn.disabled = false; btn.textContent = 'Log in'; input.select();
    }
  });
  setTimeout(() => input.focus(), 30);
}

// ================================================================ toasts
let lastUndo = null;
function toast(msg, { action, onAction, kind = '', ms } = {}) {
  const host = $('#toasts'), el = document.createElement('div');
  el.className = 'toast ' + kind; el.setAttribute('role', 'status');
  el.innerHTML = `<span>${esc(msg)}</span>${action ? `<button>${esc(action)}</button>` : ''}`;
  let closed = false;
  const run = () => { if (closed) return; onAction(); close(); };
  const close = () => { if (closed) return; closed = true; if (lastUndo === run) lastUndo = null; el.classList.add('out'); setTimeout(() => el.remove(), 200); };
  if (action) { el.querySelector('button').onclick = run; lastUndo = run; }
  host.appendChild(el);
  while (host.children.length > 3) host.firstChild.remove();
  setTimeout(close, ms || (action ? 5500 : 2400));
}

// ================================================================ modals
const modals = [];
function openModal(fn, opts = {}) {
  const back = document.createElement('div'); back.className = 'modal-back';
  back.innerHTML = `<div class="modal ${opts.wide ? 'wide' : ''}" role="dialog" aria-modal="true"></div>`;
  const m = { back, fn, live: !!opts.live, prevFocus: document.activeElement };
  modals.push(m);
  back.firstElementChild.innerHTML = fn();
  document.body.appendChild(back);
  void back.offsetWidth; back.classList.add('in'); growAll();   // start the slide-in now; never wait on a frame that may not come
  back.addEventListener('mousedown', e => { if (e.target === back) closeModal(); });
  return m;
}
function closeModal() {
  const m = modals.pop(); if (!m) return;
  m.back.classList.remove('in'); m.back.style.pointerEvents = 'none';
  setTimeout(() => m.back.remove(), 170);
  if (m.prevFocus?.isConnected) m.prevFocus.focus({ preventScroll: true });
}
function refreshModals() { for (const m of modals) if (m.live) paint(m.back.firstElementChild, m.fn()); }
const modalHead = (title, sub = '') => `<div class="modal-head"><div><h2>${title}</h2>${sub ? `<div class="small faint">${sub}</div>` : ''}</div><button type="button" class="btn ghost icon sm" data-act="closeModal" aria-label="Close">${I.x}</button></div>`;
function trapTab(e) {
  const box = modals[modals.length - 1].back;
  const els = [...box.querySelectorAll('button, [href], input:not([type=hidden]), select, textarea')].filter(x => !x.disabled && x.offsetParent !== null);
  if (!els.length) return;
  const first = els[0], last = els[els.length - 1];
  if (!box.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
  else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
}

// ---------------------------------------------------------------- forms
function fieldHtml(f, v) {
  const val = v ?? f.default ?? '';
  const cls = `field ${f.full ? 'full' : ''}`;
  const lab = `<span class="flabel">${f.label}${f.required ? ' <i>required</i>' : ''}</span>`;
  if (f.type === 'textarea') return `<label class="${cls}" data-f="${f.k}">${lab}<textarea name="${f.k}" data-grow placeholder="${esc(f.ph || '')}">${esc(val)}</textarea></label>`;
  if (f.type === 'select') {
    const opt = ([ov, ol]) => `<option value="${esc(ov)}" ${String(ov) === String(val) ? 'selected' : ''}>${esc(ol)}</option>`;
    const inner = f.groups
      ? f.groups.map(g => `<optgroup label="${esc(g.label)}">${g.options.map(opt).join('')}</optgroup>`).join('')
      : f.options.map(opt).join('');
    return `<label class="${cls}" data-f="${f.k}">${lab}<select name="${f.k}">${inner}</select></label>`;
  }
  if (f.type === 'seg' || f.type === 'area') {
    const opts = f.type === 'area' ? AREAS.map(a => [a, a]) : f.options;
    return `<div class="${cls}" data-f="${f.k}" role="radiogroup" aria-label="${esc(f.label)}">${lab}<div><div class="${f.type === 'area' ? 'radio-chips' : 'seg radio'}">${opts.map(([ov, ol]) =>
      `<label><input type="radio" name="${f.k}" value="${esc(ov)}" ${String(ov) === String(val) ? 'checked' : ''}><span>${f.type === 'area' ? `<i class="dot" style="background:${areaColor(ov)}"></i>` : ''}${esc(ol)}</span></label>`).join('')}</div></div></div>`;
  }
  const quick = f.quick ? `<div class="quick">${[['0', 'Today'], ['1', 'Tomorrow'], ['w', 'Next week'], ['', 'No date']].map(([qv, ql]) => `<button type="button" class="chip" data-act="pickDate" data-v="${qv}">${ql}</button>`).join('')}</div>` : '';
  return `<div class="${cls}" data-f="${f.k}"><label class="flabel" for="f-${f.k}">${f.label}${f.required ? ' <i>required</i>' : ''}</label>
    <input id="f-${f.k}" class="${f.big ? 'title-input' : ''}" type="${f.type || 'text'}" name="${f.k}" value="${esc(val)}" ${f.step ? `step="${f.step}"` : ''} placeholder="${esc(f.ph || '')}" autocomplete="off">${quick}</div>`;
}
function openForm({ title, fields, values = {}, onSave, onDelete, saveLabel = 'Save' }) {
  const m = openModal(() => `<form novalidate>${modalHead(esc(title))}
    <div class="modal-body"><div class="fields">${fields.map(f => fieldHtml(f, values[f.k])).join('')}</div></div>
    <div class="modal-foot"><div>${onDelete ? `<button type="button" class="btn ghost danger" data-role="delete">${I.trash} Delete</button>` : ''}</div>
    <div class="row"><button type="button" class="btn ghost" data-act="closeModal">Cancel</button><button type="submit" class="btn primary">${saveLabel} <kbd style="background:transparent;border-color:rgba(255,255,255,.35);color:#fff">${MOD}↵</kbd></button></div></div></form>`);
  const form = m.back.querySelector('form');
  form.addEventListener('input', e => e.target.closest('.field')?.classList.remove('invalid'));
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const out = {};
    for (const f of fields) {
      let v = String(form.elements[f.k].value ?? '').trim();
      if (f.type === 'number') v = v === '' ? null : Number(v);
      else if (v === '') v = null;
      out[f.k] = v;
    }
    const missing = fields.find(f => f.required && out[f.k] == null);
    if (missing) {
      const box = form.querySelector(`[data-f="${missing.k}"]`);
      box.classList.remove('invalid'); void box.offsetWidth; box.classList.add('invalid');
      box.querySelector('input,select,textarea')?.focus();
      return;
    }
    closeModal();
    await onSave(out);
  });
  if (onDelete) form.querySelector('[data-role=delete]').onclick = () => { closeModal(); onDelete(); };
  setTimeout(() => { const el = form.querySelector('input:not([type=radio]),select,textarea'); el?.focus(); if (el?.type === 'text') el.select(); }, 30);
}
const prioOpts = [[1, 'High'], [2, 'Normal'], [3, 'Low']];

function taskForm(t = {}) {
  const goals = [['', '— none —'], ...D().goals.filter(g => (g.year || YEAR) === YEAR || g.id === t.goal_id).map(g => [g.id, g.title])];
  openForm({
    title: t.id ? 'Edit to-do' : 'New to-do', values: t,
    fields: [
      { k: 'title', label: 'To-do', required: true, full: true, big: true, ph: 'What needs doing?' },
      { k: 'due_date', label: 'Due date', type: 'date', quick: true, full: true },
      { k: 'priority', label: 'Priority', type: 'seg', options: prioOpts, default: 2 },
      { k: 'goal_id', label: 'Linked goal', type: 'select', options: goals },
      { k: 'area', label: 'Area', type: 'area', default: UI.taskArea || 'Personal', full: true },
      { k: 'notes', label: 'Notes', type: 'textarea', full: true },
    ],
    onSave: v => { v.priority = +v.priority || 2; v.goal_id = v.goal_id ? +v.goal_id : null; return t.id ? patch('tasks', t.id, v) : create('tasks', v); },
    onDelete: t.id && (() => softDelete('tasks', t.id, 'To-do')),
  });
}
function eventForm(e = {}) {
  openForm({
    title: e.id ? 'Edit event' : 'New event', values: e,
    fields: [
      { k: 'title', label: 'Event', required: true, full: true, big: true, ph: 'What is happening?' },
      { k: 'date', label: 'Date', type: 'date', required: true, default: e.date || today(), full: true },
      { k: 'start_time', label: 'Starts', type: 'time' },
      { k: 'end_time', label: 'Ends', type: 'time' },
      { k: 'area', label: 'Area', type: 'area', default: 'Personal', full: true },
      { k: 'notes', label: 'Notes', type: 'textarea', full: true },
    ],
    onSave: v => e.id ? patch('events', e.id, v) : create('events', v),
    onDelete: e.id && (() => softDelete('events', e.id, 'Event')),
  });
}
function goalForm(g = {}) {
  openForm({
    title: g.id ? 'Edit goal' : `New goal for ${YEAR}`, values: g,
    fields: [
      { k: 'title', label: 'Goal', required: true, full: true, big: true, ph: 'e.g. Run a half marathon' },
      { k: 'area', label: 'Area', type: 'area', default: 'Personal', full: true },
      { k: 'status', label: 'Status', type: 'seg', options: [['active', 'Active'], ['done', 'Achieved'], ['dropped', 'Dropped']], default: 'active', full: true },
      { k: 'why', label: 'Why it matters', full: true },
      { k: 'description', label: 'Notes / plan', type: 'textarea', full: true },
    ],
    onSave: v => g.id ? patch('goals', g.id, v) : create('goals', { ...v, sort: D().goals.length + 1, year: YEAR }),
    onDelete: g.id && (() => softDelete('goals', g.id, 'Goal')),
  });
}
function krForm(k = {}) {
  openForm({
    title: k.id ? 'Edit key result' : 'New key result', values: k,
    fields: [
      { k: 'title', label: 'Key result', required: true, full: true, big: true, ph: 'e.g. Sign 3 retainer clients' },
      { k: 'quarter', label: 'Quarter', type: 'seg', options: [[1, 'Q1'], [2, 'Q2'], [3, 'Q3'], [4, 'Q4']], default: UI.goalQ || 1, full: true },
      { k: 'target', label: 'Target', type: 'number', step: 'any', required: true, default: 1 },
      { k: 'current', label: 'Current', type: 'number', step: 'any', default: 0 },
      { k: 'unit', label: 'Unit', ph: 'books, ₹, runs…', full: true },
    ],
    onSave: v => { v.quarter = +v.quarter || 1; v.goal_id = k.goal_id; return k.id ? patch('key_results', k.id, v) : create('key_results', v); },
    onDelete: k.id && (() => softDelete('key_results', k.id, 'Key result')),
  });
}
function habitForm(h = {}) {
  openForm({
    title: h.id ? 'Edit habit' : 'New habit', values: h,
    fields: [
      { k: 'name', label: 'Habit', required: true, full: true, big: true, ph: 'e.g. Walk 8,000 steps' },
      { k: 'target_per_week', label: 'Days per week', type: 'seg', options: [1, 2, 3, 4, 5, 6, 7].map(n => [n, String(n)]), default: 7, full: true },
      { k: 'area', label: 'Area', type: 'area', default: 'Health', full: true },
      ...(h.id ? [{ k: 'archived', label: 'Status', type: 'seg', options: [[0, 'Active'], [1, 'Archived']], default: 0, full: true }] : []),
    ],
    onSave: v => { v.target_per_week = +v.target_per_week || 7; if (v.archived != null) v.archived = +v.archived; return h.id ? patch('habits', h.id, v) : create('habits', { ...v, sort: D().habits.length + 1 }); },
    onDelete: h.id && (() => softDelete('habits', h.id, 'Habit')),
  });
}
function txForm(t = {}) {
  const g = type => D().budgets.filter(b => b.type === type).map(b => [b.category, b.category]);
  const groups = [{ label: 'Expense', options: g('expense') }, { label: 'Income', options: g('income') }];
  if (t.category && !budgetType(t.category)) groups.push({ label: 'Other', options: [[t.category, t.category]] });
  openForm({
    title: t.id ? 'Edit transaction' : 'New transaction', values: t,
    fields: [
      { k: 'amount', label: 'Amount (₹)', type: 'number', step: 'any', required: true, big: true, ph: '0' },
      { k: 'date', label: 'Date', type: 'date', required: true, default: today() },
      { k: 'category', label: 'Category', type: 'select', groups, full: true },
      { k: 'description', label: 'Description', full: true },
      { k: 'account', label: 'Account / method', ph: 'UPI, HDFC card, cash…', full: true },
    ],
    onSave: v => { v.type = budgetType(v.category) || t.type || 'expense'; return t.id ? patch('transactions', t.id, v) : create('transactions', v); },
    onDelete: t.id && (() => softDelete('transactions', t.id, 'Transaction')),
  });
}
function savingsForm(s = {}) {
  openForm({
    title: s.id ? 'Edit savings goal' : 'New savings goal', values: s,
    fields: [
      { k: 'name', label: 'Name', required: true, full: true, big: true },
      { k: 'target', label: 'Target (₹)', type: 'number', required: true },
      { k: 'saved', label: 'Saved so far (₹)', type: 'number', default: 0 },
      { k: 'deadline', label: 'Deadline', type: 'date', full: true },
    ],
    onSave: v => s.id ? patch('savings_goals', s.id, v) : create('savings_goals', v),
    onDelete: s.id && (() => softDelete('savings_goals', s.id, 'Savings goal')),
  });
}
function clientForm(c = {}) {
  openForm({
    title: c.id ? 'Edit client' : 'New client / lead', values: c,
    fields: [
      { k: 'name', label: 'Contact name', required: true, big: true },
      { k: 'company', label: 'Company' },
      { k: 'stage', label: 'Stage', type: 'seg', options: STAGES, default: 'lead', full: true },
      { k: 'value', label: 'Deal value (₹)', type: 'number', full: true },
      { k: 'next_step', label: 'Next step', ph: 'e.g. Send proposal' },
      { k: 'next_date', label: 'Next step date', type: 'date' },
      { k: 'email', label: 'Email', type: 'email' },
      { k: 'phone', label: 'Phone', type: 'tel' },
      { k: 'notes', label: 'Notes', type: 'textarea', full: true },
    ],
    onSave: v => c.id ? patch('clients', c.id, v) : create('clients', v),
    onDelete: c.id && (() => softDelete('clients', c.id, 'Client')),
  });
}
function invoiceForm(i = {}) {
  const n = D().invoices.length + 1;
  openForm({
    title: i.id ? 'Edit invoice' : 'New invoice', values: i,
    fields: [
      { k: 'amount', label: 'Amount (₹)', type: 'number', required: true, big: true, ph: '0' },
      { k: 'number', label: 'Invoice #', default: `INV-${new Date().getFullYear()}-${String(n).padStart(3, '0')}` },
      { k: 'client_id', label: 'Client', type: 'select', full: true, options: [['', '— none —'], ...D().clients.map(c => [c.id, c.company ? `${c.name} (${c.company})` : c.name])] },
      { k: 'status', label: 'Status', type: 'seg', options: [['draft', 'Draft'], ['sent', 'Sent'], ['paid', 'Paid']], default: 'draft', full: true },
      { k: 'issue_date', label: 'Issue date', type: 'date', default: today() },
      { k: 'due_date', label: 'Due date', type: 'date', default: addDays(today(), 15) },
    ],
    onSave: v => {
      v.client_id = v.client_id ? +v.client_id : null;
      const wasPaid = i.status === 'paid';
      const row = i.id ? patch('invoices', i.id, v) : create('invoices', v);
      if (v.status === 'paid' && !wasPaid) recordInvoicePaid(row);
    },
    onDelete: i.id && (() => softDelete('invoices', i.id, 'Invoice')),
  });
}
function recordInvoicePaid(inv) {
  const d = today();
  patch('invoices', inv.id, { status: 'paid', paid_date: inv.paid_date || d });
  create('transactions', { date: d, type: 'income', category: REVENUE_CATEGORY, amount: inv.amount, description: `Invoice ${inv.number || ''} — ${clientName(inv.client_id)}`.trim() });
  toast(`${money(inv.amount)} recorded as income`);
}
function budgetsModal() {
  const rowHtml = b => `<div class="row" data-key="b${kid(b)}">
      <input type="text" value="${esc(b.category)}" data-change="budgetField" data-id="${b.id}" data-k="category" class="grow" aria-label="Category name">
      <input type="number" value="${b.monthly_amount ?? 0}" data-change="budgetField" data-id="${b.id}" data-k="monthly_amount" style="width:120px;text-align:right" aria-label="Monthly amount">
      <button class="btn ghost sm icon" data-act="delBudget" data-id="${b.id}" aria-label="Delete category">${I.trash}</button></div>`;
  const of = type => D().budgets.filter(b => b.type === type);
  openModal(() => `${modalHead('Budget categories', 'Monthly amounts in ₹. Changes save as you go.')}
    <div class="modal-body">
      <div class="stack"><div class="row between"><h3>Expenses</h3><b class="num small">${money(sum(of('expense'), b => b.monthly_amount))} / month</b></div>
        ${of('expense').map(rowHtml).join('')}
        <div><button class="btn sm" data-act="addBudget" data-type="expense">${I.plus} Expense category</button></div></div>
      <div class="stack"><div class="row between"><h3>Income targets</h3><b class="num small">${money(sum(of('income'), b => b.monthly_amount))} / month</b></div>
        ${of('income').map(rowHtml).join('')}
        <div><button class="btn sm" data-act="addBudget" data-type="income">${I.plus} Income category</button></div></div>
    </div>
    <div class="modal-foot"><span></span><button class="btn primary" data-act="closeModal">Done</button></div>`, { live: true });
}
function shortcutsModal() {
  const rows = [['Search, jump anywhere, run any action', `${MOD}K  or  /`], ['Add to-dos quickly', 'N'], ['New event', 'E'], ['Go to a page', '1 – 9'], ['Go to Today', 'T'],
    ['Previous / next (calendar, journal, months)', '←  →'], ['Save the open form', `${MOD}↵`], ['Undo the last delete or move', `${MOD}Z`], ['Close a dialog', 'Esc'], ['Show this list', '?']];
  openModal(() => `${modalHead('Keyboard shortcuts')}<div class="modal-body"><div class="shortcuts">${rows.map(([a, b]) => `<span>${a}</span><kbd>${b}</kbd>`).join('')}</div>
    <div class="small muted">Quick add understands plain words: <code>Call Priya tomorrow ! #business</code>, <code>Pay rent 5 jan</code>, <code>Book flights next week</code>.</div></div>`);
}

// ================================================================ natural-language quick add
const DOWN = { mon: 0, monday: 0, tue: 1, tues: 1, tuesday: 1, wed: 2, wednesday: 2, thu: 3, thur: 3, thurs: 3, thursday: 3, fri: 4, friday: 4, sat: 5, saturday: 5, sun: 6, sunday: 6 };
const MONN = {}; MONTHS.forEach((m, i) => { MONN[m.toLowerCase()] = i; MONN[m.slice(0, 3).toLowerCase()] = i; }); MONN.sept = 8;
function dayMonth(d, mo, y) {
  if (!(mo >= 0 && mo <= 11 && d >= 1 && d <= 31)) return undefined;
  let dt = new Date(y ? +y : new Date().getFullYear(), mo, d);
  if (!y && iso(dt) < today()) dt = new Date(dt.getFullYear() + 1, mo, d);
  return dt.getMonth() === mo ? iso(dt) : undefined;
}
/** Returns an ISO date, null for "no date", or undefined when the words are not a date. */
function parseDateWords(words) {
  const s = words.join(' '), t = today();
  let m;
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
  if ((m = s.match(/^(\d{1,2})[\/.-](\d{1,2})(?:[\/.-](\d{4}))?$/))) return dayMonth(+m[1], +m[2] - 1, m[3]);
  return undefined;
}
function parseQuick(text) {
  const out = { title: '', due_date: undefined, priority: 2, area: null };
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
function quickChips(text, defDate) {
  const p = parseQuick(text); if (!p.title) return '';
  const d = p.due_date !== undefined ? p.due_date : (defDate || null);
  return `${d ? `<span class="chip ${p.due_date ? 'tag-accent' : ''}">${relDate(d)}</span>` : '<span class="chip">No date</span>'}
    ${p.priority === 1 ? '<span class="chip tag-bad">High</span>' : p.priority === 3 ? '<span class="chip">Low</span>' : ''}${p.area ? areaChip(p.area) : ''}`;
}
function quickCreate(text, defDate) {
  const p = parseQuick(text); if (!p.title) return null;
  return create('tasks', { title: p.title, due_date: p.due_date !== undefined ? p.due_date : (defDate || null), priority: p.priority, area: p.area || UI.taskArea || 'Personal' });
}
const quickAdd = (date, ph, cls = '') => `<div class="qa ${cls}">${I.plus}<input type="text" placeholder="${esc(ph)}" data-enter="quickTask" data-input="qaPreview" data-date="${date || ''}" autocomplete="off" aria-label="Add a to-do"><div class="qa-chips"></div></div>`;

// ================================================================ command palette
const pal = { el: null, mode: 'search', idx: 0, items: [], added: [] };
function palItems(q) {
  const ql = q.trim().toLowerCase(), m = s => String(s || '').toLowerCase().includes(ql), out = [];
  if (pal.mode === 'add') {
    if (ql) out.push({ group: 'Press Enter to add', label: parseQuick(q).title || q, icon: I.plus, chips: quickChips(q, today()), keep: true, run: () => { const r = quickCreate(q, today()); if (r) { pal.added.unshift(r); paintPal(); } } });
    return out;
  }
  const actions = [
    ['Add to-dos', I.tasks, () => openPalette('add'), 'N'], ['New event', I.calendar, () => eventForm({ date: today() }), 'E'],
    ['New goal', I.goals, () => goalForm()], ['New habit', I.habits, () => habitForm()],
    ['New transaction', I.finance, () => txForm()], ['New client or lead', I.business, () => clientForm()], ['New invoice', I.business, () => invoiceForm()],
    ["Log today's health", I.habits, () => ACT.editHealth({ dataset: { date: today() } })],
    [isDark() ? 'Switch to light theme' : 'Switch to dark theme', I.moon, () => ACT.toggleTheme()],
    ['Keyboard shortcuts', I.keyboard, () => shortcutsModal(), '?'],
    [`Plan ${YEAR + 1}`, I.goals, () => { setYear(YEAR + 1); go('goals'); }],
    [`Look back at ${YEAR - 1}`, I.goals, () => { setYear(YEAR - 1); go('goals'); }],
  ];
  const acts = actions.filter(a => !ql || m(a[0])).map(([label, icon, run, hint]) => ({ group: 'Actions', label, icon, run, hint }));
  const pages = NAV.map(([k, l, ic], i) => ({ group: 'Go to', label: l, icon: ic, hint: String(i + 1), run: () => go(k) })).filter(x => !ql || m(x.label));
  out.push(...(pal.navFirst ? [...pages, ...acts] : [...acts, ...pages]));   // the phone's "More" tab is for getting around, so pages come first
  if (!ql) return out;
  D().tasks.filter(t => m(t.title) || m(t.notes)).sort(taskSort).slice(0, 7)
    .forEach(t => out.push({ group: 'To-dos', label: t.title, icon: I.tasks, sub: t.status === 'done' ? 'Done' : t.due_date ? relDate(t.due_date) : 'No date', run: () => taskForm(t) }));
  D().events.filter(e => m(e.title) || m(e.notes)).slice(0, 5).forEach(e => out.push({ group: 'Events', label: e.title, icon: I.calendar, sub: fmt(e.date, { day: 'numeric', month: 'short', year: 'numeric' }), run: () => eventForm(e) }));
  D().goals.filter(g => m(g.title) || m(g.why)).slice(0, 4).forEach(g => out.push({ group: 'Goals', label: g.title, icon: I.goals, sub: `${g.area} · ${g.year || YEAR}`, run: () => goalForm(g) }));
  D().clients.filter(c => m(c.name) || m(c.company)).slice(0, 4).forEach(c => out.push({ group: 'Clients', label: c.name, icon: I.business, sub: c.company || '', run: () => clientForm(c) }));
  D().journal.filter(j => m(j.highlight) || m(j.notes) || m(j.gratitude)).slice(-4).reverse().forEach(j => out.push({ group: 'Journal', label: j.highlight || j.notes || j.gratitude, icon: I.journal, sub: fmt(j.date), run: () => { UI.journalDate = j.date; go('journal'); } }));
  D().transactions.filter(x => m(x.description) || m(x.category)).slice(-4).reverse().forEach(x => out.push({ group: 'Transactions', label: x.description || x.category, icon: I.finance, sub: `${money(x.amount)} · ${fmt(x.date)}`, run: () => txForm(x) }));
  out.push({ group: 'Create', label: `Add to-do “${parseQuick(q).title || q.trim()}”`, icon: I.plus, chips: quickChips(q, today()), run: () => { if (quickCreate(q, today())) toast('To-do added'); } });
  return out;
}
function paintPal() {
  if (!pal.el) return;
  const q = $('input', pal.el).value;
  pal.items = palItems(q); pal.idx = clamp(pal.idx, 0, Math.max(0, pal.items.length - 1));
  let group = null, html = '';
  pal.items.forEach((it, i) => {
    if (it.group !== group) { group = it.group; html += `<div class="pal-group">${esc(group)}</div>`; }
    html += `<div class="pal-item ${i === pal.idx ? 'sel' : ''}" data-i="${i}" role="option">${it.icon}<span class="grow clip">${esc(it.label)}</span>${it.chips || ''}${it.sub ? `<span class="sub">${esc(it.sub)}</span>` : ''}${it.hint ? `<kbd>${it.hint}</kbd>` : ''}</div>`;
  });
  if (pal.mode === 'add') {
    if (!q.trim() && !pal.added.length) html += '<div class="pal-note">Type a to-do and press Enter. Add as many as you like.<br>Dates, priority and area are understood: <code>Call Priya tomorrow ! #business</code></div>';
    html += pal.added.map(t => `<div class="pal-added">${I.check}<span class="grow clip">${esc(t.title)}</span><span class="chip">${t.due_date ? relDate(t.due_date) : 'No date'}</span></div>`).join('');
  } else if (!pal.items.length) html = '<div class="pal-note">No matches.</div>';
  $('.pal-list', pal.el).innerHTML = html;
  $('.pal-item.sel', pal.el)?.scrollIntoView({ block: 'nearest' });
}
function openPalette(mode = 'search', { quiet = false } = {}) {
  closePalette();
  Object.assign(pal, { mode, idx: 0, added: [], navFirst: quiet });
  const el = document.createElement('div'); el.className = 'pal-back';
  el.innerHTML = `<div class="pal" role="dialog" aria-label="${mode === 'add' ? 'Quick add' : 'Search'}">
    <div class="pal-input">${mode === 'add' ? I.plus : I.search}<input type="text" placeholder="${mode === 'add' ? 'Add a to-do…' : 'Search or jump to…'}" autocomplete="off" spellcheck="false" aria-label="${mode === 'add' ? 'New to-do' : 'Search'}"><kbd>esc</kbd></div>
    <div class="pal-list" role="listbox"></div>
    <div class="pal-foot">${mode === 'add' ? '<span><kbd>↵</kbd> add and keep going</span><span><kbd>esc</kbd> done</span>' : '<span><kbd>↑</kbd> <kbd>↓</kbd> move</span><span><kbd>↵</kbd> open</span><span><kbd>esc</kbd> close</span>'}</div></div>`;
  document.body.appendChild(el); pal.el = el;
  const input = $('input', el);
  input.addEventListener('input', () => { pal.idx = 0; paintPal(); });
  input.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const n = pal.items.length; if (n) { pal.idx = (pal.idx + (e.key === 'ArrowDown' ? 1 : n - 1)) % n; paintPal(); } }
    else if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); runPal(pal.idx); }
  });
  el.addEventListener('mousedown', e => { if (e.target === el) closePalette(); });
  el.addEventListener('click', e => { const r = e.target.closest('[data-i]'); if (r) runPal(+r.dataset.i); });
  el.addEventListener('mousemove', e => { const r = e.target.closest('[data-i]'); if (r && +r.dataset.i !== pal.idx) { pal.idx = +r.dataset.i; el.querySelectorAll('.pal-item').forEach((x, i) => x.classList.toggle('sel', i === pal.idx)); } });
  paintPal();
  if (!(quiet && matchMedia('(hover: none)').matches)) input.focus();   // on a phone, "More" shows the list without raising the keyboard
}
function closePalette() { pal.el?.remove(); pal.el = null; }
function runPal(i) {
  const it = pal.items[i]; if (!it) return;
  if (it.keep) { const input = $('input', pal.el); it.run(); input.value = ''; paintPal(); input.focus(); }
  else { closePalette(); it.run(); }
}

// ================================================================ shared fragments
function taskRow(t, { showDate = true } = {}) {
  const done = t.status === 'done', od = isOverdue(t);
  return `<div class="item task ${done ? 'done' : ''}" data-key="t${kid(t)}">
    <input type="checkbox" class="check p${done ? 2 : (t.priority || 2)}" data-change="toggleTask" data-id="${t.id}" ${done ? 'checked' : ''} aria-label="Mark ${esc(t.title)} done">
    <div class="tbody"><span class="title clickable" data-act="editTask" data-id="${t.id}">${esc(t.title)}${t.notes ? ' <span class="note-dot" title="Has notes">≡</span>' : ''}</span>
      <span class="tmeta">${showDate && t.due_date ? `<span class="chip ${od ? 'tag-bad' : ''}">${relDate(t.due_date)}</span>` : ''}${areaChip(t.area)}</span></div>
    <div class="actions">
      ${done ? '' : `<button class="btn ghost sm icon" data-act="snoozeTask" data-id="${t.id}" data-tip="Move to tomorrow" aria-label="Move to tomorrow">${I.later}</button>`}
      <button class="btn ghost sm icon" data-act="delTask" data-id="${t.id}" data-tip="Delete" aria-label="Delete">${I.trash}</button>
    </div>
  </div>`;
}
function eventRow(e, { showDate = false } = {}) {
  const when = showDate ? `${relDate(e.date)}${e.start_time ? ' · ' + e.start_time : ''}` : (e.start_time ? `${e.start_time}${e.end_time ? '–' + e.end_time : ''}` : 'All day');
  return `<div class="item clickable" data-key="e${kid(e)}" data-act="editEvent" data-id="${e.id}">
    <span class="area-dot" style="background:${areaColor(e.area)}"></span>
    <span class="title">${esc(e.title)}</span><span class="small num muted">${when}</span>
  </div>`;
}
function habitChips(d) {
  const hs = activeHabits();
  if (!hs.length) return '<div class="empty">No habits yet. <a href="#/habits">Add your first habit</a></div>';
  return `<div class="habit-chips">${hs.map(h => {
    const on = S.logs.has(h.id + '|' + d), st = streak(h.id);
    return `<button class="habit-chip ${on ? 'on' : ''}" data-key="h${kid(h)}" data-act="toggleHabit" data-id="${h.id}" data-date="${d}" aria-pressed="${on}">
      <span class="tick"></span>${esc(h.name)}${d === today() && st > 1 ? `<span class="streak">${st} days</span>` : ''}</button>`;
  }).join('')}</div>`;
}
function journalFields(d, { compact: small } = {}) {
  const j = journalFor(d);
  const inp = (k, ph) => `<input type="text" class="w100" placeholder="${ph}" value="${esc(j[k])}" data-change="journal" data-auto data-k="${k}" data-date="${d}" aria-label="${ph}">`;
  return `${small ? '' : `<div class="field"><span class="flabel">Top 3 priorities</span>${inp('top1', 'Priority 1')}${inp('top2', 'Priority 2')}${inp('top3', 'Priority 3')}</div>`}
    <label class="field"><span class="flabel">Highlight of the day</span>${inp('highlight', 'What made today good?')}</label>
    <label class="field"><span class="flabel">Grateful for</span>${inp('gratitude', 'One thing you are grateful for')}</label>
    <label class="field"><span class="flabel">Notes</span><textarea data-grow data-change="journal" data-auto data-k="notes" data-date="${d}" placeholder="Thoughts, lessons, ideas…">${esc(j.notes)}</textarea></label>`;
}
function healthFields(d) {
  const h = healthFor(d);
  const num = (k, label, step = 1, unit = '') => `<div class="health-field"><span>${label}</span><span class="row"><input type="number" inputmode="decimal" step="${step}" min="0" value="${h[k] ?? ''}" placeholder="–" data-change="health" data-k="${k}" data-date="${d}" aria-label="${label}"><span class="unit">${unit}</span></span></div>`;
  const scale = (k, label) => `<div class="health-field"><span>${label}</span><span class="scale">${[1, 2, 3, 4, 5].map(v => `<button data-act="healthSet" data-k="${k}" data-v="${v}" data-date="${d}" class="${h[k] == v ? 'on' : ''}" aria-label="${label} ${v} of 5" aria-pressed="${h[k] == v}">${v}</button>`).join('')}</span></div>`;
  return `
    ${num('sleep_hours', 'Sleep', 0.5, 'hrs')}
    <div class="health-field"><span>Water</span><span class="row"><span class="stepper"><button class="btn sm icon" data-act="healthStep" data-k="water" data-v="-1" data-date="${d}" aria-label="One glass less">${I.minus}</button><b>${h.water || 0}</b><button class="btn sm icon" data-act="healthStep" data-k="water" data-v="1" data-date="${d}" aria-label="One glass more">${I.plus}</button></span><span class="unit">glass</span></span></div>
    ${num('workout_min', 'Workout', 5, 'min')}
    ${num('steps', 'Steps', 500)}
    ${num('weight', 'Weight', 0.1, 'kg')}
    ${scale('mood', 'Mood')}
    ${scale('energy', 'Energy')}`;
}
const stat = (label, value, sub = '') => `<div class="card stat"><div class="label">${label}</div><div class="value">${value}</div>${sub ? `<div class="sub">${sub}</div>` : ''}</div>`;
const bar = (p, cls = '') => `<div class="bar ${cls}"><i style="width:${Math.round(p * 100)}%"></i></div>`;
function ring(p, color = 'var(--accent)', size = 42, w = 5) {
  const r = (size - w) / 2, c = 2 * Math.PI * r, h = size / 2;
  return `<svg class="ring" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" aria-hidden="true"><circle cx="${h}" cy="${h}" r="${r}" fill="none" stroke="var(--surface-2)" stroke-width="${w}"/><circle cx="${h}" cy="${h}" r="${r}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-dasharray="${c.toFixed(2)}" stroke-dashoffset="${(c * (1 - clamp(p, 0, 1))).toFixed(2)}" transform="rotate(-90 ${h} ${h})"/></svg>`;
}
const glance = (href, p, label, value, color) => `<a class="card glance" href="${href}">${ring(p, color)}<div><div class="label">${label}</div><div class="value">${value}</div></div></a>`;

// ================================================================ charts (hand-built SVG, hover tooltips via data-tip)
function niceMax(v) {
  if (v <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v))); const n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
}
const barPath = (x, y, w, h) => {
  if (h <= 0) return '';
  const r = Math.min(4, w / 2, h);
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
};
/** series: [{name, color, values:[number]}], labels: [string], tips: [string] */
function barChart({ labels, series, tips, h = 160, fmt: f = numFmt, every = 1, emptyText = 'Nothing logged for this period yet.' }) {
  const W = 640, L = 44, B = 20, T = 8, plotH = h - B - T, plotW = W - L;
  const peak = Math.max(0, ...series.flatMap(s => s.values.map(v => v || 0)));
  if (!peak) return `<div class="chart-empty" style="height:${h}px">${emptyText}</div>`;
  const max = niceMax(peak), n = labels.length, slot = plotW / n, gap = 2;
  const groupW = Math.min(slot * 0.72, series.length * 22);
  const bw = Math.max(1.5, (groupW - gap * (series.length - 1)) / series.length);
  const y = v => T + plotH - (v / max) * plotH;
  let out = `<svg class="chart" viewBox="0 0 ${W} ${h}" role="img" aria-label="${esc(series.map(s => s.name).join(' and '))} chart"><g class="grid">`;
  for (const k of [0, 0.5, 1]) out += `<line x1="${L}" x2="${W}" y1="${y(max * k)}" y2="${y(max * k)}"/><text x="${L - 6}" y="${y(max * k) + 4}" text-anchor="end">${f(max * k)}</text>`;
  out += '</g>';
  labels.forEach((lab, i) => {
    const x0 = L + i * slot + (slot - groupW) / 2;
    series.forEach((s, si) => { const v = s.values[i] || 0, yy = y(v); out += `<path d="${barPath(x0 + si * (bw + gap), yy, bw, T + plotH - yy)}" fill="${s.color}"/>`; });
    if (i % every === 0) out += `<text x="${L + i * slot + slot / 2}" y="${h - 4}" text-anchor="middle">${lab}</text>`;
    out += `<rect class="hit" x="${L + i * slot}" y="${T}" width="${slot}" height="${plotH}" data-tip="${esc(tips[i])}"/>`;
  });
  return out + '</svg>';
}
const legend = items => `<div class="legend">${items.map(([n, c]) => `<span><i style="background:${c}"></i>${n}</span>`).join('')}</div>`;

// ================================================================ views
const VIEWS = {};
const NAV = [
  ['today', 'Today', I.today], ['calendar', 'Calendar', I.calendar], ['tasks', 'To-dos', I.tasks],
  ['goals', 'Goals', I.goals], ['habits', 'Habits & Health', I.habits], ['journal', 'Journal', I.journal],
  ['finance', 'Finance', I.finance], ['business', 'Business', I.business], ['settings', 'Settings', I.settings],
];
const MOBILE_TABS = ['today', 'calendar', 'tasks', 'habits'];

VIEWS.today = () => {
  const t = today(), now = new Date(), hr = now.getHours();
  const name = S.settings.name ? `, ${esc(S.settings.name)}` : '';
  const greet = hr < 5 ? 'Good night' : hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening';
  const overdue = D().tasks.filter(isOverdue).sort(taskSort);
  const todays = tasksOn(t), doneToday = todays.filter(x => x.status === 'done').length, totalToday = todays.length + overdue.length;
  const hs = activeHabits(), hDone = hs.filter(h => S.logs.has(h.id + '|' + t)).length;
  const upcomingEv = D().events.filter(e => e.date > t && e.date <= addDays(t, 7)).sort((a, b) => (a.date + (a.start_time || '')).localeCompare(b.date + (b.start_time || '')));
  const [ms, me] = monthRange(now.getFullYear(), now.getMonth());
  const mtx = txBetween(ms, me);
  const inc = sum(mtx.filter(x => x.type === 'income'), x => x.amount), exp = sum(mtx.filter(x => x.type === 'expense'), x => x.amount);
  const budget = sum(D().budgets.filter(b => b.type === 'expense'), b => b.monthly_amount);
  const q = defaultQuarter();
  const goals = yearGoals().filter(g => g.status !== 'dropped');
  const gAvg = goals.length ? sum(goals, g => goalPct(g, q)) / goals.length : 0;
  const followups = D().clients.filter(c => c.next_date && c.next_date <= addDays(t, 7) && !['completed', 'lost'].includes(c.stage)).sort((a, b) => a.next_date.localeCompare(b.next_date));
  const unpaid = D().invoices.filter(i => i.status === 'sent');
  const daysTo = daysBetween(t, `${YEAR}-01-01`), curY = now.getFullYear(), toNext = daysBetween(t, `${curY + 1}-01-01`);
  const yearBanner = daysTo > 0 ? `<div class="banner"><span><b>${YEAR} starts in ${daysTo} day${daysTo > 1 ? 's' : ''}.</b> Set your goals, habits and budget so you start on day one.</span><a class="btn sm" href="#/goals">Plan my goals</a></div>`
    : YEAR < curY ? `<div class="banner"><span>Goals and revenue are showing <b>${YEAR}</b>.</span><button class="btn sm" data-act="setYear" data-v="${curY}">Back to ${curY}</button></div>`
    : YEAR === curY && now.getMonth() === 11 ? `<div class="banner"><span><b>${curY + 1} is ${toNext} day${toNext > 1 ? 's' : ''} away.</b> Set next year's goals before it starts.</span><button class="btn sm" data-act="planYear" data-v="${curY + 1}">Plan ${curY + 1}</button></div>` : '';

  return `
  <div class="page-head"><div><h1>${greet}${name}</h1><p>${fmtLong(t)}</p></div>
    <div class="row"><button class="btn" data-act="newEvent" data-date="${t}">${I.plus} Event</button><button class="btn primary" data-act="quickAddOpen">${I.plus} To-do <kbd style="background:transparent;border-color:rgba(255,255,255,.35);color:#fff">N</kbd></button></div></div>
  ${!S.settings.name ? `<div class="banner"><span><b>Welcome to your planner.</b> What should it call you?</span><span class="row"><input type="text" placeholder="Your first name" data-enter="setName" aria-label="Your first name" style="width:180px"><button class="btn sm primary" data-act="setName">Save</button></span></div>` : ''}
  ${yearBanner}
  <div class="grid g4 keep2 mb">
    ${glance('#/tasks', pct(doneToday, totalToday), 'To-dos today', totalToday ? `${doneToday} of ${totalToday}` : 'All clear', totalToday && doneToday === totalToday ? 'var(--good)' : undefined)}
    ${glance('#/habits', pct(hDone, hs.length), 'Habits today', hs.length ? `${hDone} of ${hs.length}` : '—', hs.length && hDone === hs.length ? 'var(--good)' : undefined)}
    ${glance('#/goals', gAvg, `Goals · Q${q}`, `${Math.round(gAvg * 100)}%`, gAvg >= 1 ? 'var(--good)' : undefined)}
    ${glance('#/finance', pct(exp, budget), `Budget · ${MON3[now.getMonth()]}`, budget ? `${compact(exp)} <span class="faint small">of ${compact(budget)}</span>` : compact(exp), exp > budget && budget ? 'var(--bad)' : undefined)}
  </div>
  <div class="grid g3 today-grid">
    <div class="card span2">
      <div class="card-head"><h2>To-dos</h2><a class="small" href="#/tasks">All to-dos</a></div>
      ${quickAdd(t, 'Add a to-do for today…  try “Call Priya tomorrow !”')}
      <div class="list" style="margin-top:8px">
        ${overdue.length ? `<div class="group-label bad"><span>Overdue · ${overdue.length}</span><button class="btn ghost sm" data-act="overdueToToday">Move all to today</button></div>${overdue.map(x => taskRow(x)).join('')}<div class="group-label">Today</div>` : ''}
        ${todays.map(x => taskRow(x, { showDate: false })).join('') || `<div class="empty">${overdue.length ? 'Nothing else due today.' : 'Nothing due today. Add something above, or enjoy the space.'}</div>`}
      </div>
    </div>
    <div class="stack side" style="gap:16px">
      <div class="card">
        <div class="card-head"><h2>Habits</h2><a class="small" href="#/habits">Month view</a></div>
        ${habitChips(t)}
      </div>
      <div class="card">
        <div class="card-head"><h2>Schedule</h2><button class="btn ghost sm" data-act="newEvent" data-date="${t}">${I.plus} Add</button></div>
        <div class="list">${eventsOn(t).map(e => eventRow(e)).join('') || '<div class="empty">No events today.</div>'}</div>
        ${upcomingEv.length ? `<div class="group-label">Next 7 days</div><div class="list">${upcomingEv.slice(0, 5).map(e => eventRow(e, { showDate: true })).join('')}</div>` : ''}
      </div>
    </div>

    <div class="card span2">
      <div class="card-head"><h2>Today's top 3</h2><span class="small faint">What would make today a win?</span></div>
      <div class="stack" style="gap:8px">${['top1', 'top2', 'top3'].map((k, i) => `<div class="row"><b class="faint num" style="width:14px">${i + 1}</b><input type="text" placeholder="Priority ${i + 1}" value="${esc(journalFor(t)[k])}" data-change="journal" data-auto data-k="${k}" data-date="${t}" class="grow" aria-label="Priority ${i + 1}"></div>`).join('')}</div>
      <div class="card-head" style="margin-top:18px"><h2>Journal</h2><a class="small" href="#/journal">All entries</a></div>
      <div class="stack">${journalFields(t, { compact: true })}</div>
    </div>
    <div class="stack side" style="gap:16px">
      <div class="card">
        <div class="card-head"><h2>Health log</h2><span class="small faint">Today</span></div>
        ${healthFields(t)}
      </div>
      <div class="card">
        <div class="card-head"><h2>Goals · Q${q}</h2><a class="small" href="#/goals">Open</a></div>
        <div class="stack">${goals.map(g => { const p = goalPct(g, q); return `<div data-key="g${kid(g)}"><div class="row between small" style="margin-bottom:4px"><span class="row clip"><span class="area-dot" style="background:${areaColor(g.area)}"></span><span class="clip">${esc(g.title)}</span></span><b class="num">${Math.round(p * 100)}%</b></div>${bar(p, p >= 1 ? 'good' : '')}</div>`; }).join('') || '<div class="empty">No goals yet. <a href="#/goals">Set your first goal</a></div>'}</div>
      </div>
      <div class="card">
        <div class="card-head"><h2>Money · ${MON3[now.getMonth()]}</h2><button class="btn ghost sm" data-act="newTx">${I.plus} Add</button></div>
        <div class="stack" style="gap:6px">
          <div class="row between"><span class="muted">Income</span><b class="num">${money(inc)}</b></div>
          <div class="row between"><span class="muted">Expenses</span><b class="num">${money(exp)}</b></div>
          <div class="row between"><span class="muted">Net</span><b class="num" style="color:${inc - exp >= 0 ? 'var(--good)' : 'var(--bad)'}">${money(inc - exp)}</b></div>
        </div>
      </div>
      <div class="card">
        <div class="card-head"><h2>Business</h2><a class="small" href="#/business">Pipeline</a></div>
        <div class="row between"><span class="muted">Unpaid invoices</span><span class="row">${unpaid.filter(invoiceOverdue).length ? `<span class="chip tag-bad">${unpaid.filter(invoiceOverdue).length} overdue</span>` : ''}<b class="num">${money(sum(unpaid, i => i.amount))}</b></span></div>
        <div class="group-label" style="padding-left:0">Follow-ups this week</div>
        <div class="list">${followups.map(c => `<div class="item clickable" data-key="c${kid(c)}" data-act="editClient" data-id="${c.id}" style="padding-left:0"><span class="title">${esc(c.name)}<span class="faint small"> · ${esc(c.next_step || 'Follow up')}</span></span><span class="chip ${c.next_date < t ? 'tag-bad' : ''}">${relDate(c.next_date)}</span></div>`).join('') || '<div class="empty" style="padding-left:0">None scheduled.</div>'}</div>
      </div>
    </div>
  </div>`;
};

VIEWS.calendar = () => {
  const a = UI.calDate, d = fromIso(a), y = d.getFullYear(), m = d.getMonth(), t = today();
  const marked = new Set([...D().events.map(e => e.date), ...D().tasks.filter(x => x.due_date && x.status !== 'done').map(x => x.due_date)]);
  const title = UI.calMode === 'year' ? `${y}` : UI.calMode === 'month' ? `${MONTHS[m]} ${y}` : (() => { const s = mondayOf(a); return `${fmt(s)} – ${fmt(addDays(s, 6), { day: 'numeric', month: 'short', year: 'numeric' })} · Week ${isoWeek(s)}`; })();
  const evHtml = (e, cls = '') => `<div class="ev ${cls}" data-key="e${kid(e)}" draggable="true" data-drag="events:${e.id}" style="border-left-color:${areaColor(e.area)}">${e.start_time ? `<span class="faint">${e.start_time}</span> ` : ''}${esc(e.title)}</div>`;
  let body = '';
  if (UI.calMode === 'year') {
    body = `<div class="year-grid">${MONTHS.map((mn, mi) => {
      const lead = (new Date(y, mi, 1).getDay() + 6) % 7, n = daysInMonth(y, mi);
      let cells = DOW.map(w => `<div class="dow">${w[0]}</div>`).join('') + '<div></div>'.repeat(lead);
      for (let i = 1; i <= n; i++) {
        const ds = `${y}-${pad(mi + 1)}-${pad(i)}`, wd = (lead + i - 1) % 7;
        cells += `<div class="d ${marked.has(ds) ? 'has' : ''} ${wd > 4 ? 'wknd' : ''} ${ds === t ? 'today-mark' : ''}" data-act="openDay" data-date="${ds}">${i}</div>`;
      }
      return `<div class="card mini"><h2 data-act="calMonth" data-date="${y}-${pad(mi + 1)}-01">${mn}</h2><div class="mini-grid">${cells}</div></div>`;
    }).join('')}</div>`;
  } else if (UI.calMode === 'month') {
    const first = `${y}-${pad(m + 1)}-01`, start = mondayOf(first);
    const weeks = Math.ceil((daysBetween(start, first) + daysInMonth(y, m)) / 7);
    let cells = DOW.map(w => `<div class="dow">${w}</div>`).join('');
    for (let i = 0; i < weeks * 7; i++) {
      const ds = addDays(start, i), dd = fromIso(ds);
      const items = [...eventsOn(ds).map(e => evHtml(e)),
        ...tasksOn(ds).map(x => `<div class="ev task ${x.status === 'done' ? 'done' : ''}" data-key="t${kid(x)}" draggable="true" data-drag="tasks:${x.id}">${x.status === 'done' ? '✓' : '○'} ${esc(x.title)}</div>`)];
      cells += `<div class="cell ${dd.getMonth() !== m ? 'out' : ''} ${i % 7 > 4 ? 'wknd' : ''}" data-act="openDay" data-date="${ds}" data-drop="date:${ds}">
        <span class="dnum ${ds === t ? 'today-mark' : ''}">${dd.getDate()}</span>${items.slice(0, 4).join('')}${items.length > 4 ? `<span class="small faint more">+${items.length - 4}<span class="hide-sm"> more</span></span>` : ''}</div>`;
    }
    body = `<div class="month-grid">${cells}</div><p class="small faint" style="margin-top:10px">Open a day to see and add to it.<span class="hover-only"> Drag a to-do or event to another day to move it.</span></p>`;
  } else {
    const s = mondayOf(a);
    body = `<div class="week-grid">${DOW.map((w, i) => {
      const ds = addDays(s, i);
      return `<div class="week-col ${ds === t ? 'is-today' : ''}" data-drop="date:${ds}">
        <div class="clickable" data-act="openDay" data-date="${ds}"><div class="wd">${w}</div><div class="wn">${fromIso(ds).getDate()}</div></div>
        ${eventsOn(ds).map(e => `<div class="ev clickable" data-key="e${kid(e)}" draggable="true" data-drag="events:${e.id}" style="border-left-color:${areaColor(e.area)}" data-act="editEvent" data-id="${e.id}">${e.start_time ? `<span class="faint">${e.start_time}</span> ` : ''}${esc(e.title)}</div>`).join('')}
        ${tasksOn(ds).map(x => `<div class="wtask ${x.status === 'done' ? 'done' : ''}" data-key="t${kid(x)}" draggable="true" data-drag="tasks:${x.id}"><input type="checkbox" class="check p${x.status === 'done' ? 2 : (x.priority || 2)}" data-change="toggleTask" data-id="${x.id}" ${x.status === 'done' ? 'checked' : ''} aria-label="Mark done"><span class="clickable" data-act="editTask" data-id="${x.id}">${esc(x.title)}</span></div>`).join('')}
        ${quickAdd(ds, 'Add to-do', 'sm')}
      </div>`;
    }).join('')}</div>`;
  }
  return `
  <div class="page-head"><div><h1>Calendar</h1><p>${title}</p></div>
    <div class="row wrap">
      <div class="seg">${['year', 'month', 'week'].map(k => `<button class="${UI.calMode === k ? 'on' : ''}" data-act="calMode" data-v="${k}">${k[0].toUpperCase() + k.slice(1)}</button>`).join('')}</div>
      <div class="row" style="gap:4px"><button class="btn icon" data-act="calNav" data-v="-1" aria-label="Previous" data-tip="Previous  ←">${I.left}</button>
      <button class="btn" data-act="calToday">Today</button>
      <button class="btn icon" data-act="calNav" data-v="1" aria-label="Next" data-tip="Next  →">${I.right}</button></div>
      <button class="btn primary" data-act="newEvent" data-date="${UI.calMode === 'year' ? t : a}">${I.plus} Event</button>
    </div></div>
  ${body}`;
};

function dayModal(d) {
  openModal(() => {
    const evs = eventsOn(d), tks = tasksOn(d);
    return `${modalHead(fmtLong(d), `${relDate(d) !== fmtDay(d) ? relDate(d) + ' · ' : ''}Week ${isoWeek(d)} · Q${quarterOf(d)}`)}
    <div class="modal-body">
      <div><div class="row between" style="margin-bottom:6px"><h3>Schedule</h3><button class="btn sm" data-act="newEvent" data-date="${d}">${I.plus} Event</button></div>
        <div class="list">${evs.map(e => eventRow(e)).join('') || '<div class="empty">Nothing scheduled.</div>'}</div></div>
      <div><h3 style="margin-bottom:6px">To-dos</h3><div class="list">${tks.map(x => taskRow(x, { showDate: false })).join('')}</div>
        <div style="margin-top:6px">${quickAdd(d, 'Add a to-do for this day…')}</div></div>
      <div class="stack"><h3>Habits</h3>${habitChips(d)}</div>
      <div class="stack"><h3>Journal</h3>${journalFields(d)}</div>
    </div>`;
  }, { live: true, wide: true });
}

VIEWS.tasks = () => {
  const t = today(), all = D().tasks;
  const list = all.filter(x => !UI.taskArea || x.area === UI.taskArea);
  const open = list.filter(x => x.status !== 'done');
  const groups = [];
  const byDate = arr => {
    const m = new Map();
    for (const x of arr.sort((a, b) => a.due_date.localeCompare(b.due_date) || taskSort(a, b))) { if (!m.has(x.due_date)) m.set(x.due_date, []); m.get(x.due_date).push(x); }
    for (const [d, xs] of m) groups.push([relDate(d) === fmtDay(d) ? fmtDay(d) : `${relDate(d)} · ${fmtDay(d)}`, xs]);
  };
  const overdue = open.filter(isOverdue).sort(taskSort);
  const f = UI.taskFilter;
  const odGroup = () => groups.push([`Overdue`, overdue, 'bad', '<button class="btn ghost sm" data-act="overdueToToday">Move all to today</button>']);
  if (f === 'today') { if (overdue.length) odGroup(); groups.push(['Today', list.filter(x => x.due_date === t).sort(taskSort)]); }
  else if (f === 'upcoming') byDate(open.filter(x => x.due_date && x.due_date > t && x.due_date <= addDays(t, 14)));
  else if (f === 'overdue') { if (overdue.length) odGroup(); }
  else if (f === 'inbox') groups.push(['No date', open.filter(x => !x.due_date).sort(taskSort)]);
  else if (f === 'all') {
    if (overdue.length) odGroup();
    byDate(open.filter(x => x.due_date && x.due_date >= t));
    const nd = open.filter(x => !x.due_date); if (nd.length) groups.push(['No date', nd.sort(taskSort)]);
  } else groups.push(['Completed', list.filter(x => x.status === 'done').sort((a, b) => (b.done_at || '').localeCompare(a.done_at || '') || ord(b) - ord(a)).slice(0, 300)]);

  const counts = {
    today: open.filter(x => x.due_date === t).length + overdue.length,
    upcoming: open.filter(x => x.due_date && x.due_date > t && x.due_date <= addDays(t, 14)).length,
    overdue: overdue.length, inbox: open.filter(x => !x.due_date).length, all: open.length,
    done: list.filter(x => x.status === 'done').length,
  };
  const F = [['today', 'Today'], ['upcoming', 'Next 14 days'], ['overdue', 'Overdue'], ['inbox', 'No date'], ['all', 'All open'], ['done', 'Done']];
  const emptyMsg = { today: 'Nothing due today.', upcoming: 'Nothing planned for the next two weeks.', overdue: 'Nothing overdue. Nice.', inbox: 'No undated to-dos.', all: 'No open to-dos.', done: 'Nothing completed yet.' }[f];
  const total = groups.reduce((n, g) => n + g[1].length, 0);
  return `
  <div class="page-head"><div><h1>To-dos</h1><p>${all.filter(x => x.status !== 'done').length} open · ${all.filter(x => x.status === 'done').length} completed</p></div></div>
  <div class="mb">${quickAdd(f === 'inbox' ? '' : t, 'Add a to-do…  e.g. “Send proposal friday ! #business”')}
    <div class="qa-help">Press Enter to add. Understands dates (tomorrow, friday, 12 jan, next week), <b>!</b> for high priority and <b>#area</b>.</div></div>
  <div class="row wrap between" style="margin-bottom:12px">
    <div class="seg">${F.map(([k, l]) => `<button class="${f === k ? 'on' : ''}" data-act="taskFilter" data-v="${k}">${l} <span class="${k === 'overdue' && counts[k] ? '' : 'faint'}" ${k === 'overdue' && counts[k] ? 'style="color:var(--bad)"' : ''}>${counts[k]}</span></button>`).join('')}</div>
  </div>
  <div class="row wrap" style="margin-bottom:12px;gap:6px"><button class="chip ${!UI.taskArea ? 'on' : ''}" data-act="taskArea" data-v="">All areas</button>${AREAS.map(a => `<button class="chip ${UI.taskArea === a ? 'on' : ''}" data-act="taskArea" data-v="${a}"><span class="dot" style="background:${areaColor(a)}"></span>${a}</button>`).join('')}</div>
  <div class="card"><div class="list">
    ${total ? groups.map(([label, xs, cls, extra]) => xs.length || label === 'Today' ? `<div class="group-label ${cls || ''}"><span>${label} · ${xs.length}</span>${extra || ''}</div>${xs.map(x => taskRow(x, { showDate: ['Overdue', 'Completed'].includes(label) })).join('') || '<div class="empty">Nothing due today.</div>'}` : '').join('')
      : `<div class="empty center">${emptyMsg}</div>`}
  </div></div>`;
};

VIEWS.goals = () => {
  const q = UI.goalQ;
  const goals = [...yearGoals()].sort((a, b) => (a.status === 'dropped') - (b.status === 'dropped') || (a.sort || 0) - (b.sort || 0) || ord(a) - ord(b));
  const live = goals.filter(g => g.status !== 'dropped');
  const avg = live.length ? sum(live, g => goalPct(g, q)) / live.length : 0;
  return `
  <div class="page-head"><div><h1>Goals & key results</h1><p>Set goals for ${YEAR}, then break each one into quarterly key results you can measure.</p></div>
    <div class="row">${yearStepper()}<button class="btn primary" data-act="newGoal">${I.plus} Goal</button></div></div>
  <div class="grid g3 mb">
    <div class="card span2 vision">
      <h3 style="margin-bottom:8px">Vision for ${YEAR}</h3>
      <textarea data-grow data-change="setting" data-auto data-k="${yk('vision')}" placeholder="Describe what a great ${YEAR} looks like…" aria-label="Vision for ${YEAR}">${esc(ySetting('vision'))}</textarea>
    </div>
    <div class="card">
      <h3 style="margin-bottom:6px">Word of the year</h3>
      <input class="word" type="text" data-change="setting" data-auto data-k="${yk('word')}" value="${esc(ySetting('word'))}" placeholder="Focus" aria-label="Word of the year">
      <div class="row" style="margin-top:12px;gap:12px">${ring(avg, avg >= 1 ? 'var(--good)' : undefined, 36, 4)}<div><b class="num">${Math.round(avg * 100)}%</b><div class="small faint">${q ? `Q${q} progress` : 'Full-year progress'}</div></div></div>
    </div>
  </div>
  <div class="seg mb">${[[0, 'Full year'], [1, 'Q1'], [2, 'Q2'], [3, 'Q3'], [4, 'Q4']].map(([v, l]) => `<button class="${q === v ? 'on' : ''}" data-act="goalQ" data-v="${v}">${l}</button>`).join('')}</div>
  <div class="grid g2">
    ${goals.map(g => {
      const krs = D().key_results.filter(k => k.goal_id === g.id && (!q || k.quarter === q)).sort((a, b) => a.quarter - b.quarter || ord(a) - ord(b));
      const p = goalPct(g, q);
      const linked = D().tasks.filter(x => x.goal_id === g.id);
      return `<div class="card goal" data-key="g${kid(g)}" style="${g.status === 'dropped' ? 'opacity:.55' : ''}">
        <div class="row between">${areaChip(g.area)}
          <span class="row">${g.status === 'done' ? '<span class="chip tag-good">✓ Achieved</span>' : g.status === 'dropped' ? '<span class="chip">Dropped</span>' : ''}<button class="btn ghost sm" data-act="editGoal" data-id="${g.id}">Edit</button></span></div>
        <div><h2 style="font-size:17px" class="clickable" data-act="editGoal" data-id="${g.id}">${esc(g.title)}</h2>${g.why ? `<div class="small muted" style="margin-top:2px">${esc(g.why)}</div>` : ''}</div>
        <div class="row"><div class="grow">${bar(p, 'lg ' + (p >= 1 ? 'good' : ''))}</div><b class="num" style="min-width:38px;text-align:right">${Math.round(p * 100)}%</b></div>
        <div>${krs.map(k => `<div class="kr" data-key="k${kid(k)}">
            <span class="clickable small" data-act="editKr" data-id="${k.id}">${!q ? `<span class="chip" style="margin-right:4px">Q${k.quarter}</span>` : ''}${esc(k.title)}</span>
            <span class="kr-ctrl">
              <button class="btn ghost sm icon" data-act="krStep" data-id="${k.id}" data-v="-1" aria-label="Decrease">${I.minus}</button>
              <input type="number" step="any" value="${k.current ?? 0}" data-change="krCurrent" data-id="${k.id}" aria-label="Current value">
              <span class="small faint num">/ ${numFmt(k.target)} ${esc(k.unit || '')}</span>
              <button class="btn ghost sm icon" data-act="krStep" data-id="${k.id}" data-v="1" aria-label="Increase">${I.plus}</button>
            </span>
            ${bar(krPct(k), krPct(k) >= 1 ? 'good' : '')}
          </div>`).join('') || `<div class="empty" style="border-top:1px solid var(--border)">No key results ${q ? `for Q${q}` : ''} yet. Add one to measure progress.</div>`}</div>
        <div class="row between"><button class="btn sm" data-act="newKr" data-id="${g.id}">${I.plus} Key result</button>
          ${linked.length ? `<span class="small faint">${linked.filter(x => x.status === 'done').length}/${linked.length} linked to-dos done</span>` : ''}</div>
      </div>`;
    }).join('') || `<div class="card empty center span2">No goals for ${YEAR} yet.<br><span class="row" style="justify-content:center;margin-top:10px"><button class="btn primary" data-act="newGoal">${I.plus} Add your first goal</button>${D().goals.some(g => g.year === YEAR - 1 && g.status !== 'dropped') ? `<button class="btn" data-act="copyGoals">Copy goals from ${YEAR - 1}</button>` : ''}</span></div>`}
  </div>`;
};

VIEWS.habits = () => {
  const Y = UI.habitYear, m = UI.habitMonth, n = daysInMonth(Y, m), t = today();
  const days = Array.from({ length: n }, (_, i) => `${Y}-${pad(m + 1)}-${pad(i + 1)}`);
  const hs = activeHabits();
  const elapsed = days.filter(d => d <= t).length;
  const rows = hs.map(h => {
    const done = days.filter(d => S.logs.has(h.id + '|' + d)).length;
    const target = Math.round((h.target_per_week || 7) / 7 * (elapsed || n));
    const st = streak(h.id);
    return `<tr data-key="h${kid(h)}"><th class="hname"><span class="clickable" data-act="editHabit" data-id="${h.id}">${esc(h.name)}</span><div class="small faint" style="font-weight:400">${h.target_per_week || 7}× a week</div></th>
      ${days.map(d => { const on = S.logs.has(h.id + '|' + d); return `<td><button class="hc ${on ? 'on' : ''} ${d > t ? 'future' : ''} ${d === t ? 't' : ''}" data-act="toggleHabit" data-id="${h.id}" data-date="${d}" data-tip="${esc(h.name)}\n${fmtDay(d)}: ${on ? 'done' : 'not done'}" aria-label="${esc(h.name)}, ${fmtDay(d)}" aria-pressed="${on}"></button></td>`; }).join('')}
      <td class="st" data-tip="${done} day${done === 1 ? '' : 's'} done${elapsed ? ` of a target of ${target} so far` : ''}"><b>${done}</b>${elapsed ? `<span class="faint">/${target}</span>` : ''}${st > 1 ? `<br><span class="faint">${st}d streak</span>` : ''}</td></tr>`;
  }).join('');

  const logs = days.map(d => healthFor(d));
  const have = k => logs.filter(l => l[k] != null && l[k] !== '');
  const avg = k => { const a = have(k); return a.length ? sum(a, l => l[k]) / a.length : null; };
  const dl = days.map(d => String(fromIso(d).getDate()));
  const dayTip = (d, l, k, unit) => `${fmtDay(d)}\n${l[k] != null ? `${numFmt(l[k])} ${unit}` : 'Not logged'}`;
  const logDays = days.filter(d => d <= t || healthFor(d).id).reverse();
  return `
  <div class="page-head"><div><h1>Habits & health</h1><p>Click a square to mark a habit done. Small daily wins add up.</p></div>
    <div class="row wrap">
      <div class="row" style="gap:4px"><button class="btn icon" data-act="habitMonth" data-v="-1" aria-label="Previous month" data-tip="Previous month  ←">${I.left}</button>
      <b style="min-width:124px;text-align:center">${MONTHS[m]} ${Y}</b>
      <button class="btn icon" data-act="habitMonth" data-v="1" aria-label="Next month" data-tip="Next month  →">${I.right}</button></div>
      ${t.startsWith(`${Y}-${pad(m + 1)}`) ? '' : '<button class="btn" data-act="habitNow">This month</button>'}
      <button class="btn" data-act="editHealth" data-date="${t}">Log health</button>
      <button class="btn primary" data-act="newHabit">${I.plus} Habit</button>
    </div></div>
  <div class="card mb">
    <div class="card-head"><h2>Habit tracker</h2></div>
    <div class="table-wrap">${hs.length ? `<table class="habit-grid"><thead><tr><th></th>${days.map(d => `<th class="dh ${d === t ? 't' : ''}">${DOW[(fromIso(d).getDay() + 6) % 7][0]}<br>${fromIso(d).getDate()}</th>`).join('')}<th></th></tr></thead><tbody>${rows}</tbody></table>`
      : `<div class="empty center">No habits yet. Pick two or three you want to build this year.<br><button class="btn primary" data-act="newHabit" style="margin-top:10px">${I.plus} Add a habit</button></div>`}</div>
  </div>
  <div class="grid g4 keep2 mb">
    ${stat('Avg sleep', avg('sleep_hours') != null ? `${numFmt(avg('sleep_hours'))} h` : '—', `${have('sleep_hours').length} night${have('sleep_hours').length === 1 ? '' : 's'} logged`)}
    ${stat('Workout time', `${numFmt(sum(logs, l => l.workout_min))} min`, `${logs.filter(l => l.workout_min > 0).length} active day${logs.filter(l => l.workout_min > 0).length === 1 ? '' : 's'}`)}
    ${stat('Avg mood', avg('mood') != null ? `${numFmt(avg('mood'))} / 5` : '—', avg('energy') != null ? `Energy ${numFmt(avg('energy'))} / 5` : 'Energy not logged')}
    ${stat('Avg steps', avg('steps') != null ? Math.round(avg('steps')).toLocaleString('en-IN') : '—', avg('weight') != null ? `Avg weight ${numFmt(avg('weight'))} kg` : 'Weight not logged')}
  </div>
  <div class="grid g2">
    <div class="card"><div class="card-head"><h2>Sleep (hours)</h2></div>
      ${barChart({ labels: dl, every: 5, series: [{ name: 'Sleep', color: 'var(--series-1)', values: logs.map(l => +l.sleep_hours || 0) }], tips: days.map((d, i) => dayTip(d, logs[i], 'sleep_hours', 'h')), emptyText: 'No sleep logged this month yet.' })}</div>
    <div class="card"><div class="card-head"><h2>Workout (minutes)</h2></div>
      ${barChart({ labels: dl, every: 5, series: [{ name: 'Workout', color: 'var(--series-1)', values: logs.map(l => +l.workout_min || 0) }], tips: days.map((d, i) => dayTip(d, logs[i], 'workout_min', 'min')), emptyText: 'No workouts logged this month yet.' })}</div>
    <div class="card span2">
      <div class="card-head"><h2>Daily log</h2><span class="small faint">Click a day to edit</span></div>
      <div class="table-wrap"><table><thead><tr><th>Date</th><th class="right">Sleep</th><th class="right">Water</th><th class="right">Workout</th><th class="right hide-sm">Steps</th><th class="right hide-sm">Weight</th><th class="right">Mood</th><th class="right hide-sm">Energy</th></tr></thead>
      <tbody>${logDays.map(d => { const l = healthFor(d); const c = v => v ?? '<span class="faint">–</span>'; return `<tr class="clickable" data-key="d${d}" data-act="editHealth" data-date="${d}"><td>${d === t ? '<b>Today</b>' : fmtDay(d)}</td><td class="right num">${c(l.sleep_hours)}</td><td class="right num">${c(l.water)}</td><td class="right num">${c(l.workout_min)}</td><td class="right num hide-sm">${l.steps != null ? (+l.steps).toLocaleString('en-IN') : c(null)}</td><td class="right num hide-sm">${c(l.weight)}</td><td class="right num">${c(l.mood)}</td><td class="right num hide-sm">${c(l.energy)}</td></tr>`; }).join('') || '<tr><td colspan="8" class="empty">This month has not started yet.</td></tr>'}</tbody></table></div>
    </div>
  </div>`;
};

VIEWS.journal = () => {
  const d = UI.journalDate;
  const entries = D().journal.filter(j => j.highlight || j.gratitude || j.notes || j.top1).sort((a, b) => b.date.localeCompare(a.date));
  return `
  <div class="page-head"><div><h1>Journal</h1><p>${fmtLong(d)}${d === today() ? ' · Today' : ''}</p></div>
    <div class="row" style="gap:4px">
      <button class="btn icon" data-act="journalNav" data-v="-1" aria-label="Previous day" data-tip="Previous day  ←">${I.left}</button>
      <input type="date" value="${d}" data-change="journalDate" aria-label="Journal date">
      <button class="btn icon" data-act="journalNav" data-v="1" aria-label="Next day" data-tip="Next day  →">${I.right}</button>
      ${d !== today() ? '<button class="btn" data-act="journalNav" data-v="0">Today</button>' : ''}
    </div></div>
  <div class="grid g3">
    <div class="card span2"><div class="stack" style="gap:14px">${journalFields(d)}</div><p class="small faint" style="margin-top:12px">Saves automatically as you write.</p></div>
    <div class="card">
      <div class="card-head"><h2>Past entries</h2><span class="badge">${entries.length}</span></div>
      <div class="list">${entries.slice(0, 60).map(j => `<div class="item clickable" data-key="j${j.date}" data-act="journalGo" data-date="${j.date}" style="align-items:flex-start;flex-direction:column;gap:0;${j.date === d ? 'background:var(--accent-soft)' : ''}">
        <span class="small muted">${fmt(j.date, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</span>
        <span class="clip" style="max-width:100%">${esc(j.highlight || j.notes || j.gratitude || j.top1)}</span></div>`).join('') || '<div class="empty">Your entries will show up here.</div>'}</div>
    </div>
  </div>`;
};

VIEWS.finance = () => {
  const Y = UI.finYear, m = UI.finMonth, isYear = m === 'year';
  const [a, b] = isYear ? [`${Y}-01-01`, `${Y}-12-31`] : monthRange(Y, m);
  const tx = txBetween(a, b).sort((x, y) => y.date.localeCompare(x.date) || ord(y) - ord(x));
  const inc = sum(tx.filter(x => x.type === 'income'), x => x.amount), exp = sum(tx.filter(x => x.type === 'expense'), x => x.amount);
  const mult = isYear ? 12 : 1;
  const expB = D().budgets.filter(x => x.type === 'expense');
  const spentBy = new Map(); for (const x of tx.filter(x => x.type === 'expense')) spentBy.set(x.category, (spentBy.get(x.category) || 0) + (+x.amount || 0));
  const unbudgeted = [...spentBy.keys()].filter(c => !expB.some(x => x.category === c));
  const totalBudget = sum(expB, x => x.monthly_amount) * mult;
  const incTarget = sum(D().budgets.filter(x => x.type === 'income'), x => x.monthly_amount) * mult;
  const monthly = MONTHS.map((_, i) => { const [s, e] = monthRange(Y, i); const t = txBetween(s, e); return [sum(t.filter(x => x.type === 'income'), x => x.amount), sum(t.filter(x => x.type === 'expense'), x => x.amount)]; });
  const label = isYear ? `${Y}` : `${MONTHS[m]} ${Y}`;
  const budgetRow = (cat, budget) => {
    const spent = spentBy.get(cat) || 0, over = budget > 0 && spent > budget;
    return `<div data-key="b${esc(cat)}" style="padding:7px 0"><div class="row between small" style="margin-bottom:4px"><span>${esc(cat)}</span><span class="num"><b>${money(spent)}</b> <span class="faint">/ ${budget ? money(budget) : 'no budget'}</span>${over ? ' <span class="chip tag-bad">! over</span>' : ''}</span></div>${bar(budget ? pct(spent, budget) : (spent ? 1 : 0), over || (!budget && spent) ? 'bad' : '')}</div>`;
  };
  return `
  <div class="page-head"><div><h1>Finance</h1><p>${label} · all amounts in ₹</p></div>
    <div class="row wrap">
      <div class="row" style="gap:4px"><button class="btn icon" data-act="finNav" data-v="-1" aria-label="Previous ${isYear ? 'year' : 'month'}" data-tip="Previous  ←">${I.left}</button>
      <select data-change="finMonth" aria-label="Period">${MONTHS.map((mn, i) => `<option value="${i}" ${m === i ? 'selected' : ''}>${mn} ${Y}</option>`).join('')}<option value="year" ${isYear ? 'selected' : ''}>Full year ${Y}</option></select>
      <button class="btn icon" data-act="finNav" data-v="1" aria-label="Next ${isYear ? 'year' : 'month'}" data-tip="Next  →">${I.right}</button></div>
      <button class="btn" data-act="budgets">Edit budgets</button>
      <button class="btn primary" data-act="newTx">${I.plus} Transaction</button>
    </div></div>
  <div class="grid g4 keep2 mb">
    ${stat('Income', money(inc), incTarget ? `${Math.round(pct(inc, incTarget) * 100)}% of ${money(incTarget)} target` : '')}
    ${stat('Expenses', money(exp), totalBudget ? (exp > totalBudget ? `<span style="color:var(--bad)">${money(exp - totalBudget)} over budget</span>` : `${money(totalBudget - exp)} left of ${money(totalBudget)}`) : '')}
    ${stat('Net savings', `<span style="color:${inc - exp >= 0 ? 'var(--good)' : 'var(--bad)'}">${money(inc - exp)}</span>`, 'Income minus expenses')}
    ${stat('Savings rate', inc ? `${Math.round((inc - exp) / inc * 100)}%` : '—', 'Share of income kept')}
  </div>
  <div class="grid g2 mb">
    <div class="card">
      <div class="card-head"><h2>Budget vs actual</h2><span class="small faint">${isYear ? 'Monthly budget × 12' : 'This month'}</span></div>
      ${expB.map(x => budgetRow(x.category, x.monthly_amount * mult)).join('')}
      ${unbudgeted.map(c => budgetRow(c, 0)).join('')}
      ${!expB.length && !unbudgeted.length ? '<div class="empty">No budget categories yet. <a href="#" data-act="budgets">Set up your budget</a></div>' : ''}
    </div>
    <div class="stack" style="gap:16px">
      <div class="card">
        <div class="card-head"><h2>Income vs expenses, ${Y}</h2>${legend([['Income', 'var(--series-1)'], ['Expenses', 'var(--series-2)']])}</div>
        ${barChart({ labels: MON3, fmt: compact, series: [{ name: 'Income', color: 'var(--series-1)', values: monthly.map(x => x[0]) }, { name: 'Expenses', color: 'var(--series-2)', values: monthly.map(x => x[1]) }], tips: monthly.map((x, i) => `${MONTHS[i]}\nIncome: ${money(x[0])}\nExpenses: ${money(x[1])}\nNet: ${money(x[0] - x[1])}`), emptyText: `No ${Y} transactions yet.` })}
        <details class="small" style="margin-top:8px"><summary class="muted">Show as table</summary>
          <div class="table-wrap"><table class="num"><thead><tr><th>Month</th><th class="right">Income</th><th class="right">Expenses</th><th class="right">Net</th></tr></thead><tbody>${monthly.map((x, i) => `<tr><td>${MON3[i]}</td><td class="right">${money(x[0])}</td><td class="right">${money(x[1])}</td><td class="right">${money(x[0] - x[1])}</td></tr>`).join('')}</tbody></table></div></details>
      </div>
      <div class="card">
        <div class="card-head"><h2>Savings goals</h2><button class="btn ghost sm" data-act="newSavings">${I.plus} Add</button></div>
        ${D().savings_goals.map(s => { const p = pct(+s.saved || 0, +s.target || 0); return `<div data-key="s${kid(s)}" style="padding:7px 0">
          <div class="row between small" style="margin-bottom:4px"><span class="clickable" data-act="editSavings" data-id="${s.id}"><b>${esc(s.name)}</b>${s.deadline ? `<span class="faint"> · by ${fmt(s.deadline, { day: 'numeric', month: 'short', year: 'numeric' })}</span>` : ''}</span>
          <span class="row"><span class="num">${money(s.saved)} <span class="faint">/ ${money(s.target)}</span></span><button class="btn sm" data-act="addSaving" data-id="${s.id}">${I.plus} Add</button></span></div>${bar(p, p >= 1 ? 'good' : '')}</div>`; }).join('') || '<div class="empty">No savings goals yet.</div>'}
      </div>
    </div>
  </div>
  <div class="card">
    <div class="card-head"><h2>Transactions · ${label}</h2><span class="badge">${tx.length}</span></div>
    <div class="table-wrap"><table><thead><tr><th>Date</th><th>Description</th><th>Category</th><th class="hide-sm">Account</th><th class="right">Amount</th><th></th></tr></thead>
    <tbody>${tx.map(x => `<tr class="clickable" data-key="x${kid(x)}" data-act="editTx" data-id="${x.id}"><td class="num">${fmt(x.date)}</td><td class="clip-cell">${esc(x.description || '—')}</td><td>${esc(x.category || '')}</td><td class="muted hide-sm">${esc(x.account || '')}</td>
      <td class="right num"><b>${x.type === 'income' ? '+' : '−'}${money(x.amount)}</b></td><td class="right"><button class="btn ghost sm icon" data-act="delTx" data-id="${x.id}" aria-label="Delete">${I.trash}</button></td></tr>`).join('')
      || `<tr><td colspan="6" class="empty center">No transactions for ${label} yet.<br><button class="btn" data-act="newTx" style="margin-top:10px">${I.plus} Add the first one</button></td></tr>`}</tbody></table></div>
  </div>`;
};

VIEWS.business = () => {
  const t = today();
  const target = revenueTarget();
  const revenue = sum(D().transactions.filter(x => x.type === 'income' && x.category === REVENUE_CATEGORY && inYear(x.date)), x => x.amount);
  const unpaid = D().invoices.filter(i => i.status === 'sent');
  const overdue = unpaid.filter(invoiceOverdue);
  const pipe = D().clients.filter(c => ['lead', 'proposal'].includes(c.stage));
  const active = D().clients.filter(c => c.stage === 'active');
  const monthsLeft = inYear(t) ? 12 - fromIso(t).getMonth() : (t < `${YEAR}` ? 12 : 0);
  const need = Math.max(0, target - revenue);
  const invs = [...D().invoices].sort((a, b) => (b.issue_date || '').localeCompare(a.issue_date || '') || ord(b) - ord(a));
  const statusChip = i => i.status === 'paid' ? '<span class="chip tag-good">✓ Paid</span>' : invoiceOverdue(i) ? '<span class="chip tag-bad">! Overdue</span>' : i.status === 'sent' ? '<span class="chip tag-accent">Sent</span>' : '<span class="chip">Draft</span>';
  return `
  <div class="page-head"><div><h1>Business</h1><p>Clients, pipeline, invoices and revenue for ${YEAR}.</p></div>
    <div class="row wrap">${yearStepper()}<button class="btn" data-act="newInvoice">${I.plus} Invoice</button><button class="btn primary" data-act="newClient">${I.plus} Client / lead</button></div></div>
  <div class="card mb">
    <div class="row between wrap" style="margin-bottom:10px">
      <div><div class="small muted">Revenue ${YEAR} · income in “${REVENUE_CATEGORY}”</div><div style="font-size:28px;font-weight:600;letter-spacing:-.02em" class="num">${money(revenue)} <span class="faint" style="font-size:16px;font-weight:500">of ${money(target)}</span></div></div>
      <div class="right small muted">${need > 0 && monthsLeft ? `About <b class="num" style="color:var(--text)">${money(need / monthsLeft)}</b> a month to hit the target` : need <= 0 && target ? '<span class="chip tag-good">✓ Target reached</span>' : ''}<br><a href="#/settings">Change target</a></div>
    </div>
    ${bar(pct(revenue, target), 'lg ' + (revenue >= target && target ? 'good' : ''))}
  </div>
  <div class="grid g4 keep2">
    ${stat('Unpaid invoices', money(sum(unpaid, i => i.amount)), `${unpaid.length} sent, awaiting payment`)}
    ${stat('Overdue', money(sum(overdue, i => i.amount)), overdue.length ? `<span style="color:var(--bad)">${overdue.length} past due date</span>` : 'All on time')}
    ${stat('Open pipeline', money(sum(pipe, c => c.value)), `${pipe.length} lead${pipe.length === 1 ? '' : 's'} and proposals`)}
    ${stat('Active clients', active.length, money(sum(active, c => c.value)) + ' in active deals')}
  </div>
  <div class="section-head"><h2>Pipeline</h2><span class="small faint hover-only">Drag a card to move it between stages</span></div>
  <div class="kanban mb">
    ${STAGES.map(([k, l], si) => { const cs = D().clients.filter(c => c.stage === k); return `<div class="kcol" data-drop="stage:${k}">
      <div class="kcol-head"><span>${l} · ${cs.length}</span><span class="num">${cs.length ? compact(sum(cs, c => c.value)) : ''}</span></div>
      ${cs.map(c => { const late = c.next_date && c.next_date < t && !['completed', 'lost'].includes(k); return `<div class="kcard" data-key="c${kid(c)}" draggable="true" data-drag="clients:${c.id}" data-act="editClient" data-id="${c.id}">
        <b class="clip">${esc(c.name)}</b>${c.company ? `<span class="small muted clip">${esc(c.company)}</span>` : ''}
        ${c.value ? `<span class="small num">${money(c.value)}</span>` : ''}
        ${c.next_step || c.next_date ? `<span class="chip clip ${late ? 'tag-bad' : ''}">${late ? '! ' : ''}${c.next_date ? `${relDate(c.next_date)} · ` : ''}${esc(c.next_step || 'Next step')}</span>` : ''}
        <span class="move">
          ${si > 0 ? `<button class="btn ghost sm icon" data-act="moveClient" data-id="${c.id}" data-v="-1" aria-label="Move to ${STAGES[si - 1][1]}">${I.left}</button>` : '<span></span>'}
          ${si < STAGES.length - 1 ? `<button class="btn ghost sm icon" data-act="moveClient" data-id="${c.id}" data-v="1" aria-label="Move to ${STAGES[si + 1][1]}">${I.right}</button>` : ''}
        </span></div>`; }).join('') || (k === 'lead' ? `<button class="kdrop clickable" data-act="newClient" style="background:none">${'+ Add a lead'}</button>` : '<div class="kdrop">Drop here</div>')}
    </div>`; }).join('')}
  </div>
  <div class="card">
    <div class="card-head"><h2>Invoices</h2><span class="small faint">Marking an invoice paid also adds it to Finance as income</span></div>
    <div class="table-wrap"><table><thead><tr><th>#</th><th>Client</th><th class="right">Amount</th><th class="hide-sm">Issued</th><th>Due</th><th>Status</th><th></th></tr></thead>
    <tbody>${invs.map(i => `<tr class="clickable" data-key="i${kid(i)}" data-act="editInvoice" data-id="${i.id}"><td>${esc(i.number || '—')}</td><td class="clip-cell">${esc(clientName(i.client_id))}</td><td class="right num">${money(i.amount)}</td><td class="num hide-sm">${i.issue_date ? fmt(i.issue_date) : '—'}</td><td class="num">${i.due_date ? fmt(i.due_date) : '—'}</td><td>${statusChip(i)}</td>
      <td class="right">${i.status === 'draft' ? `<button class="btn sm keep" data-act="invoiceSent" data-id="${i.id}">Mark sent</button>` : ''}${i.status === 'sent' ? `<button class="btn sm keep" data-act="invoicePaid" data-id="${i.id}">Mark paid</button>` : ''}</td></tr>`).join('')
      || `<tr><td colspan="7" class="empty center">No invoices yet.<br><button class="btn" data-act="newInvoice" style="margin-top:10px">${I.plus} Create an invoice</button></td></tr>`}</tbody></table></div>
  </div>`;
};

// Where the app and its database run, for the speed check.
const VERCEL_REGIONS = { iad1: 'Washington, D.C.', cle1: 'Cleveland', pdx1: 'Portland', sfo1: 'San Francisco', gru1: 'São Paulo', fra1: 'Frankfurt', lhr1: 'London', cdg1: 'Paris', dub1: 'Dublin', arn1: 'Stockholm', bom1: 'Mumbai', sin1: 'Singapore', hnd1: 'Tokyo', kix1: 'Osaka', icn1: 'Seoul', hkg1: 'Hong Kong', syd1: 'Sydney', cpt1: 'Cape Town', dxb1: 'Dubai' };
const DB_REGIONS = { 'us-east-1': ['N. Virginia', 'iad1'], 'us-east-2': ['Ohio', 'cle1'], 'us-west-2': ['Oregon', 'pdx1'], 'eu-central-1': ['Frankfurt', 'fra1'], 'eu-west-2': ['London', 'lhr1'], 'eu-west-1': ['Ireland', 'dub1'], 'ap-southeast-1': ['Singapore', 'sin1'], 'ap-southeast-2': ['Sydney', 'syd1'], 'ap-south-1': ['Mumbai', 'bom1'], 'ap-northeast-1': ['Tokyo', 'hnd1'], 'sa-east-1': ['São Paulo', 'gru1'] };
function speedCard() {
  const r = UI.speed;
  let body = '<p class="muted">Changes show on screen at once and save in the background. This checks how long a save takes from this device, and whether the app and its database are close together.</p>';
  if (r === 'checking') body = '<p class="muted">Checking…</p>';
  else if (r?.error) body = `<p style="color:var(--bad)">${esc(r.error)}</p>`;
  else if (r) {
    const db = DB_REGIONS[r.db_region], want = db?.[1];
    const app = !r.hosted ? 'This computer' : VERCEL_REGIONS[r.app_region] ? `${VERCEL_REGIONS[r.app_region]} (${r.app_region})` : (r.app_region || 'Unknown');
    const where = r.database === 'sqlite' ? 'A file on this computer' : db ? `${db[0]} (${r.db_region})` : (r.db_region || 'Postgres');
    const far = r.hosted && r.db_ms > 25 && r.app_region !== want;
    body = `<div class="shortcuts num">
        <span>This device to the app and back</span><b>${r.total} ms</b>
        <span>The app runs in</span><b>${esc(app)}</b>
        <span>The database is in</span><b>${esc(where)}</b>
        <span>App to database and back</span><b style="${far ? 'color:var(--bad)' : ''}">${r.db_ms} ms</b></div>
      ${far ? `<div class="banner" style="margin:0;background:var(--warn-soft)"><span><b>The app and the database are far apart.</b> Every save and load pays about ${Math.round(r.db_ms)} ms for it. In Vercel open Settings → Functions → Function Region, choose <b>${want ? `${VERCEL_REGIONS[want]} (${want})` : 'the region closest to your database'}</b>, then redeploy.</span></div>`
        : r.total > 500 ? '<p class="small muted">The app and database are close together. What remains is the distance from this device to the app, plus a short wake-up if the planner has been idle for a few minutes.</p>'
        : '<p class="small muted">This looks healthy.</p>'}`;
  }
  return `<div class="card stack" style="gap:14px"><div class="row between"><h2>Speed</h2><button class="btn sm" data-act="speedCheck" ${r === 'checking' ? 'disabled' : ''}>${r && r !== 'checking' ? 'Check again' : 'Check speed'}</button></div>${body}</div>`;
}

VIEWS.settings = () => `
  <div class="page-head"><div><h1>Settings</h1><p>${LOCAL ? 'Your planner data is stored in a SQLite database on this computer.' : 'Your planner data is stored in your own private database and protected by your password.'}</p></div>
    ${S.auth ? '<button class="btn" data-act="logout">Log out</button>' : ''}</div>
  <div class="grid g2">
    <div class="card stack" style="gap:14px">
      <h2>Profile</h2>
      <label class="field"><span class="flabel">Your name, used in the greeting</span><input type="text" value="${esc(S.settings.name)}" data-change="setting" data-auto data-k="name"></label>
      <div class="field"><span class="flabel">Year you are planning</span><div>${yearStepper()}</div><span class="small faint">Goals, vision and revenue target are kept separately for each year. It moves to the new year by itself each January.</span></div>
      <label class="field"><span class="flabel">Revenue target for ${YEAR} (₹)</span><input type="number" value="${revenueTarget() || ''}" data-change="setting" data-k="${yk('revenue_target')}"></label>
      <div class="field"><span class="flabel">Theme</span><div><div class="seg">${[['auto', 'Match system'], ['light', 'Light'], ['dark', 'Dark']].map(([k, l]) => `<button class="${(S.settings.theme || 'auto') === k ? 'on' : ''}" data-act="theme" data-v="${k}">${l}</button>`).join('')}</div></div></div>
    </div>
    <div class="card stack" style="gap:14px">
      <h2>Backup & restore</h2>
      <p class="muted">Download everything as one file, or restore from a backup. Restoring replaces all current data.</p>
      <div class="row wrap"><a class="btn" href="/api/export" download>Download backup</a>
        <label class="btn">Restore from file<input type="file" accept="application/json,.json" data-change="import" hidden></label></div>
      ${LOCAL ? '<p class="small faint">The database file itself is <code>planner/data/planner.db</code></p>' : '<p class="small faint">Moving from the version on your computer? Download a backup there, then restore it here.</p>'}
    </div>
    ${speedCard()}
    <div class="card stack">
      <div class="row between"><h2>Habits</h2><button class="btn ghost sm" data-act="newHabit">${I.plus} Add</button></div>
      <div class="list">${D().habits.map(h => `<div class="item clickable" data-key="h${kid(h)}" data-act="editHabit" data-id="${h.id}"><span class="title">${esc(h.name)}</span>${h.archived ? '<span class="chip">Archived</span>' : ''}${areaChip(h.area)}</div>`).join('') || '<div class="empty">No habits.</div>'}</div>
    </div>
    <div class="card stack">
      <div class="row between"><h2>Keyboard shortcuts</h2><button class="btn ghost sm" data-act="shortcuts">See all</button></div>
      <div class="shortcuts"><span>Search or jump anywhere</span><kbd>${MOD}K</kbd><span>Add to-dos quickly</span><kbd>N</kbd><span>New event</span><kbd>E</kbd><span>Go to a page</span><kbd>1 – 9</kbd><span>Undo</span><kbd>${MOD}Z</kbd></div>
    </div>
  </div>`;

// ================================================================ actions
const ACT = {
  closeModal: () => closeModal(),
  reload: () => location.reload(),
  speedCheck: async () => {
    UI.speed = 'checking'; render();
    try {
      await api('GET', 'status');                               // the first call may include a wake-up; time the second
      const t0 = performance.now(), r = await api('GET', 'status');
      UI.speed = { ...r, total: Math.round(performance.now() - t0) };
    } catch (e) { UI.speed = { error: e.message }; }
    render();
  },
  setYear: el => setYear(+el.dataset.v),
  planYear: el => { setYear(+el.dataset.v); go('goals'); },
  copyGoals: () => {
    const prev = D().goals.filter(g => g.year === YEAR - 1 && g.status !== 'dropped');
    for (const g of prev) {
      const krs = D().key_results.filter(k => k.goal_id === g.id);
      const ng = create('goals', { title: g.title, area: g.area, why: g.why, description: g.description, sort: g.sort, status: 'active', year: YEAR });
      for (const k of krs) create('key_results', { goal_id: ng.id, quarter: k.quarter, title: k.title, target: k.target, current: 0, unit: k.unit });
    }
    toast(`${prev.length} goal${prev.length === 1 ? '' : 's'} copied from ${YEAR - 1}`);
  },
  logout: async () => { await whenSaved(); await api('POST', 'logout'); location.reload(); },
  palette: () => openPalette(),
  more: () => openPalette('search', { quiet: true }),
  quickAddOpen: () => openPalette('add'),
  shortcuts: () => shortcutsModal(),
  pickDate: el => { const v = el.dataset.v, inp = el.closest('.field').querySelector('input'); inp.value = v === '' ? '' : v === 'w' ? addDays(mondayOf(today()), 7) : addDays(today(), +v); inp.focus(); },
  setName: () => { const el = $('[data-enter=setName]'); const v = el?.value.trim(); if (!v) return el?.focus(); setSetting('name', v); render(); toast(`Nice to meet you, ${v}`); },
  newTask: el => taskForm({ due_date: el.dataset.date || today() }),
  editTask: el => taskForm(byId('tasks', el.dataset.id)),
  delTask: el => softDelete('tasks', el.dataset.id, 'To-do'),
  snoozeTask: el => patchUndo('tasks', el.dataset.id, { due_date: addDays(today(), 1) }, 'Moved to tomorrow'),
  overdueToToday: () => {
    const od = D().tasks.filter(isOverdue).filter(x => S.view !== 'tasks' || !UI.taskArea || x.area === UI.taskArea).map(x => [x, x.due_date]); if (!od.length) return;
    for (const [x] of od) patch('tasks', x.id, { due_date: today() });
    toast(`${od.length} to-do${od.length > 1 ? 's' : ''} moved to today`, { action: 'Undo', onAction: () => { for (const [x, d] of od) patch('tasks', x.id, { due_date: d }); } });
  },
  taskFilter: el => { UI.taskFilter = el.dataset.v; render(); },
  taskArea: el => { UI.taskArea = el.dataset.v; render(); },
  newEvent: el => eventForm({ date: el.dataset.date }),
  editEvent: el => eventForm(byId('events', el.dataset.id)),
  openDay: el => dayModal(el.dataset.date),
  calMode: el => { UI.calMode = el.dataset.v; render(true); },
  calMonth: el => { UI.calMode = 'month'; UI.calDate = el.dataset.date; render(true); },
  calToday: () => { UI.calDate = today(); render(); },
  calNav: el => {
    const v = +el.dataset.v, d = fromIso(UI.calDate);
    if (UI.calMode === 'year') d.setFullYear(d.getFullYear() + v, 0, 1);
    else if (UI.calMode === 'month') d.setMonth(d.getMonth() + v, 1);
    else d.setDate(d.getDate() + 7 * v);
    UI.calDate = iso(d); render();
  },
  toggleHabit: el => {
    const hid = realId(el.dataset.id), date = el.dataset.date;
    const find = () => D().habit_logs.find(l => l.habit_id === realId(hid) && l.date === date);
    const cur = find(), done = !cur;
    if (cur) S.data.habit_logs = D().habit_logs.filter(l => l !== cur); else D().habit_logs.push({ id: -(++tmpSeq), habit_id: hid, date });
    render();
    enqueue(`habit_logs:${hid}|${date}`, () => api('POST', 'habit_logs/toggle', { habit_id: realId(hid), date, done }), (r, last) => {
      if (!last) return false;                           // tapped again since; the later answer settles it
      const loc = find();
      if (r.done) { if (loc) { loc.id = r.row.id; return false; } D().habit_logs.push(r.row); return true; }
      if (loc) { S.data.habit_logs = D().habit_logs.filter(l => l !== loc); return true; }
      return false;
    });
  },
  newHabit: () => habitForm(),
  editHabit: el => habitForm(byId('habits', el.dataset.id)),
  habitMonth: el => { const d = new Date(UI.habitYear, UI.habitMonth + +el.dataset.v, 1); UI.habitYear = d.getFullYear(); UI.habitMonth = d.getMonth(); render(); showToday(); },
  habitNow: () => { UI.habitYear = new Date().getFullYear(); UI.habitMonth = new Date().getMonth(); render(); showToday(); },
  healthSet: el => { const h = healthFor(el.dataset.date), v = +el.dataset.v; upsert('health_logs', { date: el.dataset.date, [el.dataset.k]: h[el.dataset.k] == v ? null : v }); },
  healthStep: el => { const h = healthFor(el.dataset.date); upsert('health_logs', { date: el.dataset.date, [el.dataset.k]: Math.max(0, (+h[el.dataset.k] || 0) + +el.dataset.v) }); },
  editHealth: el => {
    const d = el.dataset.date;
    openModal(() => `${modalHead('Health log', fmtLong(d))}<div class="modal-body" style="gap:0">${healthFields(d)}</div><div class="modal-foot"><span class="small faint">Saves as you go</span><button class="btn primary" data-act="closeModal">Done</button></div>`, { live: true });
  },
  newGoal: () => goalForm(),
  editGoal: el => goalForm(byId('goals', el.dataset.id)),
  goalQ: el => { UI.goalQ = +el.dataset.v; render(); },
  newKr: el => krForm({ goal_id: +el.dataset.id, quarter: UI.goalQ || 1 }),
  editKr: el => krForm(byId('key_results', el.dataset.id)),
  krStep: el => { const k = byId('key_results', el.dataset.id); patch('key_results', k.id, { current: Math.max(0, (+k.current || 0) + +el.dataset.v) }); },
  journalNav: el => { const v = +el.dataset.v; UI.journalDate = v ? addDays(UI.journalDate, v) : today(); render(); },
  journalGo: el => { UI.journalDate = el.dataset.date; render(); window.scrollTo({ top: 0, behavior: 'smooth' }); },
  newTx: () => txForm(UI.finMonth !== 'year' && S.view === 'finance' && !today().startsWith(`${UI.finYear}-${pad(UI.finMonth + 1)}`) ? { date: `${UI.finYear}-${pad(UI.finMonth + 1)}-01` } : {}),
  editTx: el => txForm(byId('transactions', el.dataset.id)),
  delTx: el => softDelete('transactions', el.dataset.id, 'Transaction'),
  finNav: el => {
    if (UI.finMonth === 'year') UI.finYear += +el.dataset.v;
    else { const d = new Date(UI.finYear, UI.finMonth + +el.dataset.v, 1); UI.finYear = d.getFullYear(); UI.finMonth = d.getMonth(); }
    render();
  },
  budgets: () => budgetsModal(),
  addBudget: el => create('budgets', { category: el.dataset.type === 'income' ? 'New income' : 'New category', type: el.dataset.type, monthly_amount: 0 }),
  delBudget: el => softDelete('budgets', el.dataset.id, 'Category'),
  newSavings: () => savingsForm(),
  editSavings: el => savingsForm(byId('savings_goals', el.dataset.id)),
  addSaving: el => {
    const s = byId('savings_goals', el.dataset.id);
    openForm({ title: `Add to ${s.name}`, saveLabel: 'Add', fields: [{ k: 'amount', label: 'Amount (₹)', type: 'number', required: true, big: true, full: true, ph: '0' }], onSave: v => patchUndo('savings_goals', s.id, { saved: (+s.saved || 0) + v.amount }, `${money(v.amount)} added to ${s.name}`) });
  },
  newClient: () => clientForm(),
  editClient: el => clientForm(byId('clients', el.dataset.id)),
  moveClient: el => { const c = byId('clients', el.dataset.id); const i = STAGES.findIndex(s => s[0] === c.stage); patch('clients', c.id, { stage: STAGES[clamp(i + +el.dataset.v, 0, STAGES.length - 1)][0] }); },
  newInvoice: () => invoiceForm(),
  editInvoice: el => invoiceForm(byId('invoices', el.dataset.id)),
  invoiceSent: el => patch('invoices', el.dataset.id, { status: 'sent' }),
  invoicePaid: el => recordInvoicePaid(byId('invoices', el.dataset.id)),
  theme: el => { setSetting('theme', el.dataset.v); applyTheme(); render(); },
  toggleTheme: () => { setSetting('theme', isDark() ? 'light' : 'dark'); applyTheme(); render(); },
};
const CHG = {
  toggleTask: el => {
    const done = el.checked, id = el.dataset.id;
    patch('tasks', id, { status: done ? 'done' : 'todo', done_at: done ? today() : null });
    if (done && S.view === 'tasks' && UI.taskFilter !== 'done' && UI.taskFilter !== 'today' && !modals.length) toast('To-do completed', { action: 'Undo', onAction: () => patch('tasks', id, { status: 'todo', done_at: null }) });
  },
  journal: el => upsert('journal', { date: el.dataset.date, [el.dataset.k]: el.value }),
  health: el => upsert('health_logs', { date: el.dataset.date, [el.dataset.k]: el.value === '' ? null : Number(el.value) }),
  setting: el => { setSetting(el.dataset.k, el.value); render(); },
  krCurrent: el => patch('key_results', el.dataset.id, { current: el.value === '' ? 0 : Number(el.value) }),
  budgetField: el => patch('budgets', el.dataset.id, { [el.dataset.k]: el.dataset.k === 'monthly_amount' ? Number(el.value || 0) : el.value }),
  finMonth: el => { UI.finMonth = el.value === 'year' ? 'year' : +el.value; render(); },
  journalDate: el => { if (el.value) { UI.journalDate = el.value; render(); } },
  import: async el => {
    const f = el.files[0]; if (!f) return;
    if (!confirm('Restore from this backup? All current planner data will be replaced.')) { el.value = ''; return; }
    try { await whenSaved(); await api('POST', 'import', JSON.parse(await f.text())); await loadAll(); pickYear(); applyTheme(); render(); toast('Backup restored'); }
    catch (e) { toast('Restore failed: ' + e.message, { kind: 'error' }); }
    el.value = '';
  },
};
const ENTER = {
  quickTask: el => {
    const text = el.value.trim(); if (!text) return;
    el.value = ''; const chips = el.parentElement.querySelector('.qa-chips'); if (chips) chips.innerHTML = '';
    quickCreate(text, el.dataset.date);
  },
  setName: () => ACT.setName(),
};
const INPUT = {
  qaPreview: el => { const chips = el.parentElement.querySelector('.qa-chips'); if (chips) chips.innerHTML = quickChips(el.value, el.dataset.date); },
};

// ================================================================ shell
function applyTheme() {
  const t = S.settings.theme || 'auto';
  if (t === 'auto') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = t;
}
function sidebar() {
  const t = today(), start = `${YEAR}-01-01`, n = daysBetween(start, `${YEAR + 1}-01-01`);
  const day = daysBetween(start, t) + 1;
  const status = day < 1 ? `${YEAR} starts in ${1 - day} day${day === 0 ? '' : 's'}` : day > n ? `${YEAR} complete` : `Day ${day} of ${n} · ${Math.round(day / n * 100)}%`;
  const od = D().tasks.filter(isOverdue).length, td = D().tasks.filter(x => x.status !== 'done' && x.due_date === t).length;
  const badge = k => k === 'tasks' && od ? `<span class="badge bad" title="${od} overdue">${od}</span>` : k === 'today' && td ? `<span class="badge" title="${td} due today">${td}</span>` : '';
  return `<div class="brand"><b>Planner</b>${yearStepper()}</div>
    <button class="search-btn" data-act="palette" aria-label="Search">${I.search}<span>Search or jump to…</span><kbd>${MOD}K</kbd></button>
    <nav class="nav" aria-label="Main">${NAV.map(([k, l, ic]) => `${k === 'settings' ? '<div class="sep"></div>' : ''}<a href="#/${k}" data-label="${l}" class="${S.view === k ? 'active' : ''} ${MOBILE_TABS.includes(k) ? '' : 'm-hide'}" ${S.view === k ? 'aria-current="page"' : ''}>${ic}<span>${l.replace(' & Health', '<span class="m-hide"> & Health</span>')}</span>${badge(k)}</a>`).join('')}
      <button class="more" data-act="more">${I.more}<span>More</span></button></nav>
    <div class="foot"><div class="small muted">${status}</div><div class="yearbar"><i style="width:${clamp(day / n, 0, 1) * 100}%"></i></div>
      <div class="row between"><span id="sync" class="sync ${S.sync}">${S.sync === 'saving' ? 'Saving…' : S.sync === 'error' ? 'Not saved' : 'All changes saved'}</span>
      <button class="btn ghost sm icon" data-act="toggleTheme" aria-label="Switch theme" data-tip="${isDark() ? 'Light theme' : 'Dark theme'}">${isDark() ? I.today : I.moon}</button></div></div>`;
}
function render(fresh = false) {
  flushAuto();   // save anything still being typed before the page changes under it
  S.logs = new Set(D().habit_logs.map(l => l.habit_id + '|' + l.date));
  saveUI();
  paint($('#sidebar'), sidebar());
  const main = $('#main');
  let html;
  try { html = (VIEWS[S.view] || VIEWS.today)(); }
  catch (e) { console.error(e); html = `<div class="card"><h2>Something went wrong showing this page</h2><p class="muted" style="margin-top:6px">${esc(e.message)}</p></div>`; }
  paint(main, html, fresh);
  if (fresh) { main.classList.remove('view-in'); void main.offsetWidth; main.classList.add('view-in'); }
  refreshModals(); growAll();
}
function showToday() {
  const wrap = $('#main .habit-grid')?.closest('.table-wrap'), cell = $('#main .habit-grid .dh.t');
  if (!wrap || wrap.scrollWidth <= wrap.clientWidth) return;
  wrap.scrollLeft = cell ? Math.max(0, cell.offsetLeft - wrap.clientWidth + cell.offsetWidth * 3) : 0;
}
function route() {
  const v = location.hash.replace(/^#\/?/, '') || 'today';
  S.view = VIEWS[v] ? v : 'today';
  document.title = `${NAV.find(n => n[0] === S.view)[1]} · Planner`;
  render(true); window.scrollTo(0, 0);
  if (S.view === 'habits') showToday();
}
function go(v) { if (S.view === v) render(); else location.hash = '#/' + v; }

// ---------------------------------------------------------------- global events
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]'); if (!el) return;
  const fn = ACT[el.dataset.act]; if (!fn) return;
  e.preventDefault(); fn(el, e);
});
const lastSaved = new Map();   // autosave fields: what was last sent, per field
let pendingAuto = null, autoTimer = null;
function saveField(src, fnName) {   // src is the element, or a snapshot of it taken while typing
  const fn = CHG[fnName]; if (!fn) return;
  if (src.dataset.auto != null) {
    const key = `${fnName}|${src.dataset.k}|${src.dataset.date}|${src.dataset.id}`;
    if (lastSaved.get(key) === src.value) return;
    lastSaved.set(key, src.value);
  }
  fn(src);
}
function flushAuto() {
  clearTimeout(autoTimer);
  const p = pendingAuto; pendingAuto = null;
  if (p) saveField(p.snap, p.fn);
}
function queueAuto(el) {
  if (pendingAuto && pendingAuto.el !== el) flushAuto();
  pendingAuto = { el, fn: el.dataset.change, snap: { dataset: { ...el.dataset }, value: el.value } };
  clearTimeout(autoTimer); autoTimer = setTimeout(flushAuto, 700);
}
document.addEventListener('change', e => {
  const el = e.target.closest?.('[data-change]'); if (!el) return;
  if (pendingAuto && pendingAuto.el === el) { pendingAuto = null; clearTimeout(autoTimer); }
  saveField(el, el.dataset.change);
});
document.addEventListener('input', e => {
  const el = e.target; if (!el.dataset) return;
  if (el.matches('textarea[data-grow]')) grow(el);
  if (el.dataset.input) INPUT[el.dataset.input]?.(el);
  if (el.dataset.auto != null && el.dataset.change) queueAuto(el);
});
document.addEventListener('keydown', e => {
  const tag = e.target.tagName, typing = /^(INPUT|TEXTAREA|SELECT)$/.test(tag) || e.target.isContentEditable;
  const mod = e.metaKey || e.ctrlKey, key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (mod && key === 'k') { e.preventDefault(); pal.el ? closePalette() : openPalette(); return; }
  if (pal.el) { if (key === 'Escape') { e.preventDefault(); closePalette(); } return; }
  if (key === 'Escape') { if (modals.length) closeModal(); else if (typing) e.target.blur(); return; }
  if (key === 'Tab' && modals.length) return trapTab(e);
  if (key === 'Enter' && mod && modals.length) { const f = modals[modals.length - 1].back.querySelector('form'); if (f) { e.preventDefault(); f.requestSubmit(); } return; }
  if (key === 'Enter' && !e.isComposing) { const el = e.target.closest?.('[data-enter]'); if (el) { e.preventDefault(); ENTER[el.dataset.enter]?.(el); } return; }
  if (mod && key === 'z' && !typing && !e.shiftKey && lastUndo) { e.preventDefault(); lastUndo(); return; }
  if (typing || mod || e.altKey || modals.length) return;
  if (key === '/') { e.preventDefault(); openPalette(); }
  else if (key === 'n') { e.preventDefault(); openPalette('add'); }
  else if (key === 'e') { e.preventDefault(); eventForm({ date: S.view === 'calendar' ? UI.calDate : today() }); }
  else if (key === 't') { if (S.view === 'calendar') ACT.calToday(); else go('today'); }
  else if (key === '?') shortcutsModal();
  else if (/^[1-9]$/.test(key)) go(NAV[+key - 1][0]);
  else if (key === 'ArrowLeft' || key === 'ArrowRight') {
    const v = key === 'ArrowLeft' ? -1 : 1, el = { dataset: { v } };
    if (S.view === 'calendar') ACT.calNav(el); else if (S.view === 'journal') ACT.journalNav(el);
    else if (S.view === 'habits') ACT.habitMonth(el); else if (S.view === 'finance') ACT.finNav(el);
  }
});

// drag and drop: to-dos and events onto days, clients between pipeline stages
let drag = null, overZone = null;
const accepts = (zone, d) => zone.dataset.drop.startsWith('date:') ? /^(tasks|events):/.test(d) : zone.dataset.drop.startsWith('stage:') ? d.startsWith('clients:') : false;
const clearOver = () => { overZone?.classList.remove('drop-over'); overZone = null; };
document.addEventListener('dragstart', e => {
  const el = e.target.closest?.('[data-drag]'); if (!el) return;
  drag = el.dataset.drag; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', drag);
  requestAnimationFrame(() => el.classList.add('dragging'));
});
document.addEventListener('dragend', () => { document.querySelectorAll('.dragging').forEach(x => x.classList.remove('dragging')); clearOver(); drag = null; });
document.addEventListener('dragover', e => {
  const z = drag && e.target.closest?.('[data-drop]');
  if (!z || !accepts(z, drag)) { clearOver(); return; }
  e.preventDefault(); e.dataTransfer.dropEffect = 'move';
  if (z !== overZone) { clearOver(); overZone = z; z.classList.add('drop-over'); }
});
document.addEventListener('drop', e => {
  const z = drag && e.target.closest?.('[data-drop]'); if (!z || !accepts(z, drag)) return;
  e.preventDefault();
  const [t, id] = drag.split(':'), i = z.dataset.drop.indexOf(':'), kind = z.dataset.drop.slice(0, i), val = z.dataset.drop.slice(i + 1);
  clearOver(); drag = null;
  const row = byId(t, id); if (!row) return;
  if (kind === 'date') { const k = t === 'tasks' ? 'due_date' : 'date'; if (row[k] !== val) patchUndo(t, id, { [k]: val }, `Moved to ${relDate(val)}`); }
  else if (kind === 'stage' && row.stage !== val) patchUndo(t, id, { stage: val }, `Moved to ${STAGES.find(s => s[0] === val)[1]}`);
});

// tooltips
const tip = $('#tip');
const hideTip = () => tip.classList.remove('show');
document.addEventListener('mouseover', e => { const el = e.target.closest?.('[data-tip]'); if (el) { tip.textContent = el.dataset.tip; tip.classList.add('show'); } else hideTip(); });
document.addEventListener('mousemove', e => {
  if (!tip.classList.contains('show')) return;
  const w = tip.offsetWidth, h = tip.offsetHeight;
  tip.style.left = clamp(e.clientX + 12, 8, window.innerWidth - w - 8) + 'px';
  tip.style.top = (e.clientY - h - 12 < 0 ? e.clientY + 18 : e.clientY - h - 12) + 'px';
});
document.addEventListener('mousedown', hideTip);
window.addEventListener('scroll', hideTip, true);

window.addEventListener('hashchange', route);
window.addEventListener('unhandledrejection', e => { if (e.reason?.status !== 401) toast(e.reason?.message || String(e.reason), { kind: 'error', ms: 5000 }); });
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => S.data.tasks && render());
// keep "today" fresh if the planner is left open overnight
let lastDay = today();
document.addEventListener('visibilitychange', () => { if (!document.hidden && today() !== lastDay && S.data.tasks) { lastDay = today(); render(); } });

(async function boot() {
  try { await loadAll(); }
  catch (e) {
    if (e.status === 401) return;   // the login screen is showing and continues from here
    const card = (title, text) => `<div class="card" style="max-width:540px"><h2>${title}</h2><p class="muted" style="margin:6px 0 14px">${text}</p><button class="btn primary" data-act="reload">Reload</button></div>`;
    $('#main').innerHTML = e.status === 503 ? card('One more setup step', esc(e.message))
      : LOCAL ? card("Can't reach the planner", "The local server isn't running. Start it by double-clicking <b>Open Planner.command</b> in the planner folder, or run <code>./start.sh</code>, then reload.")
      : card("Can't open the planner right now", esc(e.message));
    return;
  }
  pickYear(); applyTheme(); route();
})();
