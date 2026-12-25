import { useState } from 'react';
import { fmt, fromIso, relDate, today } from '../lib/dates';
import { REVENUE_CATEGORY, STAGES, clamp, compact, money, pct, plural, sum } from '../lib/format';
import { S, UI, byId, clientName, invoiceOverdue, kid, ord, patch, patchUndo, recordInvoicePaid, refresh, revenueTarget } from '../lib/store';
import type { Client, Invoice } from '../lib/types';
import { clientForm, invoiceForm, targetForm } from '../forms';
import { Bar, Summary, YearStepper } from '../ui/bits';
import { draggable, dropZone } from '../ui/dnd';
import { Icon } from '../ui/icons';

const CLOSED = ['completed', 'lost'];   // stages that are finished: folded away until asked for
const moveClient = (id: number, d: number) => {   // read the current stage at click time, so two quick clicks move two stages
  const c = byId('clients', id); if (!c) return;
  const [stage, name] = STAGES[clamp(STAGES.findIndex(s => s[0] === c.stage) + d, 0, STAGES.length - 1)];
  if (stage !== c.stage) patchUndo('clients', id, { stage }, `Moved to ${name}`);
};
function StatusChip({ i }: { i: Invoice }) {
  if (i.status === 'paid') return <span className="chip tag-good">✓ Paid</span>;
  if (invoiceOverdue(i)) return <span className="chip tag-bad">! Overdue</span>;
  if (i.status === 'sent') return <span className="chip tag-accent">Sent</span>;
  return <span className="chip">Draft</span>;
}
function ClientCard({ c, si }: { c: Client; si: number }) {
  const live = !CLOSED.includes(c.stage), late = live && !!c.next_date && c.next_date < today();
  return (
    <div className="kcard" {...draggable('clients', c.id)} data-act="editClient" data-id={c.id} onClick={() => clientForm(c)}>
      <b className="clip">{c.name}</b>{c.company ? <span className="small muted clip">{c.company}</span> : null}
      {c.value ? <span className="small num">{money(c.value)}</span> : null}
      {live && (c.next_step || c.next_date) ? <span className={`next small ${late ? 'late' : ''}`}>{c.next_date ? <b>{relDate(c.next_date)}</b> : null}{c.next_date && c.next_step ? ' · ' : ''}{c.next_step}</span> : null}
      <span className="move">
        {si > 0 ? <button className="btn ghost sm icon" data-act="moveClient" data-id={c.id} data-v="-1" aria-label={`Move to ${STAGES[si - 1][1]}`} onClick={e => { e.stopPropagation(); moveClient(c.id, -1); }}><Icon name="left" /></button> : <span />}
        {si < STAGES.length - 1 ? <button className="btn ghost sm icon" data-act="moveClient" data-id={c.id} data-v="1" aria-label={`Move to ${STAGES[si + 1][1]}`} onClick={e => { e.stopPropagation(); moveClient(c.id, 1); }}><Icon name="right" /></button> : null}
      </span></div>
  );
}

export function Business() {
  const t = today(), Y = UI.bizYear, target = revenueTarget(Y);
  const [showClosed, setShowClosed] = useState(false);
  const revenue = sum(S.data.transactions.filter(x => x.type === 'income' && x.category === REVENUE_CATEGORY && x.date.startsWith(String(Y))), x => x.amount);
  const unpaid = S.data.invoices.filter(i => i.status === 'sent'), overdue = unpaid.filter(invoiceOverdue);
  const pipe = S.data.clients.filter(c => ['lead', 'proposal'].includes(c.stage)), active = S.data.clients.filter(c => c.stage === 'active');
  const monthsLeft = t.startsWith(String(Y)) ? 12 - fromIso(t).getMonth() : (t < String(Y) ? 12 : 0);
  const need = Math.max(0, target - revenue);
  const invs = [...S.data.invoices].sort((a, b) => (b.issue_date || '').localeCompare(a.issue_date || '') || ord(b) - ord(a));
  const inStage = (k: string) => S.data.clients.filter(c => c.stage === k);
  const stages = STAGES.map(([k, l], si) => ({ k, l, si })).filter(s => showClosed || !CLOSED.includes(s.k));
  return <>
    <div className="page-head"><h1>Business</h1>
      <div className="row wrap">
        <button className="btn" data-act="newInvoice" onClick={() => invoiceForm()}><Icon name="plus" /> Invoice</button>
        <button className="btn primary" data-act="newClient" onClick={() => clientForm()}><Icon name="plus" /> Client / lead</button></div></div>
    <div className="card mb">
      <div className="row between wrap" style={{ marginBottom: target ? 10 : 0 }}>
        <div><div className="row small muted" style={{ gap: 4 }} data-tip={`Income recorded in “${REVENUE_CATEGORY}”`}>Revenue <YearStepper year={Y} onChange={y => { UI.bizYear = clamp(y, 2000, 2100); refresh(); }} /></div>
          <div style={{ fontSize: 28, fontWeight: 600, letterSpacing: '-.02em' }} className="num">{money(revenue)}{target ? <span className="faint" style={{ fontSize: 16, fontWeight: 500 }}> of {money(target)}</span> : null}</div></div>
        <div className="right small muted">{need > 0 && monthsLeft && target ? <>About <b className="num" style={{ color: 'var(--text)' }}>{money(need / monthsLeft)}</b> a month to hit the target<br /></> : need <= 0 && target ? <><span className="chip tag-good">✓ Target reached</span><br /></> : null}
          <button className="link" data-act="setTarget" onClick={() => targetForm(Y)}>{target ? 'Change target' : 'Set a target'}</button></div>
      </div>
      {target ? <Bar p={pct(revenue, target)} cls={'lg ' + (revenue >= target ? 'good' : '')} /> : null}
    </div>
    <Summary items={[
      { label: 'Unpaid invoices', value: money(sum(unpaid, i => i.amount)), sub: overdue.length ? <span style={{ color: 'var(--bad)' }}>{money(sum(overdue, i => i.amount))} overdue</span> : unpaid.length ? 'All on time' : '' },
      { label: 'Open pipeline', value: money(sum(pipe, c => c.value)), sub: `${pipe.length} ${plural(pipe.length, 'lead')} and proposals` },
      { label: 'Active clients', value: active.length, sub: active.length ? `${money(sum(active, c => c.value))} in active deals` : '' },
    ]} />
    <div className="section-head"><h2>Pipeline</h2>
      {showClosed ? <button className="btn ghost sm" data-act="toggleClosed" onClick={() => setShowClosed(false)}>Hide completed and lost</button> : null}</div>
    <div className="kanban">{stages.map(({ k, l, si }) => {
      const cs = inStage(k);
      return <div className="kcol" key={k} {...dropZone('stage', k)}>
        <div className="kcol-head"><span>{l} · {cs.length}</span><span className="num">{cs.length ? compact(sum(cs, c => c.value)) : ''}</span></div>
        {cs.length ? cs.map(c => <ClientCard key={kid(c)} c={c} si={si} />)
          : (k === 'lead' ? <button className="kdrop clickable" data-act="newClient" style={{ background: 'none' }} onClick={() => clientForm()}>+ Add a lead</button> : <div className="kdrop">Drop here</div>)}
      </div>;
    })}</div>
    {showClosed ? null : <div className="closed-row">{STAGES.filter(s => CLOSED.includes(s[0])).map(([k, l]) => {
      const cs = inStage(k);
      return <button key={k} className="kclosed" data-act="toggleClosed" {...dropZone('stage', k)} onClick={() => setShowClosed(true)}>
        <span>{l} · {cs.length}</span><span className="num">{cs.length ? compact(sum(cs, c => c.value)) : ''}</span></button>;
    })}</div>}
    <div className="card" style={{ marginTop: 16 }}>
      <div className="card-head"><h2>Invoices</h2></div>
      <div className="table-wrap"><table className="fit">
        <thead><tr><th className="hide-sm">#</th><th>Client</th><th className="right">Amount</th><th className="hide-sm">Issued</th><th className="hide-sm">Due</th><th>Status</th><th className="hide-sm" /></tr></thead>
        <tbody>{invs.length ? invs.map(i => <tr key={kid(i)} className="clickable" data-act="editInvoice" data-id={i.id} onClick={() => invoiceForm(i)}>
          <td className="hide-sm">{i.number || '—'}</td><td className="clip-cell">{clientName(i.client_id)}<div className="small faint only-sm clip">{[i.number, i.due_date ? `due ${fmt(i.due_date)}` : ''].filter(Boolean).join(' · ')}</div></td><td className="right num">{money(i.amount)}</td>
          <td className="num hide-sm">{i.issue_date ? fmt(i.issue_date) : '—'}</td><td className="num hide-sm">{i.due_date ? fmt(i.due_date) : '—'}</td><td><StatusChip i={i} /></td>
          <td className="right hide-sm">
            {i.status === 'draft' ? <button className="btn sm keep" data-act="invoiceSent" data-id={i.id} onClick={e => { e.stopPropagation(); patch('invoices', i.id, { status: 'sent' }); }}>Mark sent</button> : null}
            {i.status === 'sent' ? <button className="btn sm keep" data-act="invoicePaid" data-id={i.id} onClick={e => { e.stopPropagation(); recordInvoicePaid(i); }}>Mark paid</button> : null}
          </td></tr>)
          : <tr><td colSpan={7} className="empty center">No invoices yet.<br /><button className="btn" data-act="newInvoice" style={{ marginTop: 10 }} onClick={() => invoiceForm()}><Icon name="plus" /> Create an invoice</button></td></tr>}</tbody>
      </table></div>
    </div>
  </>;
}
