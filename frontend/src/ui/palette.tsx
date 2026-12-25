// ⌘K: search everything, jump to a page, run an action. Opened with "N" it adds to-dos one after another.
import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { fmt, relDate, today } from '../lib/dates';
import { money } from '../lib/format';
import { parseQuick } from '../lib/quickAdd';
import { S, UI, YEAR, go, isDark, quickCreate, refresh, setTheme, setYear, taskSort } from '../lib/store';
import { toast } from '../lib/toast';
import type { Task, ViewName } from '../lib/types';
import { healthModal, shortcutsModal } from '../dialogs';
import { clientForm, eventForm, goalForm, habitForm, invoiceForm, taskForm, txForm } from '../forms';
import { QuickChips } from './bits';
import { Icon } from './icons';
import type { IconName } from './icons';

export const MOBILE_TABS: ViewName[] = ['today', 'calendar', 'tasks', 'habits'];   // the rest are behind "More" on a phone
export const NAV: [ViewName, string, IconName][] = [
  ['today', 'Today', 'today'], ['calendar', 'Calendar', 'calendar'], ['tasks', 'To-dos', 'tasks'],
  ['goals', 'Goals', 'goals'], ['habits', 'Habits & Health', 'habits'], ['journal', 'Journal', 'journal'],
  ['finance', 'Finance', 'finance'], ['business', 'Business', 'business'], ['settings', 'Settings', 'settings'],
];

type Mode = 'search' | 'add';
let open: null | { id: number; mode: Mode; quiet: boolean } = null;
let seq = 0;
export function openPalette(mode: Mode = 'search', { quiet = false } = {}) { open = { id: ++seq, mode, quiet }; refresh(); }
export function closePalette() { if (open) { open = null; refresh(); } }
export const paletteOpen = () => !!open;
export function PaletteHost() { return open ? <Palette key={open.id} mode={open.mode} quiet={open.quiet} /> : null; }

interface Item { group: string; label: string; icon: IconName; sub?: string; hint?: string; chips?: ReactNode; run: () => void }

type Action = [string, IconName, () => void, string?];
/** Everything you can add that is not a to-do. */
const adders = (): Action[] => [
  ['New event', 'calendar', () => eventForm({ date: today() }), 'E'], ['New transaction', 'finance', () => txForm()],
  ["Log today's health", 'habits', () => healthModal(today())],
  ['New client or lead', 'business', () => clientForm()], ['New invoice', 'business', () => invoiceForm()],
  ['New goal', 'goals', () => goalForm()], ['New habit', 'habits', () => habitForm()],
];
/** `more` is the phone's "More" tab: the pages that are not already in the bar, then the actions. */
function searchItems(q: string, more: boolean): Item[] {
  const ql = q.trim().toLowerCase(), m = (s: unknown) => String(s || '').toLowerCase().includes(ql), out: Item[] = [];
  const actions: Action[] = [
    ['Add to-dos', 'tasks', () => openPalette('add'), 'N'], ...adders(),
    [isDark() ? 'Switch to light theme' : 'Switch to dark theme', 'moon', () => setTheme(isDark() ? 'light' : 'dark')],
    ['Change the look', 'settings', () => go('settings')],
    ['Keyboard shortcuts', 'keyboard', () => shortcutsModal(), '?'],
    [`Plan ${YEAR + 1}`, 'goals', () => { setYear(YEAR + 1); go('goals'); }],
    [`Look back at ${YEAR - 1}`, 'goals', () => { setYear(YEAR - 1); go('goals'); }],
  ];
  const acts = actions.filter(a => !ql || m(a[0])).map(([label, icon, run, hint]): Item => ({ group: 'Actions', label, icon, run, hint }));
  const pages = NAV.filter(n => ql || !more || !MOBILE_TABS.includes(n[0]))
    .map(([k, l, ic]): Item => ({ group: 'Go to', label: l, icon: ic, hint: String(NAV.findIndex(n => n[0] === k) + 1), run: () => go(k) })).filter(x => !ql || m(x.label));
  out.push(...(more ? [...pages, ...acts] : [...acts, ...pages]));
  if (!ql) return out;
  [...S.data.tasks].filter(t => m(t.title) || m(t.notes)).sort(taskSort).slice(0, 7)
    .forEach(t => out.push({ group: 'To-dos', label: t.title, icon: 'tasks', sub: t.status === 'done' ? 'Done' : t.due_date ? relDate(t.due_date) : 'No date', run: () => taskForm(t) }));
  S.data.events.filter(e => m(e.title) || m(e.notes)).slice(0, 5).forEach(e => out.push({ group: 'Events', label: e.title, icon: 'calendar', sub: fmt(e.date, { day: 'numeric', month: 'short', year: 'numeric' }), run: () => eventForm(e) }));
  S.data.goals.filter(g => m(g.title) || m(g.why)).slice(0, 4).forEach(g => out.push({ group: 'Goals', label: g.title, icon: 'goals', sub: `${g.area} · ${g.year || YEAR}`, run: () => goalForm(g) }));
  S.data.clients.filter(c => m(c.name) || m(c.company)).slice(0, 4).forEach(c => out.push({ group: 'Clients', label: c.name, icon: 'business', sub: c.company || '', run: () => clientForm(c) }));
  S.data.journal.filter(j => m(j.highlight) || m(j.notes) || m(j.gratitude)).slice(-4).reverse().forEach(j => out.push({ group: 'Journal', label: j.highlight || j.notes || j.gratitude || '', icon: 'journal', sub: fmt(j.date), run: () => { UI.journalDate = j.date; go('journal'); } }));
  S.data.transactions.filter(x => m(x.description) || m(x.category)).slice(-4).reverse().forEach(x => out.push({ group: 'Transactions', label: x.description || x.category || '', icon: 'finance', sub: `${money(x.amount)} · ${fmt(x.date)}`, run: () => txForm(x) }));
  out.push({ group: 'Create', label: `Add to-do “${parseQuick(q).title || q.trim()}”`, icon: 'plus', chips: <QuickChips text={q} defDate={today()} />, run: () => { if (quickCreate(q, today())) toast('To-do added'); } });
  return out;
}

function Palette({ mode, quiet }: { mode: Mode; quiet: boolean }) {
  const input = useRef<HTMLInputElement>(null), list = useRef<HTMLDivElement>(null);
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(mode === 'add' ? -1 : 0);   // adding: Enter on an empty box does nothing
  const [added, setAdded] = useState<Task[]>([]);
  // Adding: what you type becomes a to-do. With nothing typed, the other things you can add are one tap away.
  const typed = !!q.trim(), others = mode === 'add' && !typed;
  const items: Item[] = mode !== 'add' ? searchItems(q, quiet)
    : typed ? [{ group: 'Press Enter to add', label: parseQuick(q).title || q, icon: 'plus', chips: <QuickChips text={q} defDate={today()} />, run: () => { const r = quickCreate(q, today()); if (r) setAdded(a => [r, ...a]); } }]
      : adders().map(([label, icon, run]): Item => ({ group: 'Or add', label, icon, run: () => { closePalette(); run(); } }));
  const idx = others && sel < 0 ? -1 : Math.min(Math.max(sel, 0), Math.max(0, items.length - 1));
  useEffect(() => {   // on a phone, "More" shows the list without raising the keyboard
    if (!(quiet && matchMedia('(hover: none)').matches)) input.current?.focus();
  }, [quiet]);
  useEffect(() => { list.current?.querySelector('.pal-item.sel')?.scrollIntoView({ block: 'nearest' }); }, [idx, q]);
  const run = (i: number) => {
    const it = items[i]; if (!it) return;
    if (others) it.run();
    else if (mode === 'add') { it.run(); input.current!.value = ''; setQ(''); setSel(-1); input.current!.focus(); }
    else { closePalette(); it.run(); }
  };
  let group = '';
  return (
    <div className="pal-back" onMouseDown={e => { if (e.target === e.currentTarget) closePalette(); }}>
      <div className="pal" role="dialog" aria-label={mode === 'add' ? 'Quick add' : 'Search'}>
        <div className="pal-input"><Icon name={mode === 'add' ? 'plus' : 'search'} />
          <input ref={input} type="text" placeholder={mode === 'add' ? 'Add a to-do…  “Call Priya tomorrow 5pm !”' : 'Search or jump to…'} autoComplete="off" spellCheck={false} aria-label={mode === 'add' ? 'New to-do' : 'Search'}
            onInput={e => { setQ(e.currentTarget.value); setSel(mode === 'add' && !e.currentTarget.value.trim() ? -1 : 0); }}
            onKeyDown={e => {
              if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const n = items.length; if (n) setSel(idx < 0 ? (e.key === 'ArrowDown' ? 0 : n - 1) : (idx + (e.key === 'ArrowDown' ? 1 : n - 1)) % n); }
              else if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); run(idx); }
            }} />
          <kbd>esc</kbd></div>
        <div className="pal-list" role="listbox" ref={list}>
          {mode === 'add' ? added.map(t => <div className="pal-added" key={t._key || t.id}><Icon name="check" /><span className="grow clip">{t.title}</span><span className="chip">{t.due_date ? relDate(t.due_date) : 'No date'}</span></div>) : null}
          {items.map((it, i) => {
            const head = it.group !== group ? <div className="pal-group" key={'g' + it.group}>{group = it.group}</div> : null;
            return [head, <div key={i} className={`pal-item ${i === idx ? 'sel' : ''}`} data-i={i} role="option" aria-selected={i === idx} onClick={() => run(i)} onMouseMove={() => { if (i !== idx) setSel(i); }}>
              <Icon name={it.icon} /><span className="grow clip">{it.label}</span>{it.chips}{it.sub ? <span className="sub">{it.sub}</span> : null}{it.hint ? <kbd>{it.hint}</kbd> : null}</div>];
          })}
          {mode === 'search' && !items.length ? <div className="pal-note">No matches.</div> : null}
        </div>
        <div className="pal-foot">{mode === 'add'
          ? <><span><kbd>↵</kbd> add and keep going</span><span><kbd>esc</kbd> done</span></>
          : <><span><kbd>↑</kbd> <kbd>↓</kbd> move</span><span><kbd>↵</kbd> open</span><span><kbd>esc</kbd> close</span></>}</div>
      </div>
    </div>
  );
}
