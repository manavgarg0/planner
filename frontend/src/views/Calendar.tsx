import { DOW, MONTHS, addDays, daysBetween, daysInMonth, fmt, fromIso, isoWeek, iso, mondayOf, pad, today } from '../lib/dates';
import { areaColor } from '../lib/format';
import { S, UI, eventDays, eventsOn, kid, refresh, tasksOn, toggleTask } from '../lib/store';
import { dayModal } from '../dialogs';
import { eventForm, taskForm } from '../forms';
import { QuickAdd, RepeatMark } from '../ui/bits';
import { draggable, dropZone } from '../ui/dnd';
import { Icon } from '../ui/icons';

export function calNav(v: number) {
  const d = fromIso(UI.calDate);
  if (UI.calMode === 'year') d.setFullYear(d.getFullYear() + v, 0, 1);
  else if (UI.calMode === 'month') d.setMonth(d.getMonth() + v, 1);
  else d.setDate(d.getDate() + 7 * v);
  UI.calDate = iso(d); refresh();
}
export const calToday = () => { UI.calDate = today(); refresh(); };

function YearView({ y }: { y: number }) {
  const t = today();
  const marked = eventDays(`${y}-01-01`, `${y}-12-31`);
  for (const x of S.data.tasks) if (x.due_date && x.status !== 'done') marked.add(x.due_date);
  return (
    <div className="year-grid">{MONTHS.map((mn, mi) => {
      const lead = (new Date(y, mi, 1).getDay() + 6) % 7, n = daysInMonth(y, mi);
      return <div className="card mini" key={mn}>
        <h2 data-act="calMonth" data-date={`${y}-${pad(mi + 1)}-01`} onClick={() => { UI.calMode = 'month'; UI.calDate = `${y}-${pad(mi + 1)}-01`; refresh(); }}>{mn}</h2>
        <div className="mini-grid">
          {DOW.map(w => <div className="dow" key={w}>{w[0]}</div>)}
          {Array.from({ length: lead }, (_, i) => <div key={'b' + i} />)}
          {Array.from({ length: n }, (_, i) => {
            const ds = `${y}-${pad(mi + 1)}-${pad(i + 1)}`, wd = (lead + i) % 7;
            return <div key={ds} className={`d ${marked.has(ds) ? 'has' : ''} ${wd > 4 ? 'wknd' : ''} ${ds === t ? 'today-mark' : ''}`} data-act="openDay" data-date={ds} onClick={() => dayModal(ds)}>{i + 1}</div>;
          })}
        </div></div>;
    })}</div>
  );
}

function MonthView({ y, m }: { y: number; m: number }) {
  const t = today(), first = `${y}-${pad(m + 1)}-01`, start = mondayOf(first);
  const weeks = Math.ceil((daysBetween(start, first) + daysInMonth(y, m)) / 7);
  return <>
    <div className="month-grid">
      {DOW.map(w => <div className="dow" key={w}>{w}</div>)}
      {Array.from({ length: weeks * 7 }, (_, i) => {
        const ds = addDays(start, i), dd = fromIso(ds);
        const items = [
          ...eventsOn(ds).map(e => <div key={'e' + kid(e)} className="ev" {...(e.repeat ? {} : draggable('events', e.id))} style={{ borderLeftColor: areaColor(e.area) }}>{e.start_time ? <><span className="faint">{e.start_time}</span> </> : null}{e.title}</div>),
          ...tasksOn(ds).map(x => <div key={'t' + kid(x)} className={`ev task ${x.status === 'done' ? 'done' : ''}`} {...draggable('tasks', x.id)}>{x.status === 'done' ? '✓' : '○'} {x.due_time ? <><span className="faint">{x.due_time}</span> </> : null}{x.title}</div>),
        ];
        return <div key={ds} className={`cell ${dd.getMonth() !== m ? 'out' : ''} ${i % 7 > 4 ? 'wknd' : ''}`} data-act="openDay" data-date={ds} onClick={() => dayModal(ds)} {...dropZone('date', ds)}>
          <span className={`dnum ${ds === t ? 'today-mark' : ''}`}>{dd.getDate()}</span>
          {items.slice(0, 4)}
          {items.length > 4 ? <span className="small faint more">+{items.length - 4}<span className="hide-sm"> more</span></span> : null}
        </div>;
      })}
    </div>
  </>;
}

function WeekView({ start }: { start: string }) {
  const t = today();
  return (
    <div className="week-grid">{DOW.map((w, i) => {
      const ds = addDays(start, i);
      return <div key={ds} className={`week-col ${ds === t ? 'is-today' : ''}`} {...dropZone('date', ds)}>
        <div className="clickable" data-act="openDay" data-date={ds} onClick={() => dayModal(ds)}><div className="wd">{w}</div><div className="wn">{fromIso(ds).getDate()}</div></div>
        {eventsOn(ds).map(e => <div key={'e' + kid(e)} className="ev clickable" {...(e.repeat ? {} : draggable('events', e.id))} style={{ borderLeftColor: areaColor(e.area) }} data-act="editEvent" data-id={e.id} onClick={() => eventForm(e)}>{e.start_time ? <><span className="faint">{e.start_time}</span> </> : null}{e.title}<RepeatMark repeat={e.repeat} /></div>)}
        {tasksOn(ds).map(x => { const done = x.status === 'done'; return <div key={'t' + kid(x)} className={`wtask ${done ? 'done' : ''}`} {...draggable('tasks', x.id)}>
          <input type="checkbox" className={`check p${done ? 2 : (x.priority || 2)}`} data-change="toggleTask" data-id={x.id} checked={done} onChange={e => toggleTask(x.id, e.currentTarget.checked)} aria-label="Mark done" />
          <span className="clickable" data-act="editTask" data-id={x.id} onClick={() => taskForm(x)}>{x.due_time ? <><span className="faint">{x.due_time}</span> </> : null}{x.title}<RepeatMark repeat={x.repeat} /></span></div>; })}
        <QuickAdd date={ds} placeholder="Add to-do" small />
      </div>;
    })}</div>
  );
}

export function Calendar() {
  const a = UI.calDate, d = fromIso(a), y = d.getFullYear(), m = d.getMonth(), mode = UI.calMode;
  const wk = mondayOf(a);
  const title = mode === 'year' ? `${y}` : mode === 'month' ? `${MONTHS[m]} ${y}` : `${fmt(wk)} – ${fmt(addDays(wk, 6), { day: 'numeric', month: 'short', year: 'numeric' })} · Week ${isoWeek(wk)}`;
  return <>
    <div className="page-head"><div><h1>Calendar</h1><p>{title}</p></div>
      <div className="row wrap">
        <div className="seg">{(['year', 'month', 'week'] as const).map(k => <button key={k} className={mode === k ? 'on' : ''} data-act="calMode" data-v={k} onClick={() => { UI.calMode = k; refresh(); }}>{k[0].toUpperCase() + k.slice(1)}</button>)}</div>
        <div className="row" style={{ gap: 4 }}>
          <button className="btn icon" data-act="calNav" data-v="-1" aria-label="Previous" data-tip="Previous  ←" onClick={() => calNav(-1)}><Icon name="left" /></button>
          <button className="btn" data-act="calToday" onClick={calToday}>Today</button>
          <button className="btn icon" data-act="calNav" data-v="1" aria-label="Next" data-tip="Next  →" onClick={() => calNav(1)}><Icon name="right" /></button>
        </div>
        <button className="btn primary" data-act="newEvent" data-date={mode === 'year' ? today() : a} onClick={() => eventForm({ date: mode === 'year' ? today() : a })}><Icon name="plus" /> Event</button>
      </div></div>
    {mode === 'year' ? <YearView y={y} /> : mode === 'month' ? <MonthView y={y} m={m} /> : <WeekView start={wk} />}
  </>;
}
