import type { ReactNode } from 'react';
import { addDays, fmtDay, relDate, today } from '../lib/dates';
import { AREAS } from '../lib/format';
import { S, UI, isOverdue, kid, overdueToToday, refresh, taskSort } from '../lib/store';
import type { Task } from '../lib/types';
import { QuickAdd, TaskRow } from '../ui/bits';

const FILTERS: [string, string][] = [['today', 'Today'], ['upcoming', 'Upcoming'], ['inbox', 'No date'], ['all', 'All'], ['done', 'Done']];
const EMPTY: Record<string, string> = { today: 'Nothing due today.', upcoming: 'Nothing planned for the next two weeks.', inbox: 'No undated to-dos.', all: 'No open to-dos.', done: 'Nothing completed yet.' };
/** `sortable` groups hold open to-dos in an order you can change by dragging. */
interface Group { label: string; rows: Task[]; cls?: string; extra?: ReactNode; sortable?: boolean; showDate?: boolean }

export function Tasks() {
  const t = today(), f = UI.taskFilter;
  const list = S.data.tasks.filter(x => !UI.taskArea || x.area === UI.taskArea);
  const open = list.filter(x => x.status !== 'done');
  const overdue = open.filter(isOverdue).sort(taskSort);
  const groups: Group[] = [];
  const byDate = (arr: Task[]) => {
    const m = new Map<string, Task[]>();
    for (const x of [...arr].sort((a, b) => a.due_date!.localeCompare(b.due_date!) || taskSort(a, b))) { if (!m.has(x.due_date!)) m.set(x.due_date!, []); m.get(x.due_date!)!.push(x); }
    for (const [d, rows] of m) groups.push({ label: relDate(d) === fmtDay(d) ? fmtDay(d) : `${relDate(d)} · ${fmtDay(d)}`, rows, sortable: true });
  };
  const overdueGroup = () => { if (overdue.length) groups.push({ label: 'Overdue', rows: overdue, cls: 'bad', sortable: true, showDate: true, extra: <button className="btn ghost sm" data-act="overdueToToday" onClick={overdueToToday}>Move all to today</button> }); };
  const noDate = () => { const rows = open.filter(x => !x.due_date).sort(taskSort); if (rows.length || f === 'inbox') groups.push({ label: 'No date', rows, sortable: true }); };
  if (f === 'today') { overdueGroup(); groups.push({ label: 'Today', rows: list.filter(x => x.due_date === t).sort(taskSort), sortable: true }); }
  else if (f === 'upcoming') byDate(open.filter(x => x.due_date && x.due_date > t && x.due_date <= addDays(t, 14)));
  else if (f === 'inbox') noDate();
  else if (f === 'all') { overdueGroup(); byDate(open.filter(x => x.due_date && x.due_date >= t)); noDate(); }
  else groups.push({ label: 'Completed', showDate: true, rows: list.filter(x => x.status === 'done').sort((a, b) => (b.done_at || '').localeCompare(a.done_at || '') || b.id - a.id).slice(0, 300) });

  const counts: Record<string, number> = {
    today: open.filter(x => x.due_date === t).length + overdue.length,
    upcoming: open.filter(x => x.due_date && x.due_date > t && x.due_date <= addDays(t, 14)).length,
    inbox: open.filter(x => !x.due_date).length, all: open.length,
  };
  const total = groups.reduce((n, g) => n + g.rows.length, 0);
  return <>
    <div className="page-head"><h1>To-dos</h1>
      <select data-change="taskArea" aria-label="Area" value={UI.taskArea} onChange={e => { UI.taskArea = e.currentTarget.value; refresh(); }}>
        <option value="">All areas</option>{AREAS.map(a => <option key={a} value={a}>{a}</option>)}</select></div>
    <div className="mb"><QuickAdd date={f === 'inbox' ? '' : t} placeholder="Add a to-do…  e.g. “Send proposal friday 3pm ! #business”" /></div>
    <div className="seg fill mb">{FILTERS.map(([k, l]) =>
      <button key={k} className={f === k ? 'on' : ''} data-act="taskFilter" data-v={k} onClick={() => { UI.taskFilter = k; refresh(); }}>{l}{counts[k] ? <span className={`cnt ${k === 'today' && overdue.length ? 'late' : ''}`}>{counts[k]}</span> : null}</button>)}</div>
    <div className="card"><div className="list">
      {total ? groups.map(g => {
        if (!g.rows.length && g.label !== 'Today') return null;
        const order = g.sortable ? g.rows.filter(r => r.status !== 'done') : undefined;
        return [
          <div key={'h' + g.label} className={`group-label ${g.cls || ''}`}><span>{g.label} · {g.rows.length}</span>{g.extra}</div>,
          ...(g.rows.length ? g.rows.map(x => <TaskRow key={kid(x)} t={x} showDate={!!g.showDate} list={order} />) : [<div key={'e' + g.label} className="empty">Nothing due today.</div>]),
        ];
      }) : <div className="empty center">{EMPTY[f]}</div>}
    </div></div>
  </>;
}
