// Pop-ups that show live data rather than a form.
import { useState } from 'react';
import { fmtDay, fmtLong, isoWeek, relDate, today } from './lib/dates';
import { MOD, money, sum } from './lib/format';
import { S, create, eventsOn, kid, patch, softDelete, tasksOn } from './lib/store';
import { eventForm } from './forms';
import { EventRow, HabitChips, HealthFields, JournalFields, QuickAdd, TaskRow } from './ui/bits';
import { Synced } from './ui/fields';
import { Icon } from './ui/icons';
import { ModalHead, closeModal, openModal } from './ui/modal';

/** Everything on one day: schedule, to-dos, habits and journal. */
export function dayModal(d: string) {
  openModal(() => {
    const evs = eventsOn(d), tks = tasksOn(d), open = tks.filter(t => t.status !== 'done');
    return <>
      <ModalHead title={fmtLong(d)} sub={`${relDate(d) !== fmtDay(d) ? relDate(d) + ' · ' : ''}Week ${isoWeek(d)}`} />
      <div className="modal-body">
        <div>
          <div className="row between" style={{ marginBottom: 6 }}><h3>Schedule</h3><button className="btn sm" data-act="newEvent" data-date={d} onClick={() => eventForm({ date: d })}><Icon name="plus" /> Event</button></div>
          <div className="list">{evs.length ? evs.map(e => <EventRow key={kid(e)} e={e} />) : <div className="empty">Nothing scheduled.</div>}</div>
        </div>
        <div>
          <h3 style={{ marginBottom: 6 }}>To-dos</h3>
          <div className="list">{tks.map(t => <TaskRow key={kid(t)} t={t} showDate={false} list={open} />)}</div>
          <div style={{ marginTop: 6 }}><QuickAdd date={d} placeholder="Add a to-do for this day…" /></div>
        </div>
        <div className="stack"><h3>Habits</h3><HabitChips date={d} /></div>
        <div className="stack"><h3>Journal</h3><JournalFields date={d} /></div>
      </div>
    </>;
  }, { wide: true });
}

/** The health log for one day; the date at the top switches to another day. */
function HealthLogBox({ start }: { start: string }) {
  const [d, setD] = useState(start);
  return <>
    <ModalHead title="Health log" sub={d === today() ? 'Today' : fmtLong(d)} />
    <div className="modal-body" style={{ gap: 0 }}>
      <div className="health-field"><span>Day</span><input type="date" value={d} max={today()} data-change="healthDate" aria-label="Day" style={{ width: 'auto' }} onChange={e => { if (e.currentTarget.value) setD(e.currentTarget.value); }} /></div>
      <HealthFields date={d} />
    </div>
    <div className="modal-foot"><span /><button className="btn primary" data-act="closeModal" onClick={closeModal}>Done</button></div>
  </>;
}
export function healthModal(d: string) { openModal(() => <HealthLogBox start={d} />); }

export function budgetsModal() {
  const of = (type: string) => S.data.budgets.filter(b => b.type === type);
  const rows = (type: string) => of(type).map(b =>
    <div className="row" key={kid(b)}>
      <Synced key={kid(b) + 'c'} type="text" className="grow" value={b.category} onSave={v => patch('budgets', b.id, { category: v })} data-change="budgetField" data-id={b.id} data-k="category" aria-label="Category name" />
      <Synced key={kid(b) + 'a'} type="number" value={b.monthly_amount ?? 0} onSave={v => patch('budgets', b.id, { monthly_amount: Number(v || 0) })} data-change="budgetField" data-id={b.id} data-k="monthly_amount" style={{ width: 120, textAlign: 'right' }} aria-label="Monthly amount" />
      <button className="btn ghost sm icon" data-act="delBudget" data-id={b.id} aria-label="Delete category" onClick={() => softDelete('budgets', b.id, 'Category')}><Icon name="trash" /></button>
    </div>);
  const add = (type: string) => create('budgets', { category: type === 'income' ? 'New income' : 'New category', type, monthly_amount: 0 });
  openModal(() => <>
    <ModalHead title="Budget categories" sub="Monthly amounts in ₹" />
    <div className="modal-body">
      <div className="stack">
        <div className="row between"><h3>Expenses</h3><b className="num small">{money(sum(of('expense'), b => b.monthly_amount))} / month</b></div>
        {rows('expense')}
        <div><button className="btn sm" data-act="addBudget" data-type="expense" onClick={() => add('expense')}><Icon name="plus" /> Expense category</button></div>
      </div>
      <div className="stack">
        <div className="row between"><h3>Income targets</h3><b className="num small">{money(sum(of('income'), b => b.monthly_amount))} / month</b></div>
        {rows('income')}
        <div><button className="btn sm" data-act="addBudget" data-type="income" onClick={() => add('income')}><Icon name="plus" /> Income category</button></div>
      </div>
    </div>
    <div className="modal-foot"><span /><button className="btn primary" data-act="closeModal" onClick={closeModal}>Done</button></div>
  </>);
}

export const SHORTCUTS: [string, string][] = [
  ['Search, jump anywhere, run any action', `${MOD}K  or  /`], ['Add to-dos quickly', 'N'], ['New event', 'E'], ['Go to a page', '1 – 9'], ['Go to Today', 'T'],
  ['Previous / next (calendar, journal, months)', '←  →'], ['Save the open form', `${MOD}↵`], ['Undo the last delete or move', `${MOD}Z`], ['Close a dialog', 'Esc'], ['Show this list', '?'],
  ['Reorder to-dos, move things to another day or stage', 'Drag'],
];
export function shortcutsModal() {
  openModal(() => <>
    <ModalHead title="Keyboard shortcuts" />
    <div className="modal-body">
      <div className="shortcuts">{SHORTCUTS.map(([a, b]) => [<span key={a}>{a}</span>, <kbd key={a + 'k'}>{b}</kbd>])}</div>
      <div className="small muted">Quick add understands plain words: <code>Call Priya tomorrow 5pm ! #business</code>, <code>Pay rent 5 jan every month</code>, <code>Book flights next week</code>.</div>
    </div>
  </>);
}
