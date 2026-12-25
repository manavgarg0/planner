// The "new / edit" pop-up for each kind of thing in the planner.
import { REPEATS, addDays, today } from './lib/dates';
import { STAGES } from './lib/format';
import { S, UI, YEAR, budgetType, create, patch, patchUndo, recordInvoicePaid, revenueTarget, setSetting, softDelete } from './lib/store';
import { money } from './lib/format';
import type { Client, Goal, Habit, Invoice, KeyResult, PlanEvent, Savings, Task, Tx } from './lib/types';
import { openForm } from './ui/form';
import type { FormValues } from './ui/form';

type Opt = [string | number, string];
const prioOpts: Opt[] = [[1, 'High'], [2, 'Normal'], [3, 'Low']];

export function taskForm(t: Partial<Task> = {}) {
  const goals: Opt[] = [['', '— none —'], ...S.data.goals.filter(g => (g.year || YEAR) === YEAR || g.id === t.goal_id).map(g => [g.id, g.title] as Opt)];
  openForm({
    title: t.id ? 'Edit to-do' : 'New to-do', values: t,
    fields: [
      { k: 'title', label: 'To-do', required: true, full: true, big: true, ph: 'What needs doing?' },
      { k: 'due_date', label: 'Due date', type: 'date', quick: true, full: true },
      { k: 'due_time', label: 'Time', type: 'time' },
      { k: 'repeat', label: 'Repeats', type: 'select', options: REPEATS },
      { k: 'priority', label: 'Priority', type: 'seg', options: prioOpts, default: 2 },
      { k: 'goal_id', label: 'Linked goal', type: 'select', options: goals },
      { k: 'area', label: 'Area', type: 'area', default: UI.taskArea || 'Personal', full: true },
      { k: 'notes', label: 'Notes', type: 'textarea', full: true },
    ],
    onSave: v => {
      v.priority = +v.priority || 2; v.goal_id = v.goal_id ? +v.goal_id : null;
      if (v.repeat && !v.due_date) v.due_date = today();   // something that repeats needs a day to start from
      if (t.id) patch('tasks', t.id, v); else create('tasks', v);
    },
    onDelete: t.id && (() => softDelete('tasks', t.id!, 'To-do')),
  });
}
export function eventForm(e: Partial<PlanEvent> = {}) {
  openForm({
    title: e.id ? 'Edit event' : 'New event', values: e,
    fields: [
      { k: 'title', label: 'Event', required: true, full: true, big: true, ph: 'What is happening?' },
      { k: 'date', label: 'Date', type: 'date', required: true, default: e.date || today(), full: true },
      { k: 'start_time', label: 'Starts', type: 'time' },
      { k: 'end_time', label: 'Ends', type: 'time' },
      { k: 'repeat', label: 'Repeats', type: 'select', options: REPEATS },
      { k: 'repeat_until', label: 'Until', type: 'date', hint: 'optional' },
      { k: 'area', label: 'Area', type: 'area', default: 'Personal', full: true },
      { k: 'notes', label: 'Notes', type: 'textarea', full: true },
    ],
    onSave: v => { if (!v.repeat) v.repeat_until = null; if (e.id) patch('events', e.id, v); else create('events', v); },
    onDelete: e.id && (() => softDelete('events', e.id!, 'Event')),
  });
}
export function goalForm(g: Partial<Goal> = {}) {
  openForm({
    title: g.id ? 'Edit goal' : `New goal for ${YEAR}`, values: g,
    fields: [
      { k: 'title', label: 'Goal', required: true, full: true, big: true, ph: 'e.g. Run a half marathon' },
      { k: 'area', label: 'Area', type: 'area', default: 'Personal', full: true },
      { k: 'status', label: 'Status', type: 'seg', options: [['active', 'Active'], ['done', 'Achieved'], ['dropped', 'Dropped']], default: 'active', full: true },
      { k: 'why', label: 'Why it matters', full: true },
      { k: 'description', label: 'Notes / plan', type: 'textarea', full: true },
    ],
    onSave: v => { if (g.id) patch('goals', g.id, v); else create('goals', { ...v, sort: S.data.goals.length + 1, year: YEAR }); },
    onDelete: g.id && (() => softDelete('goals', g.id!, 'Goal')),
  });
}
export function krForm(k: Partial<KeyResult> = {}) {
  openForm({
    title: k.id ? 'Edit key result' : 'New key result', values: k,
    fields: [
      { k: 'title', label: 'Key result', required: true, full: true, big: true, ph: 'e.g. Sign 3 retainer clients' },
      { k: 'quarter', label: 'Quarter', type: 'seg', options: [[1, 'Q1'], [2, 'Q2'], [3, 'Q3'], [4, 'Q4']], default: UI.goalQ || 1, full: true },
      { k: 'target', label: 'Target', type: 'number', step: 'any', required: true, default: 1 },
      { k: 'current', label: 'Current', type: 'number', step: 'any', default: 0 },
      { k: 'unit', label: 'Unit', ph: 'books, ₹, runs…', full: true },
    ],
    onSave: v => { v.quarter = +v.quarter || 1; v.goal_id = k.goal_id; if (k.id) patch('key_results', k.id, v); else create('key_results', v); },
    onDelete: k.id && (() => softDelete('key_results', k.id!, 'Key result')),
  });
}
export function habitForm(h: Partial<Habit> = {}) {
  openForm({
    title: h.id ? 'Edit habit' : 'New habit', values: h,
    fields: [
      { k: 'name', label: 'Habit', required: true, full: true, big: true, ph: 'e.g. Walk 8,000 steps' },
      { k: 'target_per_week', label: 'Days per week', type: 'seg', options: [1, 2, 3, 4, 5, 6, 7].map(n => [n, String(n)] as Opt), default: 7, full: true },
      { k: 'area', label: 'Area', type: 'area', default: 'Health', full: true },
      ...(h.id ? [{ k: 'archived', label: 'Status', type: 'seg' as const, options: [[0, 'Active'], [1, 'Archived']] as Opt[], default: 0, full: true }] : []),
    ],
    onSave: v => {
      v.target_per_week = +v.target_per_week || 7; if (v.archived != null) v.archived = +v.archived;
      if (h.id) patch('habits', h.id, v); else create('habits', { ...v, sort: S.data.habits.length + 1 });
    },
    onDelete: h.id && (() => softDelete('habits', h.id!, 'Habit')),
  });
}
export function txForm(t: Partial<Tx> = {}) {
  const of = (type: string) => S.data.budgets.filter(b => b.type === type).map(b => [b.category, b.category] as Opt);
  const groups = [{ label: 'Expense', options: of('expense') }, { label: 'Income', options: of('income') }];
  if (t.category && !budgetType(t.category)) groups.push({ label: 'Other', options: [[t.category, t.category]] });
  openForm({
    title: t.id ? 'Edit transaction' : 'New transaction', values: t,
    fields: [
      { k: 'amount', label: 'Amount (₹)', type: 'number', step: 'any', required: true, big: true, ph: '0' },
      { k: 'date', label: 'Date', type: 'date', required: true, default: today() },
      { k: 'category', label: 'Category', type: 'select', groups, full: true },
      { k: 'description', label: 'Description', full: true },
      { k: 'account', label: 'Account / method', ph: 'UPI, HDFC card, cash…', full: true },
    ],
    onSave: v => { v.type = budgetType(v.category) || t.type || 'expense'; if (t.id) patch('transactions', t.id, v); else create('transactions', v); },
    onDelete: t.id && (() => softDelete('transactions', t.id!, 'Transaction')),
  });
}
export function savingsForm(s: Partial<Savings> = {}) {
  openForm({
    title: s.id ? 'Edit savings goal' : 'New savings goal', values: s,
    fields: [
      { k: 'name', label: 'Name', required: true, full: true, big: true },
      { k: 'target', label: 'Target (₹)', type: 'number', required: true },
      { k: 'saved', label: 'Saved so far (₹)', type: 'number', default: 0 },
      { k: 'deadline', label: 'Deadline', type: 'date', full: true },
    ],
    onSave: v => { if (s.id) patch('savings_goals', s.id, v); else create('savings_goals', v); },
    onDelete: s.id && (() => softDelete('savings_goals', s.id!, 'Savings goal')),
  });
}
export function addSavingForm(s: Savings) {
  openForm({
    title: `Add to ${s.name}`, saveLabel: 'Add',
    fields: [{ k: 'amount', label: 'Amount (₹)', type: 'number', required: true, big: true, full: true, ph: '0' }],
    onSave: v => patchUndo('savings_goals', s.id, { saved: (+s.saved || 0) + v.amount }, `${money(v.amount)} added to ${s.name}`),
  });
}
export function clientForm(c: Partial<Client> = {}) {
  openForm({
    title: c.id ? 'Edit client' : 'New client / lead', values: c,
    fields: [
      { k: 'name', label: 'Contact name', required: true, big: true },
      { k: 'company', label: 'Company' },
      { k: 'stage', label: 'Stage', type: 'seg', options: STAGES, default: 'lead', full: true },
      { k: 'value', label: 'Deal value (₹)', type: 'number', full: true },
      { k: 'next_step', label: 'Next step', ph: 'e.g. Send proposal' },
      { k: 'next_date', label: 'Next step date', type: 'date' },
      { k: 'email', label: 'Email', type: 'email' },
      { k: 'phone', label: 'Phone', type: 'tel' },
      { k: 'notes', label: 'Notes', type: 'textarea', full: true },
    ],
    onSave: v => { if (c.id) patch('clients', c.id, v); else create('clients', v); },
    onDelete: c.id && (() => softDelete('clients', c.id!, 'Client')),
  });
}
export function invoiceForm(i: Partial<Invoice> = {}) {
  const n = S.data.invoices.length + 1;
  openForm({
    title: i.id ? 'Edit invoice' : 'New invoice', values: i,
    fields: [
      { k: 'amount', label: 'Amount (₹)', type: 'number', required: true, big: true, ph: '0' },
      { k: 'number', label: 'Invoice #', default: `INV-${new Date().getFullYear()}-${String(n).padStart(3, '0')}` },
      { k: 'client_id', label: 'Client', type: 'select', full: true, options: [['', '— none —'], ...S.data.clients.map(c => [c.id, c.company ? `${c.name} (${c.company})` : c.name] as Opt)] },
      { k: 'status', label: 'Status', type: 'seg', options: [['draft', 'Draft'], ['sent', 'Sent'], ['paid', 'Paid']], default: 'draft', full: true },
      { k: 'issue_date', label: 'Issue date', type: 'date', default: today() },
      { k: 'due_date', label: 'Due date', type: 'date', default: addDays(today(), 15) },
    ],
    onSave: (v: FormValues) => {
      v.client_id = v.client_id ? +v.client_id : null;
      const wasPaid = i.status === 'paid';
      const row = i.id ? patch('invoices', i.id, v) : create('invoices', v);
      if (row && v.status === 'paid' && !wasPaid) recordInvoicePaid(row);
    },
    onDelete: i.id && (() => softDelete('invoices', i.id!, 'Invoice')),
  });
}
/** The revenue target for one year, changed from the Business page. */
export function targetForm(year: number) {
  openForm({
    title: `Revenue target for ${year}`, values: { target: revenueTarget(year) || '' },
    fields: [{ k: 'target', label: 'Target (₹)', type: 'number', big: true, full: true, ph: '0' }],
    onSave: v => setSetting(`revenue_target:${year}`, v.target ?? 0),
  });
}
