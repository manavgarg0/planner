import { useState } from 'react';
import { MON3, MONTHS, fmt, monthRange, pad, today } from '../lib/dates';
import { compact, money, pct, plural, sum } from '../lib/format';
import { S, UI, kid, ord, refresh, softDelete, txBetween } from '../lib/store';
import { budgetsModal } from '../dialogs';
import { addSavingForm, savingsForm, txForm } from '../forms';
import { Bar, Summary } from '../ui/bits';
import { BarChart, Legend } from '../ui/charts';
import { Icon } from '../ui/icons';

const FIRST = 12;   // transactions shown before "Show all"

export function finNav(v: number) {
  if (UI.finMonth === 'year') UI.finYear += v;
  else { const d = new Date(UI.finYear, UI.finMonth + v, 1); UI.finYear = d.getFullYear(); UI.finMonth = d.getMonth(); }
  refresh();
}
/** A new transaction defaults to the month on screen when that is not the current month. */
export function newTx() {
  const m = UI.finMonth;
  txForm(m !== 'year' && S.view === 'finance' && !today().startsWith(`${UI.finYear}-${pad(m + 1)}`) ? { date: `${UI.finYear}-${pad(m + 1)}-01` } : {});
}

export function Finance() {
  const Y = UI.finYear, m = UI.finMonth, isYear = m === 'year';
  const label = isYear ? `${Y}` : `${MONTHS[m]} ${Y}`;
  const [all, setAll] = useState('');   // the period whose full list is showing
  const [a, b] = isYear ? [`${Y}-01-01`, `${Y}-12-31`] : monthRange(Y, m);
  const tx = txBetween(a, b).sort((x, y) => y.date.localeCompare(x.date) || ord(y) - ord(x));
  const shown = all === label ? tx : tx.slice(0, FIRST);
  const inc = sum(tx.filter(x => x.type === 'income'), x => x.amount), exp = sum(tx.filter(x => x.type === 'expense'), x => x.amount);
  const mult = isYear ? 12 : 1;
  const expB = S.data.budgets.filter(x => x.type === 'expense');
  const spentBy = new Map<string, number>();
  for (const x of tx.filter(x => x.type === 'expense')) spentBy.set(x.category || '', (spentBy.get(x.category || '') || 0) + (+x.amount || 0));
  const used = expB.filter(x => spentBy.get(x.category)), unused = expB.filter(x => !spentBy.get(x.category));
  const unbudgeted = [...spentBy.keys()].filter(c => !expB.some(x => x.category === c));
  const totalBudget = sum(expB, x => x.monthly_amount) * mult;
  const incTarget = sum(S.data.budgets.filter(x => x.type === 'income'), x => x.monthly_amount) * mult;
  const monthly = MONTHS.map((_, i) => { const [s, e] = monthRange(Y, i); const t = txBetween(s, e); return [sum(t.filter(x => x.type === 'income'), x => x.amount), sum(t.filter(x => x.type === 'expense'), x => x.amount)]; });
  const budgetRow = (cat: string, budget: number) => {
    const spent = spentBy.get(cat) || 0, over = budget > 0 && spent > budget;
    return <div key={cat} style={{ padding: '7px 0' }}>
      <div className="row between small" style={{ marginBottom: 4 }}><span>{cat}</span><span className="num"><b>{money(spent)}</b> <span className="faint">/ {budget ? money(budget) : 'no budget'}</span>{over ? <> <span className="chip tag-bad">! over</span></> : null}</span></div>
      <Bar p={budget ? pct(spent, budget) : (spent ? 1 : 0)} cls={over || (!budget && spent) ? 'bad' : ''} /></div>;
  };
  return <>
    <div className="page-head"><h1>Finance</h1>
      <div className="row wrap">
        <div className="row" style={{ gap: 4 }}>
          <button className="btn icon" data-act="finNav" data-v="-1" aria-label={`Previous ${isYear ? 'year' : 'month'}`} data-tip="Previous  ←" onClick={() => finNav(-1)}><Icon name="left" /></button>
          <select data-change="finMonth" aria-label="Period" value={String(m)} onChange={e => { UI.finMonth = e.currentTarget.value === 'year' ? 'year' : +e.currentTarget.value; refresh(); }}>
            {MONTHS.map((mn, i) => <option key={i} value={i}>{mn} {Y}</option>)}<option value="year">Full year {Y}</option></select>
          <button className="btn icon" data-act="finNav" data-v="1" aria-label={`Next ${isYear ? 'year' : 'month'}`} data-tip="Next  →" onClick={() => finNav(1)}><Icon name="right" /></button>
        </div>
        <button className="btn primary" data-act="newTx" onClick={newTx}><Icon name="plus" /> Transaction</button>
      </div></div>
    <Summary items={[
      { label: 'Income', value: money(inc), sub: incTarget ? `${Math.round(pct(inc, incTarget) * 100)}% of ${money(incTarget)} target` : '' },
      { label: 'Expenses', value: money(exp), sub: totalBudget ? (exp > totalBudget ? <span style={{ color: 'var(--bad)' }}>{money(exp - totalBudget)} over budget</span> : `${money(totalBudget - exp)} left of ${money(totalBudget)}`) : '' },
      { label: 'Net', value: <span style={{ color: inc - exp >= 0 ? 'var(--good)' : 'var(--bad)' }}>{money(inc - exp)}</span>, sub: inc ? `${Math.round((inc - exp) / inc * 100)}% of income kept` : '' },
    ]} />
    <div className="cols">
      <div className="card a-main">
        <div className="card-head"><h2>Transactions<span className="count">{tx.length}</span></h2></div>
        <div className="table-wrap"><table className="fit">
          <thead><tr><th>Date</th><th>Description</th><th className="hide-sm">Category</th><th className="hide-sm">Account</th><th className="right">Amount</th><th className="hide-sm" /></tr></thead>
          <tbody>{tx.length ? shown.map(x => <tr key={kid(x)} className="clickable" data-act="editTx" data-id={x.id} onClick={() => txForm(x)}>
            <td className="num">{fmt(x.date)}</td><td className="clip-cell">{x.description || x.category || '—'}{x.description ? <div className="small faint only-sm clip">{x.category}</div> : null}</td><td className="hide-sm">{x.category || ''}</td><td className="muted hide-sm">{x.account || ''}</td>
            <td className="right num"><b>{x.type === 'income' ? '+' : '−'}{money(x.amount)}</b></td>
            <td className="right hide-sm"><button className="btn ghost sm icon" data-act="delTx" data-id={x.id} aria-label="Delete" onClick={e => { e.stopPropagation(); softDelete('transactions', x.id, 'Transaction'); }}><Icon name="trash" /></button></td></tr>)
            : <tr><td colSpan={6} className="empty center">No transactions for {label} yet.<br /><button className="btn" data-act="newTx" style={{ marginTop: 10 }} onClick={newTx}><Icon name="plus" /> Add the first one</button></td></tr>}</tbody>
        </table></div>
        {tx.length > shown.length ? <button className="btn ghost sm show-all" data-act="allTx" onClick={() => setAll(label)}>Show all {tx.length}</button> : null}
      </div>
      <div className="a-side">
        <div className="card">
          <div className="card-head"><h2>Budget</h2><button className="btn ghost sm" data-act="budgets" onClick={budgetsModal}>Edit</button></div>
          {used.map(x => budgetRow(x.category, x.monthly_amount * mult))}
          {unbudgeted.map(c => budgetRow(c, 0))}
          {!expB.length && !unbudgeted.length ? <div className="empty">No budget categories yet. <a href="#/finance" data-act="budgets" onClick={e => { e.preventDefault(); budgetsModal(); }}>Set up your budget</a></div> : null}
          {unused.length ? (used.length || unbudgeted.length
            ? <details className="small" style={{ marginTop: 6 }}><summary className="muted" data-act="unusedBudgets">{unused.length} {plural(unused.length, 'category', 'categories')} with nothing spent</summary>{unused.map(x => budgetRow(x.category, x.monthly_amount * mult))}</details>
            : unused.map(x => budgetRow(x.category, x.monthly_amount * mult))) : null}
        </div>
        <div className="card">
          <div className="card-head"><h2>Savings goals</h2><button className="btn ghost sm" data-act="newSavings" onClick={() => savingsForm()}><Icon name="plus" /> Add</button></div>
          {S.data.savings_goals.length ? S.data.savings_goals.map(s => { const p = pct(+s.saved || 0, +s.target || 0); return <div key={kid(s)} style={{ padding: '7px 0' }}>
            <div className="row between small" style={{ marginBottom: 4 }}>
              <span className="clickable" data-act="editSavings" data-id={s.id} onClick={() => savingsForm(s)}><b>{s.name}</b>{s.deadline ? <span className="faint"> · by {fmt(s.deadline, { day: 'numeric', month: 'short', year: 'numeric' })}</span> : null}</span>
              <button className="btn sm" data-act="addSaving" data-id={s.id} onClick={() => addSavingForm(s)}><Icon name="plus" /> Add</button></div>
            <div className="small num" style={{ marginBottom: 4 }}>{money(s.saved)} <span className="faint">/ {money(s.target)}</span></div>
            <Bar p={p} cls={p >= 1 ? 'good' : ''} /></div>; }) : <div className="empty">No savings goals yet.</div>}
        </div>
      </div>
      <div className="card a-more">
        <div className="card-head"><h2>{Y} by month</h2><Legend items={[['Income', 'var(--series-1)'], ['Expenses', 'var(--series-2)']]} /></div>
        <BarChart labels={MON3} fmt={compact} series={[{ name: 'Income', color: 'var(--series-1)', values: monthly.map(x => x[0]) }, { name: 'Expenses', color: 'var(--series-2)', values: monthly.map(x => x[1]) }]}
          tips={monthly.map((x, i) => `${MONTHS[i]}\nIncome: ${money(x[0])}\nExpenses: ${money(x[1])}\nNet: ${money(x[0] - x[1])}`)} emptyText={`No ${Y} transactions yet.`} />
        <details className="small" style={{ marginTop: 8 }}><summary className="muted">Show as table</summary>
          <div className="table-wrap"><table className="num"><thead><tr><th>Month</th><th className="right">Income</th><th className="right">Expenses</th><th className="right">Net</th></tr></thead>
            <tbody>{monthly.map((x, i) => <tr key={i}><td>{MON3[i]}</td><td className="right">{money(x[0])}</td><td className="right">{money(x[1])}</td><td className="right">{money(x[0] - x[1])}</td></tr>)}</tbody></table></div></details>
      </div>
    </div>
  </>;
}
