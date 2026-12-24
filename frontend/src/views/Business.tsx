import { fmt, fromIso, relDate, today } from '../lib/dates';
import { REVENUE_CATEGORY, STAGES, clamp, compact, money, pct, plural, sum } from '../lib/format';
import { S, YEAR, byId, clientName, inYear, invoiceOverdue, kid, ord, patch, recordInvoicePaid, revenueTarget } from '../lib/store';
import type { Invoice } from '../lib/types';
import { clientForm, invoiceForm } from '../forms';
import { Bar, Stat, YearStepper } from '../ui/bits';
import { draggable, dropZone } from '../ui/dnd';
import { Icon } from '../ui/icons';

const moveClient = (id: number, d: number) => {   // read the current stage at click time, so two quick clicks move two stages
  const c = byId('clients', id); if (!c) return;
  const i = STAGES.findIndex(s => s[0] === c.stage);
  patch('clients', id, { stage: STAGES[clamp(i + d, 0, STAGES.length - 1)][0] });
};
function StatusChip({ i }: { i: Invoice }) {
  if (i.status === 'paid') return <span className="chip tag-good">✓ Paid</span>;
  if (invoiceOverdue(i)) return <span className="chip tag-bad">! Overdue</span>;
  if (i.status === 'sent') return <span className="chip tag-accent">Sent</span>;
  return <span className="chip">Draft</span>;
}

export function Business() {
  const t = today(), target = revenueTarget();
  const revenue = sum(S.data.transactions.filter(x => x.type === 'income' && x.category === REVENUE_CATEGORY && inYear(x.date)), x => x.amount);
  const unpaid = S.data.invoices.filter(i => i.status === 'sent'), overdue = unpaid.filter(invoiceOverdue);
  const pipe = S.data.clients.filter(c => ['lead', 'proposal'].includes(c.stage)), active = S.data.clients.filter(c => c.stage === 'active');
  const monthsLeft = inYear(t) ? 12 - fromIso(t).getMonth() : (t < `${YEAR}` ? 12 : 0);
  const need = Math.max(0, target - revenue);
  const invs = [...S.data.invoices].sort((a, b) => (b.issue_date || '').localeCompare(a.issue_date || '') || ord(b) - ord(a));
  return <>
    <div className="page-head"><div><h1>Business</h1><p>Clients, pipeline, invoices and revenue for {YEAR}.</p></div>
      <div className="row wrap"><YearStepper />
        <button className="btn" data-act="newInvoice" onClick={() => invoiceForm()}><Icon name="plus" /> Invoice</button>
        <button className="btn primary" data-act="newClient" onClick={() => clientForm()}><Icon name="plus" /> Client / lead</button></div></div>
    <div className="card mb">
      <div className="row between wrap" style={{ marginBottom: 10 }}>
        <div><div className="small muted">Revenue {YEAR} · income in “{REVENUE_CATEGORY}”</div>
          <div style={{ fontSize: 28, fontWeight: 600, letterSpacing: '-.02em' }} className="num">{money(revenue)} <span className="faint" style={{ fontSize: 16, fontWeight: 500 }}>of {money(target)}</span></div></div>
        <div className="right small muted">{need > 0 && monthsLeft ? <>About <b className="num" style={{ color: 'var(--text)' }}>{money(need / monthsLeft)}</b> a month to hit the target</> : need <= 0 && target ? <span className="chip tag-good">✓ Target reached</span> : null}<br /><a href="#/settings">Change target</a></div>
      </div>
      <Bar p={pct(revenue, target)} cls={'lg ' + (revenue >= target && target ? 'good' : '')} />
    </div>
    <div className="grid g4 keep2">
      <Stat label="Unpaid invoices" value={money(sum(unpaid, i => i.amount))} sub={`${unpaid.length} sent, awaiting payment`} />
      <Stat label="Overdue" value={money(sum(overdue, i => i.amount))} sub={overdue.length ? <span style={{ color: 'var(--bad)' }}>{overdue.length} past due date</span> : 'All on time'} />
      <Stat label="Open pipeline" value={money(sum(pipe, c => c.value))} sub={`${pipe.length} ${plural(pipe.length, 'lead')} and proposals`} />
      <Stat label="Active clients" value={active.length} sub={`${money(sum(active, c => c.value))} in active deals`} />
    </div>
    <div className="section-head"><h2>Pipeline</h2><span className="small faint hover-only">Drag a card to move it between stages</span></div>
    <div className="kanban mb">{STAGES.map(([k, l], si) => {
      const cs = S.data.clients.filter(c => c.stage === k);
      return <div className="kcol" key={k} {...dropZone('stage', k)}>
        <div className="kcol-head"><span>{l} · {cs.length}</span><span className="num">{cs.length ? compact(sum(cs, c => c.value)) : ''}</span></div>
        {cs.length ? cs.map(c => {
          const late = !!c.next_date && c.next_date < t && !['completed', 'lost'].includes(k);
          return <div className="kcard" key={kid(c)} {...draggable('clients', c.id)} data-act="editClient" data-id={c.id} onClick={() => clientForm(c)}>
            <b className="clip">{c.name}</b>{c.company ? <span className="small muted clip">{c.company}</span> : null}
            {c.value ? <span className="small num">{money(c.value)}</span> : null}
            {c.next_step || c.next_date ? <span className={`chip clip ${late ? 'tag-bad' : ''}`}>{late ? '! ' : ''}{c.next_date ? `${relDate(c.next_date)} · ` : ''}{c.next_step || 'Next step'}</span> : null}
            <span className="move">
              {si > 0 ? <button className="btn ghost sm icon" data-act="moveClient" data-id={c.id} data-v="-1" aria-label={`Move to ${STAGES[si - 1][1]}`} onClick={e => { e.stopPropagation(); moveClient(c.id, -1); }}><Icon name="left" /></button> : <span />}
              {si < STAGES.length - 1 ? <button className="btn ghost sm icon" data-act="moveClient" data-id={c.id} data-v="1" aria-label={`Move to ${STAGES[si + 1][1]}`} onClick={e => { e.stopPropagation(); moveClient(c.id, 1); }}><Icon name="right" /></button> : null}
            </span></div>;
        }) : (k === 'lead' ? <button className="kdrop clickable" data-act="newClient" style={{ background: 'none' }} onClick={() => clientForm()}>+ Add a lead</button> : <div className="kdrop">Drop here</div>)}
      </div>;
    })}</div>
    <div className="card">
      <div className="card-head"><h2>Invoices</h2><span className="small faint">Marking an invoice paid also adds it to Finance as income</span></div>
      <div className="table-wrap"><table>
        <thead><tr><th>#</th><th>Client</th><th className="right">Amount</th><th className="hide-sm">Issued</th><th>Due</th><th>Status</th><th /></tr></thead>
        <tbody>{invs.length ? invs.map(i => <tr key={kid(i)} className="clickable" data-act="editInvoice" data-id={i.id} onClick={() => invoiceForm(i)}>
          <td>{i.number || '—'}</td><td className="clip-cell">{clientName(i.client_id)}</td><td className="right num">{money(i.amount)}</td>
          <td className="num hide-sm">{i.issue_date ? fmt(i.issue_date) : '—'}</td><td className="num">{i.due_date ? fmt(i.due_date) : '—'}</td><td><StatusChip i={i} /></td>
          <td className="right">
            {i.status === 'draft' ? <button className="btn sm keep" data-act="invoiceSent" data-id={i.id} onClick={e => { e.stopPropagation(); patch('invoices', i.id, { status: 'sent' }); }}>Mark sent</button> : null}
            {i.status === 'sent' ? <button className="btn sm keep" data-act="invoicePaid" data-id={i.id} onClick={e => { e.stopPropagation(); recordInvoicePaid(i); }}>Mark paid</button> : null}
          </td></tr>)
          : <tr><td colSpan={7} className="empty center">No invoices yet.<br /><button className="btn" data-act="newInvoice" style={{ marginTop: 10 }} onClick={() => invoiceForm()}><Icon name="plus" /> Create an invoice</button></td></tr>}</tbody>
      </table></div>
    </div>
  </>;
}
