import { addDays, fmt, fmtLong, today } from '../lib/dates';
import { S, UI, refresh } from '../lib/store';
import { JournalFields } from '../ui/bits';
import { Icon } from '../ui/icons';

export function journalNav(v: number) { UI.journalDate = v ? addDays(UI.journalDate, v) : today(); refresh(); }

export function Journal() {
  const d = UI.journalDate;
  const entries = S.data.journal.filter(j => j.highlight || j.gratitude || j.notes || j.top1).sort((a, b) => b.date.localeCompare(a.date));
  return <>
    <div className="page-head"><div><h1>Journal</h1><p>{fmtLong(d)}{d === today() ? ' · Today' : ''}</p></div>
      <div className="row" style={{ gap: 4 }}>
        <button className="btn icon" data-act="journalNav" data-v="-1" aria-label="Previous day" data-tip="Previous day  ←" onClick={() => journalNav(-1)}><Icon name="left" /></button>
        <input type="date" value={d} data-change="journalDate" aria-label="Journal date" onChange={e => { if (e.currentTarget.value) { UI.journalDate = e.currentTarget.value; refresh(); } }} />
        <button className="btn icon" data-act="journalNav" data-v="1" aria-label="Next day" data-tip="Next day  →" onClick={() => journalNav(1)}><Icon name="right" /></button>
        {d !== today() ? <button className="btn" data-act="journalNav" data-v="0" onClick={() => journalNav(0)}>Today</button> : null}
      </div></div>
    <div className="grid g3">
      <div className="card span2"><div className="stack" style={{ gap: 14 }}><JournalFields date={d} /></div><p className="small faint" style={{ marginTop: 12 }}>Saves automatically as you write.</p></div>
      <div className="card">
        <div className="card-head"><h2>Past entries</h2><span className="badge">{entries.length}</span></div>
        <div className="list">{entries.length ? entries.slice(0, 60).map(j =>
          <div key={j.date} className="item clickable" data-act="journalGo" data-date={j.date} style={{ alignItems: 'flex-start', flexDirection: 'column', gap: 0, background: j.date === d ? 'var(--accent-soft)' : undefined }}
            onClick={() => { UI.journalDate = j.date; refresh(); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>
            <span className="small muted">{fmt(j.date, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</span>
            <span className="clip" style={{ maxWidth: '100%' }}>{j.highlight || j.notes || j.gratitude || j.top1}</span></div>)
          : <div className="empty">Your entries will show up here.</div>}</div>
      </div>
    </div>
  </>;
}
