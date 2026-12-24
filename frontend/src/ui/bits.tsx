// Small pieces used on several pages.
import { useState, useSyncExternalStore } from 'react';
import type { ReactNode } from 'react';
import { addDays, relDate, today } from '../lib/dates';
import { areaColor, clamp } from '../lib/format';
import { parseQuick } from '../lib/quickAdd';
import { S, UI, YEAR, activeHabits, healthFor, isOverdue, journalFor, kid, patchUndo, quickCreate, setYear, softDelete, streak, toggleHabit, toggleTask, upsert } from '../lib/store';
import { getToasts, subscribeToasts, toast } from '../lib/toast';
import type { HealthLog, Journal, PlanEvent, Task } from '../lib/types';
import { eventForm, taskForm } from '../forms';
import { Synced } from './fields';
import { Icon } from './icons';
import { modalCount } from './modal';

export function AreaChip({ area }: { area?: string | null }) {
  return area ? <span className="chip"><span className="dot" style={{ background: areaColor(area) }} />{area}</span> : null;
}

export function TaskRow({ t, showDate = true }: { t: Task; showDate?: boolean }) {
  const done = t.status === 'done';
  const tick = (now: boolean) => {
    toggleTask(t.id, now);
    // On lists where a finished to-do disappears, offer a way back.
    if (now && S.view === 'tasks' && UI.taskFilter !== 'done' && UI.taskFilter !== 'today' && !modalCount()) toast('To-do completed', { action: 'Undo', onAction: () => toggleTask(t.id, false) });
  };
  return (
    <div className={`item task ${done ? 'done' : ''}`}>
      <input type="checkbox" className={`check p${done ? 2 : (t.priority || 2)}`} data-change="toggleTask" data-id={t.id} checked={done} onChange={e => tick(e.currentTarget.checked)} aria-label={`Mark ${t.title} done`} />
      <div className="tbody">
        <span className="title clickable" data-act="editTask" data-id={t.id} onClick={() => taskForm(t)}>{t.title}{t.notes ? <> <span className="note-dot" title="Has notes">≡</span></> : null}</span>
        <span className="tmeta">{showDate && t.due_date ? <span className={`chip ${isOverdue(t) ? 'tag-bad' : ''}`}>{relDate(t.due_date)}</span> : null}<AreaChip area={t.area} /></span>
      </div>
      <div className="actions">
        {done ? null : <button className="btn ghost sm icon" data-act="snoozeTask" data-id={t.id} data-tip="Move to tomorrow" aria-label="Move to tomorrow" onClick={() => patchUndo('tasks', t.id, { due_date: addDays(today(), 1) }, 'Moved to tomorrow')}><Icon name="later" /></button>}
        <button className="btn ghost sm icon" data-act="delTask" data-id={t.id} data-tip="Delete" aria-label="Delete" onClick={() => softDelete('tasks', t.id, 'To-do')}><Icon name="trash" /></button>
      </div>
    </div>
  );
}

export function EventRow({ e, showDate = false }: { e: PlanEvent; showDate?: boolean }) {
  const when = showDate ? `${relDate(e.date)}${e.start_time ? ' · ' + e.start_time : ''}` : (e.start_time ? `${e.start_time}${e.end_time ? '–' + e.end_time : ''}` : 'All day');
  return (
    <div className="item clickable" data-act="editEvent" data-id={e.id} onClick={() => eventForm(e)}>
      <span className="area-dot" style={{ background: areaColor(e.area) }} />
      <span className="title">{e.title}</span><span className="small num muted">{when}</span>
    </div>
  );
}

export function HabitChips({ date }: { date: string }) {
  const hs = activeHabits();
  if (!hs.length) return <div className="empty">No habits yet. <a href="#/habits">Add your first habit</a></div>;
  return (
    <div className="habit-chips">{hs.map(h => {
      const on = S.logs.has(h.id + '|' + date), st = streak(h.id);
      return <button key={kid(h)} className={`habit-chip ${on ? 'on' : ''}`} data-act="toggleHabit" data-id={h.id} data-date={date} aria-pressed={on} onClick={() => toggleHabit(h.id, date)}>
        <span className="tick" />{h.name}{date === today() && st > 1 ? <span className="streak">{st} days</span> : null}</button>;
    })}</div>
  );
}

type JournalKey = 'top1' | 'top2' | 'top3' | 'highlight' | 'gratitude' | 'notes';
const saveJournal = (date: string, k: JournalKey, v: string) => upsert('journal', { date, [k]: v } as Partial<Journal> & { date: string });

export function JournalFields({ date, compact }: { date: string; compact?: boolean }) {
  const j = journalFor(date);
  const line = (k: JournalKey, ph: string) =>
    <Synced key={date + k} type="text" className="w100" placeholder={ph} value={j[k]} auto onSave={v => saveJournal(date, k, v)} data-change="journal" data-k={k} data-date={date} aria-label={ph} />;
  return <>
    {compact ? null : <div className="field"><span className="flabel">Top 3 priorities</span>{line('top1', 'Priority 1')}{line('top2', 'Priority 2')}{line('top3', 'Priority 3')}</div>}
    <label className="field"><span className="flabel">Highlight of the day</span>{line('highlight', 'What made today good?')}</label>
    <label className="field"><span className="flabel">Grateful for</span>{line('gratitude', 'One thing you are grateful for')}</label>
    <label className="field"><span className="flabel">Notes</span>
      <Synced key={date + 'notes'} multiline auto value={j.notes} onSave={v => saveJournal(date, 'notes', v)} data-change="journal" data-k="notes" data-date={date} placeholder="Thoughts, lessons, ideas…" /></label>
  </>;
}
export function TopThree({ date }: { date: string }) {
  const j = journalFor(date);
  return <div className="stack" style={{ gap: 8 }}>{(['top1', 'top2', 'top3'] as const).map((k, i) =>
    <div className="row" key={k}><b className="faint num" style={{ width: 14 }}>{i + 1}</b>
      <Synced key={date + k} type="text" className="grow" placeholder={`Priority ${i + 1}`} value={j[k]} auto onSave={v => saveJournal(date, k, v)} data-change="journal" data-k={k} data-date={date} aria-label={`Priority ${i + 1}`} /></div>)}</div>;
}

type HealthKey = 'sleep_hours' | 'water' | 'workout_min' | 'steps' | 'weight' | 'mood' | 'energy';
const saveHealth = (date: string, k: HealthKey, v: number | null) => upsert('health_logs', { date, [k]: v } as Partial<HealthLog> & { date: string });

export function HealthFields({ date }: { date: string }) {
  const h = healthFor(date);
  const num = (k: HealthKey, label: string, step: number, unit = '') =>
    <div className="health-field"><span>{label}</span><span className="row">
      <Synced key={date + k} type="number" inputMode="decimal" step={step} min={0} value={h[k]} placeholder="–" onSave={v => saveHealth(date, k, v === '' ? null : Number(v))} data-change="health" data-k={k} data-date={date} aria-label={label} />
      <span className="unit">{unit}</span></span></div>;
  const scale = (k: 'mood' | 'energy', label: string) =>
    <div className="health-field"><span>{label}</span><span className="scale">{[1, 2, 3, 4, 5].map(v =>
      <button key={v} data-act="healthSet" data-k={k} data-v={v} data-date={date} className={h[k] == v ? 'on' : ''} aria-label={`${label} ${v} of 5`} aria-pressed={h[k] == v}
        onClick={() => saveHealth(date, k, healthFor(date)[k] == v ? null : v)}>{v}</button>)}</span></div>;
  const step = (d: number) => saveHealth(date, 'water', Math.max(0, (Number(healthFor(date).water) || 0) + d));   // read the latest count, so quick taps all register
  return <>
    {num('sleep_hours', 'Sleep', 0.5, 'hrs')}
    <div className="health-field"><span>Water</span><span className="row"><span className="stepper">
      <button className="btn sm icon" data-act="healthStep" data-k="water" data-v="-1" data-date={date} aria-label="One glass less" onClick={() => step(-1)}><Icon name="minus" /></button>
      <b>{h.water || 0}</b>
      <button className="btn sm icon" data-act="healthStep" data-k="water" data-v="1" data-date={date} aria-label="One glass more" onClick={() => step(1)}><Icon name="plus" /></button>
    </span><span className="unit">glass</span></span></div>
    {num('workout_min', 'Workout', 5, 'min')}
    {num('steps', 'Steps', 500)}
    {num('weight', 'Weight', 0.1, 'kg')}
    {scale('mood', 'Mood')}
    {scale('energy', 'Energy')}
  </>;
}

/** What the plain-words parser understood, shown while you type. */
export function QuickChips({ text, defDate }: { text: string; defDate?: string | null }) {
  const p = parseQuick(text); if (!p.title) return null;
  const d = p.due_date !== undefined ? p.due_date : (defDate || null);
  return <>
    {d ? <span className={`chip ${p.due_date ? 'tag-accent' : ''}`}>{relDate(d)}</span> : <span className="chip">No date</span>}
    {p.priority === 1 ? <span className="chip tag-bad">High</span> : p.priority === 3 ? <span className="chip">Low</span> : null}
    <AreaChip area={p.area} />
  </>;
}
export function QuickAdd({ date, placeholder, small }: { date?: string | null; placeholder: string; small?: boolean }) {
  const [text, setText] = useState('');
  return (
    <div className={`qa ${small ? 'sm' : ''}`}><Icon name="plus" />
      <input type="text" placeholder={placeholder} data-enter="quickTask" data-date={date || ''} autoComplete="off" aria-label="Add a to-do"
        onInput={e => setText(e.currentTarget.value)}
        onKeyDown={e => {
          if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
          e.preventDefault();
          const el = e.currentTarget, v = el.value.trim(); if (!v) return;
          el.value = ''; setText(''); quickCreate(v, date);
        }} />
      <div className="qa-chips"><QuickChips text={text} defDate={date} /></div>
    </div>
  );
}

export function Stat({ label, value, sub }: { label: ReactNode; value: ReactNode; sub?: ReactNode }) {
  return <div className="card stat"><div className="label">{label}</div><div className="value">{value}</div>{sub ? <div className="sub">{sub}</div> : null}</div>;
}
export function Bar({ p, cls = '' }: { p: number; cls?: string }) {
  return <div className={`bar ${cls}`}><i style={{ width: `${Math.round(p * 100)}%` }} /></div>;
}
export function Ring({ p, color = 'var(--accent)', size = 42, w = 5 }: { p: number; color?: string; size?: number; w?: number }) {
  const r = (size - w) / 2, c = 2 * Math.PI * r, h = size / 2;
  return (
    <svg className="ring" width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
      <circle cx={h} cy={h} r={r} fill="none" stroke="var(--surface-2)" strokeWidth={w} />
      <circle cx={h} cy={h} r={r} fill="none" stroke={color} strokeWidth={w} strokeLinecap="round" strokeDasharray={c.toFixed(2)} strokeDashoffset={(c * (1 - clamp(p, 0, 1))).toFixed(2)} transform={`rotate(-90 ${h} ${h})`} />
    </svg>
  );
}
export function Glance({ href, p, label, value, color }: { href: string; p: number; label: ReactNode; value: ReactNode; color?: string }) {
  return <a className="card glance" href={href}><Ring p={p} color={color} /><div><div className="label">{label}</div><div className="value">{value}</div></div></a>;
}
export function YearStepper() {
  return (
    <span className="year-step">
      <button className="btn ghost sm icon" data-act="setYear" data-v={YEAR - 1} aria-label={`Go to ${YEAR - 1}`} data-tip={String(YEAR - 1)} onClick={() => setYear(YEAR - 1)}><Icon name="left" /></button>
      <b className="num">{YEAR}</b>
      <button className="btn ghost sm icon" data-act="setYear" data-v={YEAR + 1} aria-label={`Go to ${YEAR + 1}`} data-tip={String(YEAR + 1)} onClick={() => setYear(YEAR + 1)}><Icon name="right" /></button>
    </span>
  );
}

export function Toasts() {
  const list = useSyncExternalStore(subscribeToasts, getToasts);
  return <div id="toasts" aria-live="polite">{list.map(t =>
    <div key={t.id} className={`toast ${t.kind || ''} ${t.out ? 'out' : ''}`} role="status"><span>{t.msg}</span>{t.action ? <button onClick={t.run}>{t.action}</button> : null}</div>)}</div>;
}
