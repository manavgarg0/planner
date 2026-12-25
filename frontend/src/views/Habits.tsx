import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { DOW, MONTHS, daysInMonth, fmtDay, fromIso, pad, today, weekday } from '../lib/dates';
import { numFmt, plural, sum } from '../lib/format';
import { S, UI, activeHabits, healthFor, kid, refresh, streak, toggleHabit } from '../lib/store';
import type { HealthLog } from '../lib/types';
import { healthModal } from '../dialogs';
import { habitForm } from '../forms';
import { AreaChip, Stat } from '../ui/bits';
import { BarChart } from '../ui/charts';
import { Icon } from '../ui/icons';

function moveMonth(v: number) { const d = new Date(UI.habitYear, UI.habitMonth + v, 1); UI.habitYear = d.getFullYear(); UI.habitMonth = d.getMonth(); refresh(); }
export const habitsNav = moveMonth;

/** The month as a grid: one row per habit, one square per day. */
function Tracker({ days }: { days: string[] }) {
  const t = today(), hs = activeHabits(), archived = S.data.habits.filter(h => h.archived);
  const elapsed = days.filter(d => d <= t).length;
  const wrap = useRef<HTMLDivElement>(null);
  useEffect(() => {   // when the grid is wider than the screen, bring today into view
    const box = wrap.current, cell = box?.querySelector<HTMLElement>('.dh.t');
    if (!box || box.scrollWidth <= box.clientWidth) return;
    box.scrollLeft = cell ? Math.max(0, cell.offsetLeft - box.clientWidth + cell.offsetWidth * 3) : 0;
  }, [days[0]]);
  return (
    <div className="card">
      <div className="table-wrap" ref={wrap}>{hs.length
        ? <table className="habit-grid"><thead><tr><th />{days.map(d => <th key={d} className={`dh ${d === t ? 't' : ''}`}>{DOW[weekday(d)][0]}<br />{fromIso(d).getDate()}</th>)}<th /></tr></thead>
          <tbody>{hs.map(h => {
            const done = days.filter(d => S.logs.has(h.id + '|' + d)).length;
            const target = Math.round((h.target_per_week || 7) / 7 * (elapsed || days.length)), st = streak(h.id);
            return <tr key={kid(h)}>
              <th className="hname"><span className="clickable" data-act="editHabit" data-id={h.id} onClick={() => habitForm(h)}>{h.name}</span><div className="small faint" style={{ fontWeight: 400 }}>{h.target_per_week || 7}× a week</div></th>
              {days.map(d => { const on = S.logs.has(h.id + '|' + d); return <td key={d}>
                <button className={`hc ${on ? 'on' : ''} ${d > t ? 'future' : ''} ${d === t ? 't' : ''}`} data-act="toggleHabit" data-id={h.id} data-date={d} data-tip={`${h.name}\n${fmtDay(d)}: ${on ? 'done' : 'not done'}`} aria-label={`${h.name}, ${fmtDay(d)}`} aria-pressed={on} onClick={() => toggleHabit(h.id, d)} /></td>; })}
              <td className="st" data-tip={`${done} ${plural(done, 'day')} done${elapsed ? ` of a target of ${target} so far` : ''}`}><b>{done}</b>{elapsed ? <span className="faint">/{target}</span> : null}{st > 1 ? <><br /><span className="faint">{st}d streak</span></> : null}</td>
            </tr>;
          })}</tbody></table>
        : <div className="empty center">No habits yet. Pick two or three you want to build this year.<br /><button className="btn primary" data-act="newHabit" style={{ marginTop: 10 }} onClick={() => habitForm()}><Icon name="plus" /> Add a habit</button></div>}</div>
      {archived.length ? <details className="small" style={{ marginTop: 12 }}><summary className="muted" data-act="showArchived">{archived.length} archived {plural(archived.length, 'habit')}</summary>
        <div className="list" style={{ marginTop: 6 }}>{archived.map(h =>
          <div key={kid(h)} className="item clickable" data-act="editHabit" data-id={h.id} onClick={() => habitForm(h)}><span className="title">{h.name}</span><AreaChip area={h.area} /></div>)}</div></details> : null}
    </div>
  );
}

/** Sleep, workouts, mood and the rest for the month, with the days you logged. */
function Health({ days }: { days: string[] }) {
  const t = today();
  const logs = days.map(d => healthFor(d));
  const have = (k: keyof HealthLog) => logs.filter(l => l[k] != null && l[k] !== '');
  const avg = (k: keyof HealthLog) => { const a = have(k); return a.length ? sum(a, l => l[k]) / a.length : null; };
  const dl = days.map(d => String(fromIso(d).getDate()));
  const tip = (d: string, l: Partial<HealthLog>, k: keyof HealthLog, unit: string) => `${fmtDay(d)}\n${l[k] != null ? `${numFmt(l[k])} ${unit}` : 'Not logged'}`;
  const logged = days.filter(d => healthFor(d).id || d === t).reverse();   // days with something in them, and today
  const cell = (v: number | string | null | undefined): ReactNode => v ?? <span className="faint">–</span>;
  const nights = have('sleep_hours').length, active = logs.filter(l => (l.workout_min || 0) > 0).length;
  return <>
    <div className="grid g4 keep2 mb">
      <Stat label="Avg sleep" value={avg('sleep_hours') != null ? `${numFmt(avg('sleep_hours'))} h` : '—'} sub={`${nights} ${plural(nights, 'night')} logged`} />
      <Stat label="Workout time" value={`${numFmt(sum(logs, l => l.workout_min))} min`} sub={`${active} active ${plural(active, 'day')}`} />
      <Stat label="Avg mood" value={avg('mood') != null ? `${numFmt(avg('mood'))} / 5` : '—'} sub={avg('energy') != null ? `Energy ${numFmt(avg('energy'))} / 5` : ''} />
      <Stat label="Avg steps" value={avg('steps') != null ? Math.round(avg('steps')!).toLocaleString('en-IN') : '—'} sub={avg('weight') != null ? `Avg weight ${numFmt(avg('weight'))} kg` : ''} />
    </div>
    <div className="grid g2">
      <div className="card"><div className="card-head"><h2>Sleep (hours)</h2></div>
        <BarChart labels={dl} every={5} series={[{ name: 'Sleep', color: 'var(--series-1)', values: logs.map(l => Number(l.sleep_hours) || 0) }]} tips={days.map((d, i) => tip(d, logs[i], 'sleep_hours', 'h'))} emptyText="No sleep logged this month yet." /></div>
      <div className="card"><div className="card-head"><h2>Workout (minutes)</h2></div>
        <BarChart labels={dl} every={5} series={[{ name: 'Workout', color: 'var(--series-1)', values: logs.map(l => Number(l.workout_min) || 0) }]} tips={days.map((d, i) => tip(d, logs[i], 'workout_min', 'min'))} emptyText="No workouts logged this month yet." /></div>
      <div className="card span2">
        <div className="card-head"><h2>Daily log</h2><button className="btn ghost sm" data-act="logOtherDay" onClick={() => healthModal(days.includes(t) ? t : days[0])}>Log another day</button></div>
        <div className="table-wrap"><table>
          <thead><tr><th>Date</th><th className="right">Sleep</th><th className="right">Water</th><th className="right">Workout</th><th className="right hide-sm">Steps</th><th className="right hide-sm">Weight</th><th className="right">Mood</th><th className="right hide-sm">Energy</th></tr></thead>
          <tbody>{logged.length ? logged.map(d => { const l = healthFor(d); return <tr key={d} className="clickable" data-act="editHealth" data-date={d} onClick={() => healthModal(d)}>
            <td>{d === t ? <b>Today</b> : fmtDay(d)}</td><td className="right num">{cell(l.sleep_hours)}</td><td className="right num">{cell(l.water)}</td><td className="right num">{cell(l.workout_min)}</td>
            <td className="right num hide-sm">{l.steps != null ? (+l.steps).toLocaleString('en-IN') : cell(null)}</td><td className="right num hide-sm">{cell(l.weight)}</td><td className="right num">{cell(l.mood)}</td><td className="right num hide-sm">{cell(l.energy)}</td></tr>; })
            : <tr><td colSpan={8} className="empty">Nothing logged this month.</td></tr>}</tbody>
        </table></div>
      </div>
    </div>
  </>;
}

export function Habits() {
  const Y = UI.habitYear, m = UI.habitMonth, t = today(), tab = UI.habitTab;
  const days = Array.from({ length: daysInMonth(Y, m) }, (_, i) => `${Y}-${pad(m + 1)}-${pad(i + 1)}`);
  const thisMonth = t.startsWith(`${Y}-${pad(m + 1)}`);
  return <>
    <div className="page-head"><h1>Habits & health</h1>
      <div className="row wrap">
        <div className="row" style={{ gap: 4 }}>
          <button className="btn icon" data-act="habitMonth" data-v="-1" aria-label="Previous month" data-tip="Previous month  ←" onClick={() => moveMonth(-1)}><Icon name="left" /></button>
          <b style={{ minWidth: 124, textAlign: 'center' }}>{MONTHS[m]} {Y}</b>
          <button className="btn icon" data-act="habitMonth" data-v="1" aria-label="Next month" data-tip="Next month  →" onClick={() => moveMonth(1)}><Icon name="right" /></button>
        </div>
        {thisMonth ? null : <button className="btn" data-act="habitNow" onClick={() => { UI.habitYear = new Date().getFullYear(); UI.habitMonth = new Date().getMonth(); refresh(); }}>This month</button>}
        {tab === 'health'
          ? <button className="btn primary" data-act="editHealth" data-date={t} onClick={() => healthModal(t)}><Icon name="plus" /> Log today</button>
          : <button className="btn primary" data-act="newHabit" onClick={() => habitForm()}><Icon name="plus" /> Habit</button>}
      </div></div>
    <div className="seg mb">{([['habits', 'Habits'], ['health', 'Health']] as const).map(([k, l]) =>
      <button key={k} className={tab === k ? 'on' : ''} data-act="habitTab" data-v={k} onClick={() => { UI.habitTab = k; refresh(); }}>{l}</button>)}</div>
    {tab === 'health' ? <Health days={days} /> : <Tracker days={days} />}
  </>;
}
