import { numFmt, sum } from '../lib/format';
import { S, UI, YEAR, byId, copyGoalsFromLastYear, goalPct, kid, krPct, ord, patch, refresh, setSetting, yearGoals, yk, ySetting } from '../lib/store';
import { goalForm, krForm } from '../forms';
import { AreaChip, Bar, Ring, YearStepper } from '../ui/bits';
import { Synced } from '../ui/fields';
import { Icon } from '../ui/icons';

const stepKr = (id: number, d: number) => { const k = byId('key_results', id); if (k) patch('key_results', id, { current: Math.max(0, (+k.current || 0) + d) }); };

export function Goals() {
  const q = UI.goalQ;
  const goals = [...yearGoals()].sort((a, b) => Number(a.status === 'dropped') - Number(b.status === 'dropped') || (a.sort || 0) - (b.sort || 0) || ord(a) - ord(b));
  const live = goals.filter(g => g.status !== 'dropped');
  const avg = live.length ? sum(live, g => goalPct(g, q)) / live.length : 0;
  const canCopy = S.data.goals.some(g => g.year === YEAR - 1 && g.status !== 'dropped');
  return <>
    <div className="page-head"><div><h1>Goals & key results</h1><p>Set goals for {YEAR}, then break each one into quarterly key results you can measure.</p></div>
      <div className="row"><YearStepper /><button className="btn primary" data-act="newGoal" onClick={() => goalForm()}><Icon name="plus" /> Goal</button></div></div>
    <div className="grid g3 mb">
      <div className="card span2 vision">
        <h3 style={{ marginBottom: 8 }}>Vision for {YEAR}</h3>
        <Synced key={yk('vision')} multiline auto value={ySetting('vision')} onSave={v => setSetting(yk('vision'), v)} data-change="setting" data-k={yk('vision')} placeholder={`Describe what a great ${YEAR} looks like…`} aria-label={`Vision for ${YEAR}`} />
      </div>
      <div className="card">
        <h3 style={{ marginBottom: 6 }}>Word of the year</h3>
        <Synced key={yk('word')} className="word" type="text" auto value={ySetting('word')} onSave={v => setSetting(yk('word'), v)} data-change="setting" data-k={yk('word')} placeholder="Focus" aria-label="Word of the year" />
        <div className="row" style={{ marginTop: 12, gap: 12 }}><Ring p={avg} color={avg >= 1 ? 'var(--good)' : undefined} size={36} w={4} />
          <div><b className="num">{Math.round(avg * 100)}%</b><div className="small faint">{q ? `Q${q} progress` : 'Full-year progress'}</div></div></div>
      </div>
    </div>
    <div className="seg mb">{([[0, 'Full year'], [1, 'Q1'], [2, 'Q2'], [3, 'Q3'], [4, 'Q4']] as const).map(([v, l]) =>
      <button key={v} className={q === v ? 'on' : ''} data-act="goalQ" data-v={v} onClick={() => { UI.goalQ = v; refresh(); }}>{l}</button>)}</div>
    <div className="grid g2">
      {goals.length ? goals.map(g => {
        const krs = S.data.key_results.filter(k => k.goal_id === g.id && (!q || k.quarter === q)).sort((a, b) => a.quarter - b.quarter || ord(a) - ord(b));
        const p = goalPct(g, q);
        const linked = S.data.tasks.filter(x => x.goal_id === g.id);
        return <div key={kid(g)} className="card goal" style={g.status === 'dropped' ? { opacity: .55 } : undefined}>
          <div className="row between"><AreaChip area={g.area} />
            <span className="row">{g.status === 'done' ? <span className="chip tag-good">✓ Achieved</span> : g.status === 'dropped' ? <span className="chip">Dropped</span> : null}
              <button className="btn ghost sm" data-act="editGoal" data-id={g.id} onClick={() => goalForm(g)}>Edit</button></span></div>
          <div><h2 style={{ fontSize: 17 }} className="clickable" data-act="editGoal" data-id={g.id} onClick={() => goalForm(g)}>{g.title}</h2>{g.why ? <div className="small muted" style={{ marginTop: 2 }}>{g.why}</div> : null}</div>
          <div className="row"><div className="grow"><Bar p={p} cls={'lg ' + (p >= 1 ? 'good' : '')} /></div><b className="num" style={{ minWidth: 38, textAlign: 'right' }}>{Math.round(p * 100)}%</b></div>
          <div>{krs.length ? krs.map(k =>
            <div className="kr" key={kid(k)}>
              <span className="clickable small" data-act="editKr" data-id={k.id} onClick={() => krForm(k)}>{!q ? <span className="chip" style={{ marginRight: 4 }}>Q{k.quarter}</span> : null}{k.title}</span>
              <span className="kr-ctrl">
                <button className="btn ghost sm icon" data-act="krStep" data-id={k.id} data-v="-1" aria-label="Decrease" onClick={() => stepKr(k.id, -1)}><Icon name="minus" /></button>
                <Synced key={kid(k)} type="number" step="any" value={k.current ?? 0} onSave={v => patch('key_results', k.id, { current: v === '' ? 0 : Number(v) })} data-change="krCurrent" data-id={k.id} aria-label="Current value" />
                <span className="small faint num">/ {numFmt(k.target)} {k.unit || ''}</span>
                <button className="btn ghost sm icon" data-act="krStep" data-id={k.id} data-v="1" aria-label="Increase" onClick={() => stepKr(k.id, 1)}><Icon name="plus" /></button>
              </span>
              <Bar p={krPct(k)} cls={krPct(k) >= 1 ? 'good' : ''} />
            </div>) : <div className="empty" style={{ borderTop: '1px solid var(--border)' }}>No key results {q ? `for Q${q}` : ''} yet. Add one to measure progress.</div>}</div>
          <div className="row between"><button className="btn sm" data-act="newKr" data-id={g.id} onClick={() => krForm({ goal_id: g.id, quarter: UI.goalQ || 1 })}><Icon name="plus" /> Key result</button>
            {linked.length ? <span className="small faint">{linked.filter(x => x.status === 'done').length}/{linked.length} linked to-dos done</span> : null}</div>
        </div>;
      }) : <div className="card empty center span2">No goals for {YEAR} yet.<br />
        <span className="row" style={{ justifyContent: 'center', marginTop: 10 }}>
          <button className="btn primary" data-act="newGoal" onClick={() => goalForm()}><Icon name="plus" /> Add your first goal</button>
          {canCopy ? <button className="btn" data-act="copyGoals" onClick={copyGoalsFromLastYear}>Copy goals from {YEAR - 1}</button> : null}
        </span></div>}
    </div>
  </>;
}
