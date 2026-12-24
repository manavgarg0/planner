import { MON3, MONTHS, fmt, monthRange, pad, today } from '../lib/dates';
import { compact, money, pct, sum } from '../lib/format';
import { S, UI, kid, ord, refresh, softDelete, txBetween } from '../lib/store';
import { budgetsModal } from '../dialogs';
import { addSavingForm, savingsForm, txForm } from '../forms';
import { Bar, Stat } from '../ui/bits';
import { BarChart, Legend } from '../ui/charts';
import { Icon } from '../ui/icons';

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
  const [a, b] = isYear ? [`${Y}-01-01`, `${Y}-12-31`] : monthRange(Y, m);
  const tx = txBetween(a, b).sort((x, y) => y.date.localeCompare(x.date) || ord(y) - ord(x));
  const inc = sum(tx.filter(x => x.type === 'income'), x => x.amount), exp = sum(tx.filter(x => x.type === 'expense'), x => x.amount);
  const mult = isYear ? 12 : 1;
  const expB = S.data.budgets.filter(x => x.type === 'expense');
  const spentBy = new Map<string, number>();
  for (const x of tx.filter(x => x.type === 'expense')) spentBy.set(x.category || '', (spentBy.get(x.category || '') || 0) + (+x.amount || 0));
  const unbudgeted = [...spentBy.keys()].filter(c => !expB.some(x => x.category === c));
  const totalBudget = sum(expB, x => x.monthly_amount) * mult;
  const incTarget = sum(S.data.budgets.filter(x => x.type === 'income'), x => x.monthly_amount) * mult;
  const monthly = MONTHS.map((_, i) => { const [s, e] = monthRange(Y, i); const t = txBetween(s, e); return [sum(t.filter(x => x.type === 'income'), x => x.amount), sum(t.filter(x => x.type === 'expense'), x => x.amount)]; });
  const label = isYear ? `${Y}` : `${MONTHS[m]} ${Y}`;
  const budgetRow = (cat: string, budget: number) => {
    const spent = spentBy.get(cat) || 0, over = budget > 0 && spent > budget;
    return <div key={cat} style={{ padding: '7px 0' }}>
      <div className="row between small" style={{ marginBottom: 4 }}><span>{cat}</span><span className="num"><b>{money(spent)}</b> <span className="faint">/ {budget ? money(budget) : 'no budget'}</span>{over ? <> <span className="chip tag-bad">! over</span></> : null}</span></div>
      <Bar p={budget ? pct(spent, budget) : (spent ? 1 : 0)} cls={over || (!budget && spent) ? 'bad' : ''} /></div>;
  };
  return <>
    <div className="page-head"><div><h1>Finance</h1><p>{label} · all amounts in ₹</p></div>
      <div className="row wrap">
        <div className="row" style={{ gap: 4 }}>
          <button className="btn icon" data-act="finNav" data-v="-1" aria-label={`Previous ${isYear ? 'year' : 'month'}`} data-tip="Previous  ←" onClick={() => finNav(-1)}><Icon name="left" /></button>
          <select data-change="finMonth" aria-label="Period" value={String(m)} onChange={e => { UI.finMonth = e.currentTarget.value === 'year' ? 'year' : +e.currentTarget.value; refresh(); }}>
            {MONTHS.map((mn, i) => <option key={i} value={i}>{mn} {Y}</option>)}<option value="year">Full year {Y}</option></select>
          <button className="btn icon" data-act="finNav" data-v="1" aria-label={`Next ${isYear ? 'year' : 'month'}`} data-tip="Next  →" onClick={() => finNav(1)}><Icon name="right" /></button>
        </div>
        <button className="btn" data-act="budgets" onClick={budgetsModal}>Edit budgets</button>
        <button className="btn primary" data-act="newTx" onClick={newTx}><Icon name="plus" /> Transaction</button>
      </div></div>
    <div className="grid g4 keep2 mb">
      <Stat label="Income" value={money(inc)} sub={incTarget ? `${Math.round(pct(inc, incTarget) * 100)}% of ${money(incTarget)} target` : ''} />
      <Stat label="Expenses" value={money(exp)} sub={totalBudget ? (exp > totalBudget ? <span style={{ color: 'var(--bad)' }}>{money(exp - totalBudget)} over budget</span> : `${money(totalBudget - exp)} left of ${money(totalBudget)}`) : ''} />
      <Stat label="Net savings" value={<span style={{ color: inc - exp >= 0 ? 'var(--good)' : 'var(--bad)' }}>{money(inc - exp)}</span>} sub="Income minus expenses" />
      <Stat label="Savings rate" value={inc ? `${Math.round((inc - exp) / inc * 100)}%` : '—'} sub="Share of income kept" />
    </div>
    <div className="grid g2 mb">
      <div className="card">
        <div className="card-head"><h2>Budget vs actual</h2><span className="small faint">{isYear ? 'Monthly budget × 12' : 'This month'}</span></div>
        {expB.map(x => budgetRow(x.category, x.monthly_amount * mult))}
        {unbudgeted.map(c => budgetRow(c, 0))}
        {!expB.length && !unbudgeted.length ? <div className="empty">No budget categories yet. <a href="#/finance" data-act="budgets" onClick={e => { e.preventDefault(); budgetsModal(); }}>Set up your budget</a></div> : null}
      </div>
      <div className="stack" style={{ gap: 16 }}>
        <div className="card">
          <div className="card-head"><h2>Income vs expenses, {Y}</h2><Legend items={[['Income', 'var(--series-1)'], ['Expenses', 'var(--series-2)']]} /></div>
          <BarChart labels={MON3} fmt={compact} series={[{ name: 'Income', color: 'var(--series-1)', values: monthly.map(x => x[0]) }, { name: 'Expenses', color: 'var(--series-2)', values: monthly.map(x => x[1]) }]}
            tips={monthly.map((x, i) => `${MONTHS[i]}\nIncome: ${money(x[0])}\nExpenses: ${money(x[1])}\nNet: ${money(x[0] - x[1])}`)} emptyText={`No ${Y} transactions yet.`} />
          <details className="small" style={{ marginTop: 8 }}><summary className="muted">Show as table</summary>
            <div className="table-wrap"><table className="num"><thead><tr><th>Month</th><th className="right">Income</th><th className="right">Expenses</th><th className="right">Net</th></tr></thead>
              <tbody>{monthly.map((x, i) => <tr key={i}><td>{MON3[i]}</td><td className="right">{money(x[0])}</td><td className="right">{money(x[1])}</td><td className="right">{money(x[0] - x[1])}</td></tr>)}</tbody></table></div></details>
        </div>
        <div className="card">
          <div className="card-head"><h2>Savings goals</h2><button className="btn ghost sm" data-act="newSavings" onClick={() => savingsForm()}><Icon name="plus" /> Add</button></div>
          {S.data.savings_goals.length ? S.data.savings_goals.map(s => { const p = pct(+s.saved || 0, +s.target || 0); return <div key={kid(s)} style={{ padding: '7px 0' }}>
            <div className="row between small" style={{ marginBottom: 4 }}>
              <span className="clickable" data-act="editSavings" data-id={s.id} onClick={() => savingsForm(s)}><b>{s.name}</b>{s.deadline ? <span className="faint"> · by {fmt(s.deadline, { day: 'numeric', month: 'short', year: 'numeric' })}</span> : null}</span>
              <span className="row"><span className="num">{money(s.saved)} <span className="faint">/ {money(s.target)}</span></span><button className="btn sm" data-act="addSaving" data-id={s.id} onClick={() => addSavingForm(s)}><Icon name="plus" /> Add</button></span></div>
            <Bar p={p} cls={p >= 1 ? 'good' : ''} /></div>; }) : <div className="empty">No savings goals yet.</div>}
        </div>
      </div>
    </div>
    <div className="card">
      <div className="card-head"><h2>Transactions · {label}</h2><span className="badge">{tx.length}</span></div>
      <div className="table-wrap"><table>
        <thead><tr><th>Date</th><th>Description</th><th>Category</th><th className="hide-sm">Account</th><th className="right">Amount</th><th /></tr></thead>
        <tbody>{tx.length ? tx.map(x => <tr key={kid(x)} className="clickable" data-act="editTx" data-id={x.id} onClick={() => txForm(x)}>
          <td className="num">{fmt(x.date)}</td><td className="clip-cell">{x.description || '—'}</td><td>{x.category || ''}</td><td className="muted hide-sm">{x.account || ''}</td>
          <td className="right num"><b>{x.type === 'income' ? '+' : '−'}{money(x.amount)}</b></td>
          <td className="right"><button className="btn ghost sm icon" data-act="delTx" data-id={x.id} aria-label="Delete" onClick={e => { e.stopPropagation(); softDelete('transactions', x.id, 'Transaction'); }}><Icon name="trash" /></button></td></tr>)
          : <tr><td colSpan={6} className="empty center">No transactions for {label} yet.<br /><button className="btn" data-act="newTx" style={{ marginTop: 10 }} onClick={newTx}><Icon name="plus" /> Add the first one</button></td></tr>}</tbody>
      </table></div>
    </div>
  </>;
}
