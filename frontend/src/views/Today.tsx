import { useRef } from 'react';
import { addDays, daysBetween, fmtLong, monthRange, relDate, today } from '../lib/dates';
import { money, numFmt, plural } from '../lib/format';
import { S, UI, YEAR, clientName, eventsOn, go, healthFor, invoiceOverdue, isOverdue, journalFor, kid, overdueToToday, refresh, setSetting, setYear, taskSort, tasksOn, txBetween } from '../lib/store';
import { toast } from '../lib/toast';
import type { PlanEvent } from '../lib/types';
import { clientForm, eventForm, invoiceForm } from '../forms';
import { EventRow, HabitChips, HealthFields, JournalFields, QuickAdd, TaskRow } from '../ui/bits';
import { Icon } from '../ui/icons';

function Welcome() {
  const input = useRef<HTMLInputElement>(null);
  const save = () => { const v = input.current?.value.trim(); if (!v) return input.current?.focus(); setSetting('name', v); toast(`Nice to meet you, ${v}`); };
  return (
    <div className="banner"><span><b>Welcome to your planner.</b> What should it call you?</span>
      <span className="row"><input ref={input} type="text" placeholder="Your first name" data-enter="setName" aria-label="Your first name" style={{ width: 180 }} onKeyDown={e => { if (e.key === 'Enter') save(); }} />
        <button className="btn sm primary" data-act="setName" onClick={save}>Save</button></span></div>
  );
}

/** A reminder about the year ahead. Once dismissed it stays away. */
function YearBanner() {
  const t = today(), curY = new Date().getFullYear();
  const hide = (key: string) => <button className="btn ghost sm icon" data-act="hideBanner" aria-label="Dismiss" onClick={() => setSetting(key, '1')}><Icon name="x" /></button>;
  const daysTo = daysBetween(t, `${YEAR}-01-01`), toNext = daysBetween(t, `${curY + 1}-01-01`);
  if (daysTo > 0) {
    const key = `seen:starts:${YEAR}`;
    return S.settings[key] ? null : <div className="banner"><span><b>{YEAR} starts in {daysTo} {plural(daysTo, 'day')}.</b> Set your goals, habits and budget so you start on day one.</span>
      <span className="row"><a className="btn sm" href="#/goals">Plan my goals</a>{hide(key)}</span></div>;
  }
  if (YEAR < curY) return <div className="banner"><span>Goals are showing <b>{YEAR}</b>.</span><button className="btn sm" data-act="setYear" data-v={curY} onClick={() => setYear(curY)}>Back to {curY}</button></div>;
  if (YEAR === curY && new Date().getMonth() === 11) {
    const key = `seen:plan:${curY + 1}`;
    return S.settings[key] ? null : <div className="banner"><span><b>{curY + 1} is {toNext} {plural(toNext, 'day')} away.</b> Set next year's goals before it starts.</span>
      <span className="row"><button className="btn sm" data-act="planYear" data-v={curY + 1} onClick={() => { setYear(curY + 1); go('goals'); }}>Plan {curY + 1}</button>{hide(key)}</span></div>;
  }
  return null;
}

/** Journal and health for today, folded away until you want them. The closed card says what is already logged. */
function CheckIn({ date }: { date: string }) {
  const open = UI.checkin === 'open';
  const h = healthFor(date), j = journalFor(date);
  const logged = [
    h.sleep_hours != null ? `Sleep ${numFmt(h.sleep_hours)} h` : '', h.workout_min ? `Workout ${numFmt(h.workout_min)} min` : '',
    h.mood != null ? `Mood ${h.mood}/5` : '', j.highlight || j.gratitude || j.notes ? 'Journal written' : '',
  ].filter(Boolean);
  return (
    <div className="card checkin a-more">
      <button className="checkin-head" data-act="checkin" aria-expanded={open} onClick={() => { UI.checkin = open ? '' : 'open'; refresh(); }}>
        <b className="h2">Check-in</b><span className="small muted grow clip">{logged.length ? logged.join(' · ') : 'Nothing logged today'}</span><Icon name={open ? 'up' : 'down'} />
      </button>
      {open ? <div className="checkin-body">
        <div className="stack"><JournalFields date={date} /></div>
        <div><HealthFields date={date} /></div>
      </div> : null}
    </div>
  );
}

/** Only the things that want action: late invoices, client follow-ups due this week, budgets already overspent. */
function Attention() {
  const t = today(), now = new Date();
  const late = S.data.invoices.filter(invoiceOverdue);
  const followups = S.data.clients.filter(c => c.next_date && c.next_date <= addDays(t, 7) && !['completed', 'lost'].includes(c.stage)).sort((a, b) => a.next_date!.localeCompare(b.next_date!)).slice(0, 5);
  const spent = new Map<string, number>();
  for (const x of txBetween(...monthRange(now.getFullYear(), now.getMonth()))) if (x.type === 'expense') spent.set(x.category || '', (spent.get(x.category || '') || 0) + (+x.amount || 0));
  const over = S.data.budgets.filter(b => b.type === 'expense' && b.monthly_amount > 0 && (spent.get(b.category) || 0) > b.monthly_amount).slice(0, 3);
  if (!late.length && !followups.length && !over.length) return null;
  return (
    <div className="card">
      <div className="card-head"><h2>Needs attention</h2></div>
      <div className="list">
        {late.map(i => <div key={'i' + kid(i)} className="item clickable" data-act="editInvoice" data-id={i.id} onClick={() => invoiceForm(i)}>
          <span className="title">{clientName(i.client_id)}<span className="faint small"> · invoice {i.number || ''}</span></span><span className="chip tag-bad num">{money(i.amount)} overdue</span></div>)}
        {followups.map(c => <div key={'c' + kid(c)} className="item clickable" data-act="editClient" data-id={c.id} onClick={() => clientForm(c)}>
          <span className="title">{c.name}<span className="faint small"> · {c.next_step || 'Follow up'}</span></span><span className={`chip ${c.next_date! < t ? 'tag-bad' : ''}`}>{relDate(c.next_date!)}</span></div>)}
        {over.map(b => <a key={'b' + kid(b)} className="item clickable" href="#/finance">
          <span className="title">{b.category}<span className="faint small"> · budget</span></span><span className="chip tag-bad num">{money((spent.get(b.category) || 0) - b.monthly_amount)} over</span></a>)}
      </div>
    </div>
  );
}

export function Today() {
  const t = today(), hr = new Date().getHours();
  const greet = hr < 5 ? 'Good night' : hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening';
  const overdue = S.data.tasks.filter(isOverdue).sort(taskSort);
  const todays = tasksOn(t), open = todays.filter(x => x.status !== 'done'), done = todays.length - open.length;
  const total = todays.length + overdue.length;
  // The week ahead. Something that repeats is listed once, at its next day.
  const upcoming: { e: PlanEvent; date: string }[] = [], seen = new Set<number>();
  for (let i = 1; i <= 7; i++) for (const e of eventsOn(addDays(t, i))) if (!seen.has(e.id)) { seen.add(e.id); upcoming.push({ e, date: addDays(t, i) }); }

  return <>
    <div className="page-head"><div><h1>{greet}{S.settings.name ? `, ${S.settings.name}` : ''}</h1><p>{fmtLong(t)}</p></div></div>
    {!S.settings.name ? <Welcome /> : null}
    <YearBanner />
    <div className="cols">
      <div className="card a-main">
        <div className="card-head"><h2>To-dos{total ? <span className="count">{done} of {total} done</span> : null}</h2><a className="small" href="#/tasks">All to-dos</a></div>
        <QuickAdd date={t} placeholder="Add a to-do…  try “Call Priya tomorrow 5pm !”" />
        <div className="list" style={{ marginTop: 8 }}>
          {overdue.length ? <>
            <div className="group-label bad"><span>Overdue · {overdue.length}</span><button className="btn ghost sm" data-act="overdueToToday" onClick={overdueToToday}>Move all to today</button></div>
            {overdue.map(x => <TaskRow key={kid(x)} t={x} list={overdue} />)}
            <div className="group-label">Today</div>
          </> : null}
          {todays.length ? todays.map(x => <TaskRow key={kid(x)} t={x} showDate={false} list={open} />)
            : <div className="empty">{overdue.length ? 'Nothing else due today.' : 'Nothing due today.'}</div>}
        </div>
      </div>
      <div className="a-side">
        <div className="card">
          <div className="card-head"><h2>Habits</h2><a className="small" href="#/habits">Month view</a></div>
          <HabitChips date={t} />
        </div>
        <div className="card">
          <div className="card-head"><h2>Schedule</h2><button className="btn ghost sm" data-act="newEvent" data-date={t} onClick={() => eventForm({ date: t })}><Icon name="plus" /> Event</button></div>
          <div className="list">{eventsOn(t).length ? eventsOn(t).map(e => <EventRow key={kid(e)} e={e} />) : <div className="empty">No events today.</div>}</div>
          {upcoming.length ? <><div className="group-label">Next 7 days</div><div className="list">{upcoming.slice(0, 5).map(({ e, date }) => <EventRow key={kid(e)} e={e} showDate date={date} />)}</div></> : null}
        </div>
        <Attention />
      </div>
      <CheckIn date={t} />
    </div>
  </>;
}
