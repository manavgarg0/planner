import { Component, Fragment, useEffect, useRef, useSyncExternalStore } from 'react';
import type { ReactNode } from 'react';
import { daysBetween, today } from './lib/dates';
import { LOCAL, MOD, clamp, plural } from './lib/format';
import { S, UI, YEAR, alwaysDark, applyTheme, flushDeletes, getVersion, go, hasUnsaved, isDark, isOverdue, readHash, refresh, reloadIfBroken, setTheme, subscribe } from './lib/store';
import { undoLast } from './lib/toast';
import type { ViewName } from './lib/types';
import { shortcutsModal } from './dialogs';
import { eventForm } from './forms';
import { Toasts, YearStepper } from './ui/bits';
import { Icon } from './ui/icons';
import { Login } from './ui/login';
import { ModalHost, closeModal, modalCount, trapTab } from './ui/modal';
import { NAV, PaletteHost, closePalette, openPalette, paletteOpen } from './ui/palette';
import { Business } from './views/Business';
import { Calendar, calNav, calToday } from './views/Calendar';
import { Finance, finNav } from './views/Finance';
import { Goals } from './views/Goals';
import { Habits, habitsNav } from './views/Habits';
import { Journal, journalNav } from './views/Journal';
import { Settings } from './views/Settings';
import { Tasks } from './views/Tasks';
import { Today } from './views/Today';

const VIEWS: Record<ViewName, () => ReactNode> = { today: Today, calendar: Calendar, tasks: Tasks, goals: Goals, habits: Habits, journal: Journal, finance: Finance, business: Business, settings: Settings };
const MOBILE_TABS: ViewName[] = ['today', 'calendar', 'tasks', 'habits'];   // the rest are behind "More" on a phone

/** If one page fails to draw, say so there and keep the rest of the planner usable. */
class Boundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  render() {
    if (!this.state.error) return this.props.children;
    return <div className="card"><h2>Something went wrong showing this page</h2><p className="muted" style={{ marginTop: 6 }}>{this.state.error.message}</p></div>;
  }
}

function Sidebar() {
  const t = today(), start = `${YEAR}-01-01`, n = daysBetween(start, `${YEAR + 1}-01-01`), day = daysBetween(start, t) + 1;
  const status = day < 1 ? `${YEAR} starts in ${1 - day} ${plural(1 - day, 'day')}` : day > n ? `${YEAR} complete` : `Day ${day} of ${n} · ${Math.round(day / n * 100)}%`;
  const overdue = S.data.tasks.filter(isOverdue).length, dueToday = S.data.tasks.filter(x => x.status !== 'done' && x.due_date === t).length;
  const dark = isDark();
  return <>
    <div className="brand"><b>Planner</b><YearStepper /></div>
    <button className="search-btn" data-act="palette" aria-label="Search" onClick={() => openPalette()}><Icon name="search" /><span>Search or jump to…</span><kbd>{MOD}K</kbd></button>
    <nav className="nav" aria-label="Main">
      {NAV.map(([k, l, ic]) => <Fragment key={k}>
        {k === 'settings' ? <div className="sep" /> : null}
        <a href={`#/${k}`} data-label={l} className={`${S.view === k ? 'active' : ''} ${MOBILE_TABS.includes(k) ? '' : 'm-hide'}`} aria-current={S.view === k ? 'page' : undefined}>
          <Icon name={ic} /><span>{k === 'habits' ? <>Habits<span className="m-hide"> & Health</span></> : l}</span>
          {k === 'tasks' && overdue ? <span className="badge bad" title={`${overdue} overdue`}>{overdue}</span> : k === 'today' && dueToday ? <span className="badge" title={`${dueToday} due today`}>{dueToday}</span> : null}
        </a></Fragment>)}
      <button className="more" data-act="more" onClick={() => openPalette('search', { quiet: true })}><Icon name="more" /><span>More</span></button>
    </nav>
    <div className="foot">
      <div className="small muted">{status}</div>
      <div className="yearbar"><i style={{ width: `${clamp(day / n, 0, 1) * 100}%` }} /></div>
      <div className="row between">
        <span id="sync" className={`sync ${S.sync}`}>{S.sync === 'saving' ? 'Saving…' : S.sync === 'error' ? 'Not saved' : 'All changes saved'}</span>
        {alwaysDark() ? null : <button className="btn ghost sm icon" data-act="toggleTheme" aria-label="Switch theme" data-tip={dark ? 'Light theme' : 'Dark theme'} onClick={() => setTheme(dark ? 'light' : 'dark')}><Icon name={dark ? 'today' : 'moon'} /></button>}
      </div>
    </div>
  </>;
}

function BootProblem() {
  const e = S.bootError;
  const [title, text] = e?.status === 503 ? ['One more setup step', e.message]
    : LOCAL ? ["Can't reach the planner", "The local server isn't running. Start it with python3 backend/server.py in the planner folder, then reload."]
      : ["Can't open the planner right now", e?.message || ''];
  return <div className="card" style={{ maxWidth: 540 }}><h2>{title}</h2><p className="muted" style={{ margin: '6px 0 14px' }}>{text}</p><button className="btn primary" data-act="reload" onClick={() => location.reload()}>Reload</button></div>;
}

/** Keyboard shortcuts, page-leave handling and tooltips: things that listen to the whole window. */
function useWindowEvents(tip: React.RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    const onHash = () => { readHash(); refresh(); window.scrollTo(0, 0); };
    const onKey = (e: KeyboardEvent) => {
      if (S.phase !== 'ready') return;
      const el = e.target as HTMLElement;
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable;
      const mod = e.metaKey || e.ctrlKey, key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      if (mod && key === 'k') { e.preventDefault(); if (paletteOpen()) closePalette(); else openPalette(); return; }
      if (paletteOpen()) { if (key === 'Escape') { e.preventDefault(); closePalette(); } return; }
      if (key === 'Escape') { if (modalCount()) closeModal(); else if (typing) el.blur(); return; }
      if (key === 'Tab' && modalCount()) return trapTab(e);
      if (key === 'Enter' && mod && modalCount()) {
        const forms = document.querySelectorAll<HTMLFormElement>('.modal-back.in form'), f = forms[forms.length - 1];
        if (f) { e.preventDefault(); f.requestSubmit(); }
        return;
      }
      if (mod && key === 'z' && !typing && !e.shiftKey) { if (undoLast()) e.preventDefault(); return; }
      if (typing || mod || e.altKey || modalCount()) return;
      if (key === '/') { e.preventDefault(); openPalette(); }
      else if (key === 'n') { e.preventDefault(); openPalette('add'); }
      else if (key === 'e') { e.preventDefault(); eventForm({ date: S.view === 'calendar' ? UI.calDate : today() }); }
      else if (key === 't') { if (S.view === 'calendar') calToday(); else go('today'); }
      else if (key === '?') shortcutsModal();
      else if (/^[1-9]$/.test(key)) go(NAV[+key - 1][0]);
      else if (key === 'ArrowLeft' || key === 'ArrowRight') {
        const v = key === 'ArrowLeft' ? -1 : 1;
        if (S.view === 'calendar') calNav(v); else if (S.view === 'journal') journalNav(v);
        else if (S.view === 'habits') habitsNav(v); else if (S.view === 'finance') finNav(v);
      }
    };
    const onLeave = (e: BeforeUnloadEvent) => { if (hasUnsaved()) { e.preventDefault(); e.returnValue = ''; } };
    let lastDay = today();   // keep "today" fresh if the planner is left open overnight
    const onVisible = () => { if (!document.hidden && today() !== lastDay) { lastDay = today(); refresh(); } };
    const scheme = matchMedia('(prefers-color-scheme: dark)');
    const onScheme = () => { applyTheme(); refresh(); };   // the system switched between light and dark

    const box = tip.current!;
    const hideTip = () => box.classList.remove('show');
    const onOver = (e: MouseEvent) => {
      const el = (e.target as Element).closest?.<HTMLElement>('[data-tip]');
      if (el) { box.textContent = el.dataset.tip || ''; box.classList.add('show'); } else hideTip();
    };
    const onMove = (e: MouseEvent) => {
      if (!box.classList.contains('show')) return;
      const w = box.offsetWidth, h = box.offsetHeight;
      box.style.left = clamp(e.clientX + 12, 8, window.innerWidth - w - 8) + 'px';
      box.style.top = (e.clientY - h - 12 < 0 ? e.clientY + 18 : e.clientY - h - 12) + 'px';
    };

    window.addEventListener('hashchange', onHash);
    document.addEventListener('keydown', onKey);
    window.addEventListener('pagehide', flushDeletes);
    window.addEventListener('beforeunload', onLeave);
    window.addEventListener('online', reloadIfBroken);
    document.addEventListener('visibilitychange', onVisible);
    scheme.addEventListener('change', onScheme);
    document.addEventListener('mouseover', onOver);
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mousedown', hideTip);
    window.addEventListener('scroll', hideTip, true);
    return () => {
      window.removeEventListener('hashchange', onHash);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('pagehide', flushDeletes);
      window.removeEventListener('beforeunload', onLeave);
      window.removeEventListener('online', reloadIfBroken);
      document.removeEventListener('visibilitychange', onVisible);
      scheme.removeEventListener('change', onScheme);
      document.removeEventListener('mouseover', onOver);
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mousedown', hideTip);
      window.removeEventListener('scroll', hideTip, true);
    };
  }, [tip]);
}

export function App() {
  useSyncExternalStore(subscribe, getVersion);   // redraw whenever the store says something changed
  const tip = useRef<HTMLDivElement>(null);
  useWindowEvents(tip);
  const view = S.view, label = NAV.find(n => n[0] === view)![1];
  useEffect(() => { document.title = `${label} · Planner`; }, [label]);

  const loaded = !!S.data.tasks;
  const View = VIEWS[view];
  // Changing page (or calendar mode) remounts <main>, which replays the entrance animation.
  const mainKey = view + (view === 'calendar' ? UI.calMode : '');
  return <>
    <a className="skip" href="#main">Skip to content</a>
    {loaded
      ? <div className="app">
        <aside className="sidebar" id="sidebar"><Sidebar /></aside>
        <main id="main" tabIndex={-1} className="view-in" key={mainKey}><Boundary><View /></Boundary></main>
      </div>
      : S.phase === 'login' ? null
        : <div className="app"><aside className="sidebar" id="sidebar" />
          <main id="main">{S.phase === 'error' ? <BootProblem /> : <div className="skeleton"><div /><div /><div /></div>}</main></div>}
    {loaded ? <><ModalHost /><PaletteHost /></> : null}
    <Toasts />
    <div id="tip" role="tooltip" ref={tip} />
    {S.phase === 'login' ? <Login /> : null}
  </>;
}
