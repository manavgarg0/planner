// Short messages at the bottom of the screen, optionally with one action (usually Undo).
export interface Toast { id: number; msg: string; action?: string; kind?: string; out?: boolean; run?: () => void }
interface Options { action?: string; onAction?: () => void; kind?: string; ms?: number }

let list: Toast[] = [];
let seq = 0;
let lastUndo: (() => void) | null = null;
const subs = new Set<() => void>();
const emit = () => subs.forEach(f => f());

export const subscribeToasts = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export const getToasts = () => list;

export function toast(msg: string, { action, onAction, kind = '', ms }: Options = {}) {
  const id = ++seq;
  let closed = false;
  const close = () => {
    if (closed) return; closed = true;
    if (lastUndo === run) lastUndo = null;
    list = list.map(t => t.id === id ? { ...t, out: true } : t); emit();
    setTimeout(() => { list = list.filter(t => t.id !== id); emit(); }, 200);
  };
  const run = () => { if (closed) return; onAction?.(); close(); };
  if (action) lastUndo = run;
  list = [...list, { id, msg, action, kind, run: action ? run : undefined }].slice(-3);
  emit();
  setTimeout(close, ms || (action ? 5500 : 2400));
}
/** Runs the most recent Undo, if one is still on offer. */
export function undoLast() { if (!lastUndo) return false; lastUndo(); return true; }
