// The shape of the data the server sends. One interface per database table.
export interface Row {
  id: number;
  /** Stable key for a row drawn before the server has given it an id. */
  _key?: string;
  created_at?: string | null;
}
export interface Setting extends Row { key: string; value: string | null }
export interface Goal extends Row { title: string; area?: string | null; description?: string | null; why?: string | null; status?: string; sort?: number; year?: number | null }
export interface KeyResult extends Row { goal_id: number; quarter: number; title: string; target: number; current: number; unit?: string | null }
export interface Task extends Row { title: string; notes?: string | null; due_date?: string | null; priority?: number; status?: string; area?: string | null; goal_id?: number | null; done_at?: string | null; due_time?: string | null; repeat?: string | null; sort?: number | null }
export interface PlanEvent extends Row { title: string; date: string; start_time?: string | null; end_time?: string | null; area?: string | null; notes?: string | null; repeat?: string | null; repeat_until?: string | null }
export interface Habit extends Row { name: string; area?: string | null; target_per_week?: number; archived?: number; sort?: number }
export interface HabitLog extends Row { habit_id: number; date: string }
export interface HealthLog extends Row { date: string; sleep_hours?: number | null; water?: number | null; workout_min?: number | null; steps?: number | null; weight?: number | null; mood?: number | null; energy?: number | null; notes?: string | null }
export interface Journal extends Row { date: string; top1?: string | null; top2?: string | null; top3?: string | null; highlight?: string | null; gratitude?: string | null; notes?: string | null }
export interface Tx extends Row { date: string; type: string; category?: string | null; amount: number; description?: string | null; account?: string | null }
export interface Budget extends Row { category: string; type: string; monthly_amount: number }
export interface Savings extends Row { name: string; target: number; saved: number; deadline?: string | null }
export interface Client extends Row { name: string; company?: string | null; email?: string | null; phone?: string | null; stage: string; value?: number | null; next_step?: string | null; next_date?: string | null; notes?: string | null }
export interface Invoice extends Row { client_id?: number | null; number?: string | null; amount: number; issue_date?: string | null; due_date?: string | null; status: string; paid_date?: string | null }

export interface Data {
  settings: Setting[]; goals: Goal[]; key_results: KeyResult[]; tasks: Task[]; events: PlanEvent[];
  habits: Habit[]; habit_logs: HabitLog[]; health_logs: HealthLog[]; journal: Journal[];
  transactions: Tx[]; budgets: Budget[]; savings_goals: Savings[]; clients: Client[]; invoices: Invoice[];
}
export type Table = keyof Data;
export type RowOf<T extends Table> = Data[T][number];
export type ViewName = 'today' | 'calendar' | 'tasks' | 'goals' | 'habits' | 'journal' | 'finance' | 'business' | 'settings';
