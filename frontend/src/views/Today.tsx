import { useRef } from 'react';
import { MON3, addDays, daysBetween, fmtLong, monthRange, relDate, today } from '../lib/dates';
import { compact, money, pct, plural, sum } from '../lib/format';
import { S, YEAR, activeHabits, defaultQuarter, eventsOn, goalPct, invoiceOverdue, isOverdue, kid, overdueToToday, setSetting, setYear, go, taskSort, tasksOn, txBetween, yearGoals } from '../lib/store';
import { toast } from '../lib/toast';
import { clientForm, eventForm, txForm } from '../forms';
import { Bar, EventRow, Glance, HabitChips, HealthFields, JournalFields, QuickAdd, TaskRow, TopThree } from '../ui/bits';
import { Icon } from '../ui/icons';
import { openPalette } from '../ui/palette';
import { areaColor } from '../lib/format';

function Welcome() {
  const input = useRef<HTMLInputElement>(null);
  const save = () => { const v = input.current?.value.trim(); if (!v) return input.current?.focus(); setSetting('name', v); toast(`Nice to meet you, ${v}`); };
  return (
    <div className="banner"><span><b>Welcome to your planner.</b> What should it call you?</span>
      <span className="row"><input ref={input} type="text" placeholder="Your first name" data-enter="setName" aria-label="Your first name" style={{ width: 180 }} onKeyDown={e => { if (e.key === 'Enter') save(); }} />
        <button className="btn sm primary" data-act="setName" onClick={save}>Save</button></span></div>
  );
}

export function Today() {
  const t = today(), now = new Date(), hr = now.getHours();
  const greet = hr < 5 ? 'Good night' : hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening';
  const overdue = S.data.tasks.filter(isOverdue).sort(taskSort);
  const todays = tasksOn(t), doneToday = todays.filter(x => x.status === 'done').length, totalToday = todays.length + overdue.length;
  const hs = activeHabits(), hDone = hs.filter(h => S.logs.has(h.id + '|' + t)).length;
  const upcoming = S.data.events.filter(e => e.date > t && e.date <= addDays(t, 7)).sort((a, b) => (a.date + (a.start_time || '')).localeCompare(b.date + (b.start_time || '')));
  const [ms, me] = monthRange(now.getFullYear(), now.getMonth());
  const mtx = txBetween(ms, me);
  const inc = sum(mtx.filter(x => x.type === 'income'), x => x.amount), exp = sum(mtx.filter(x => x.type === 'expense'), x => x.amount);
  const budget = sum(S.data.budgets.filter(b => b.type === 'expense'), b => b.monthly_amount);
  const q = defaultQuarter();
  const goals = yearGoals().filter(g => g.status !== 'dropped');
  const gAvg = goals.length ? sum(goals, g => goalPct(g, q)) / goals.length : 0;
  const followups = S.data.clients.filter(c => c.next_date && c.next_date <= addDays(t, 7) && !['completed', 'lost'].includes(c.stage)).sort((a, b) => a.next_date!.localeCompare(b.next_date!));
  const unpaid = S.data.invoices.filter(i => i.status === 'sent'), late = unpaid.filter(invoiceOverdue).length;
  const daysTo = daysBetween(t, `${YEAR}-01-01`), curY = now.getFullYear(), toNext = daysBetween(t, `${curY + 1}-01-01`);

  return <>
    <div className="page-head"><div><h1>{greet}{S.settings.name ? `, ${S.settings.name}` : ''}</h1><p>{fmtLong(t)}</p></div>
      <div className="row">
        <button className="btn" data-act="newEvent" data-date={t} onClick={() => eventForm({ date: t })}><Icon name="plus" /> Event</button>
        <button className="btn primary" data-act="quickAddOpen" onClick={() => openPalette('add')}><Icon name="plus" /> To-do <kbd style={{ background: 'transparent', borderColor: 'rgba(255,255,255,.35)', color: '#fff' }}>N</kbd></button>
      </div></div>
    {!S.settings.name ? <Welcome /> : null}
    {daysTo > 0
      ? <div className="banner"><span><b>{YEAR} starts in {daysTo} {plural(daysTo, 'day')}.</b> Set your goals, habits and budget so you start on day one.</span><a className="btn sm" href="#/goals">Plan my goals</a></div>
      : YEAR < curY
        ? <div className="banner"><span>Goals and revenue are showing <b>{YEAR}</b>.</span><button className="btn sm" data-act="setYear" data-v={curY} onClick={() => setYear(curY)}>Back to {curY}</button></div>
        : YEAR === curY && now.getMonth() === 11
          ? <div className="banner"><span><b>{curY + 1} is {toNext} {plural(toNext, 'day')} away.</b> Set next year's goals before it starts.</span><button className="btn sm" data-act="planYear" data-v={curY + 1} onClick={() => { setYear(curY + 1); go('goals'); }}>Plan {curY + 1}</button></div>
          : null}
    <div className="grid g4 keep2 mb">
      <Glance href="#/tasks" p={pct(doneToday, totalToday)} label="To-dos today" value={totalToday ? `${doneToday} of ${totalToday}` : 'All clear'} color={totalToday && doneToday === totalToday ? 'var(--good)' : undefined} />
      <Glance href="#/habits" p={pct(hDone, hs.length)} label="Habits today" value={hs.length ? `${hDone} of ${hs.length}` : '—'} color={hs.length && hDone === hs.length ? 'var(--good)' : undefined} />
      <Glance href="#/goals" p={gAvg} label={`Goals · Q${q}`} value={`${Math.round(gAvg * 100)}%`} color={gAvg >= 1 ? 'var(--good)' : undefined} />
      <Glance href="#/finance" p={pct(exp, budget)} label={`Budget · ${MON3[now.getMonth()]}`} value={budget ? <>{compact(exp)} <span className="faint small">of {compact(budget)}</span></> : compact(exp)} color={exp > budget && budget ? 'var(--bad)' : undefined} />
    </div>
    <div className="grid g3 today-grid">
      <div className="card span2">
        <div className="card-head"><h2>To-dos</h2><a className="small" href="#/tasks">All to-dos</a></div>
        <QuickAdd date={t} placeholder="Add a to-do for today…  try “Call Priya tomorrow !”" />
        <div className="list" style={{ marginTop: 8 }}>
          {overdue.length ? <>
            <div className="group-label bad"><span>Overdue · {overdue.length}</span><button className="btn ghost sm" data-act="overdueToToday" onClick={overdueToToday}>Move all to today</button></div>
            {overdue.map(x => <TaskRow key={kid(x)} t={x} />)}
            <div className="group-label">Today</div>
          </> : null}
          {todays.length ? todays.map(x => <TaskRow key={kid(x)} t={x} showDate={false} />)
            : <div className="empty">{overdue.length ? 'Nothing else due today.' : 'Nothing due today. Add something above, or enjoy the space.'}</div>}
        </div>
      </div>
      <div className="stack side" style={{ gap: 16 }}>
        <div className="card">
          <div className="card-head"><h2>Habits</h2><a className="small" href="#/habits">Month view</a></div>
          <HabitChips date={t} />
        </div>
        <div className="card">
          <div className="card-head"><h2>Schedule</h2><button className="btn ghost sm" data-act="newEvent" data-date={t} onClick={() => eventForm({ date: t })}><Icon name="plus" /> Add</button></div>
          <div className="list">{eventsOn(t).length ? eventsOn(t).map(e => <EventRow key={kid(e)} e={e} />) : <div className="empty">No events today.</div>}</div>
          {upcoming.length ? <><div className="group-label">Next 7 days</div><div className="list">{upcoming.slice(0, 5).map(e => <EventRow key={kid(e)} e={e} showDate />)}</div></> : null}
        </div>
      </div>

      <div className="card span2">
        <div className="card-head"><h2>Today's top 3</h2><span className="small faint">What would make today a win?</span></div>
        <TopThree date={t} />
        <div className="card-head" style={{ marginTop: 18 }}><h2>Journal</h2><a className="small" href="#/journal">All entries</a></div>
        <div className="stack"><JournalFields date={t} compact /></div>
      </div>
      <div className="stack side" style={{ gap: 16 }}>
        <div className="card">
          <div className="card-head"><h2>Health log</h2><span className="small faint">Today</span></div>
          <HealthFields date={t} />
        </div>
        <div className="card">
          <div className="card-head"><h2>Goals · Q{q}</h2><a className="small" href="#/goals">Open</a></div>
          <div className="stack">{goals.length ? goals.map(g => {
            const p = goalPct(g, q);
            return <div key={kid(g)}>
              <div className="row between small" style={{ marginBottom: 4 }}><span className="row clip"><span className="area-dot" style={{ background: areaColor(g.area) }} /><span className="clip">{g.title}</span></span><b className="num">{Math.round(p * 100)}%</b></div>
              <Bar p={p} cls={p >= 1 ? 'good' : ''} /></div>;
          }) : <div className="empty">No goals yet. <a href="#/goals">Set your first goal</a></div>}</div>
        </div>
        <div className="card">
          <div className="card-head"><h2>Money · {MON3[now.getMonth()]}</h2><button className="btn ghost sm" data-act="newTx" onClick={() => txForm()}><Icon name="plus" /> Add</button></div>
          <div className="stack" style={{ gap: 6 }}>
            <div className="row between"><span className="muted">Income</span><b className="num">{money(inc)}</b></div>
            <div className="row between"><span className="muted">Expenses</span><b className="num">{money(exp)}</b></div>
            <div className="row between"><span className="muted">Net</span><b className="num" style={{ color: inc - exp >= 0 ? 'var(--good)' : 'var(--bad)' }}>{money(inc - exp)}</b></div>
          </div>
        </div>
        <div className="card">
          <div className="card-head"><h2>Business</h2><a className="small" href="#/business">Pipeline</a></div>
          <div className="row between"><span className="muted">Unpaid invoices</span><span className="row">{late ? <span className="chip tag-bad">{late} overdue</span> : null}<b className="num">{money(sum(unpaid, i => i.amount))}</b></span></div>
          <div className="group-label" style={{ paddingLeft: 0 }}>Follow-ups this week</div>
          <div className="list">{followups.length ? followups.map(c =>
            <div key={kid(c)} className="item clickable" data-act="editClient" data-id={c.id} style={{ paddingLeft: 0 }} onClick={() => clientForm(c)}>
              <span className="title">{c.name}<span className="faint small"> · {c.next_step || 'Follow up'}</span></span>
              <span className={`chip ${c.next_date! < t ? 'tag-bad' : ''}`}>{relDate(c.next_date!)}</span></div>)
            : <div className="empty" style={{ paddingLeft: 0 }}>None scheduled.</div>}</div>
        </div>
      </div>
    </div>
  </>;
}
