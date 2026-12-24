import type { ReactNode } from 'react';
import { addDays, fmtDay, relDate, today } from '../lib/dates';
import { AREAS, areaColor } from '../lib/format';
import { S, UI, isOverdue, kid, overdueToToday, refresh, taskSort } from '../lib/store';
import type { Task } from '../lib/types';
import { QuickAdd, TaskRow } from '../ui/bits';

const FILTERS: [string, string][] = [['today', 'Today'], ['upcoming', 'Next 14 days'], ['overdue', 'Overdue'], ['inbox', 'No date'], ['all', 'All open'], ['done', 'Done']];
const EMPTY: Record<string, string> = { today: 'Nothing due today.', upcoming: 'Nothing planned for the next two weeks.', overdue: 'Nothing overdue. Nice.', inbox: 'No undated to-dos.', all: 'No open to-dos.', done: 'Nothing completed yet.' };
interface Group { label: string; rows: Task[]; cls?: string; extra?: ReactNode }

export function Tasks() {
  const t = today(), all = S.data.tasks, f = UI.taskFilter;
  const list = all.filter(x => !UI.taskArea || x.area === UI.taskArea);
  const open = list.filter(x => x.status !== 'done');
  const overdue = open.filter(isOverdue).sort(taskSort);
  const groups: Group[] = [];
  const byDate = (arr: Task[]) => {
    const m = new Map<string, Task[]>();
    for (const x of [...arr].sort((a, b) => a.due_date!.localeCompare(b.due_date!) || taskSort(a, b))) { if (!m.has(x.due_date!)) m.set(x.due_date!, []); m.get(x.due_date!)!.push(x); }
    for (const [d, rows] of m) groups.push({ label: relDate(d) === fmtDay(d) ? fmtDay(d) : `${relDate(d)} · ${fmtDay(d)}`, rows });
  };
  const overdueGroup = () => groups.push({ label: 'Overdue', rows: overdue, cls: 'bad', extra: <button className="btn ghost sm" data-act="overdueToToday" onClick={overdueToToday}>Move all to today</button> });
  if (f === 'today') { if (overdue.length) overdueGroup(); groups.push({ label: 'Today', rows: list.filter(x => x.due_date === t).sort(taskSort) }); }
  else if (f === 'upcoming') byDate(open.filter(x => x.due_date && x.due_date > t && x.due_date <= addDays(t, 14)));
  else if (f === 'overdue') { if (overdue.length) overdueGroup(); }
  else if (f === 'inbox') groups.push({ label: 'No date', rows: open.filter(x => !x.due_date).sort(taskSort) });
  else if (f === 'all') {
    if (overdue.length) overdueGroup();
    byDate(open.filter(x => x.due_date && x.due_date >= t));
    const nd = open.filter(x => !x.due_date); if (nd.length) groups.push({ label: 'No date', rows: nd.sort(taskSort) });
  } else groups.push({ label: 'Completed', rows: list.filter(x => x.status === 'done').sort((a, b) => (b.done_at || '').localeCompare(a.done_at || '') || b.id - a.id).slice(0, 300) });

  const counts: Record<string, number> = {
    today: open.filter(x => x.due_date === t).length + overdue.length,
    upcoming: open.filter(x => x.due_date && x.due_date > t && x.due_date <= addDays(t, 14)).length,
    overdue: overdue.length, inbox: open.filter(x => !x.due_date).length, all: open.length,
    done: list.filter(x => x.status === 'done').length,
  };
  const total = groups.reduce((n, g) => n + g.rows.length, 0);
  return <>
    <div className="page-head"><div><h1>To-dos</h1><p>{all.filter(x => x.status !== 'done').length} open · {all.filter(x => x.status === 'done').length} completed</p></div></div>
    <div className="mb">
      <QuickAdd date={f === 'inbox' ? '' : t} placeholder="Add a to-do…  e.g. “Send proposal friday ! #business”" />
      <div className="qa-help">Press Enter to add. Understands dates (tomorrow, friday, 12 jan, next week), <b>!</b> for high priority and <b>#area</b>.</div>
    </div>
    <div className="row wrap between" style={{ marginBottom: 12 }}>
      <div className="seg">{FILTERS.map(([k, l]) =>
        <button key={k} className={f === k ? 'on' : ''} data-act="taskFilter" data-v={k} onClick={() => { UI.taskFilter = k; refresh(); }}>{l} <span className={k === 'overdue' && counts[k] ? '' : 'faint'} style={k === 'overdue' && counts[k] ? { color: 'var(--bad)' } : undefined}>{counts[k]}</span></button>)}</div>
    </div>
    <div className="row wrap" style={{ marginBottom: 12, gap: 6 }}>
      <button className={`chip ${!UI.taskArea ? 'on' : ''}`} data-act="taskArea" data-v="" onClick={() => { UI.taskArea = ''; refresh(); }}>All areas</button>
      {AREAS.map(a => <button key={a} className={`chip ${UI.taskArea === a ? 'on' : ''}`} data-act="taskArea" data-v={a} onClick={() => { UI.taskArea = a; refresh(); }}><span className="dot" style={{ background: areaColor(a) }} />{a}</button>)}
    </div>
    <div className="card"><div className="list">
      {total ? groups.map(g => g.rows.length || g.label === 'Today' ? [
        <div key={'h' + g.label} className={`group-label ${g.cls || ''}`}><span>{g.label} · {g.rows.length}</span>{g.extra}</div>,
        ...(g.rows.length ? g.rows.map(x => <TaskRow key={kid(x)} t={x} showDate={['Overdue', 'Completed'].includes(g.label)} />) : [<div key={'e' + g.label} className="empty">Nothing due today.</div>]),
      ] : null) : <div className="empty center">{EMPTY[f]}</div>}
    </div></div>
  </>;
}
