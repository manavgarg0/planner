// Pop-ups. openModal(render) stacks one; its content is redrawn with the rest of the app,
// so a pop-up showing live data (a day, the health log) stays current.
import { useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { refresh } from '../lib/store';
import { Icon } from './icons';

interface Entry { id: number; render: () => ReactNode; wide?: boolean; closing?: boolean; prevFocus: Element | null }
let stack: Entry[] = [];
let seq = 0;

export function openModal(render: () => ReactNode, opts: { wide?: boolean } = {}) {
  stack = [...stack, { id: ++seq, render, wide: opts.wide, prevFocus: document.activeElement }];
  refresh();
}
export function closeModal() {
  const m = [...stack].reverse().find(x => !x.closing); if (!m) return;
  m.closing = true; refresh();
  setTimeout(() => { stack = stack.filter(x => x !== m); refresh(); }, 170);
  if (m.prevFocus instanceof HTMLElement && m.prevFocus.isConnected) m.prevFocus.focus({ preventScroll: true });
}
export const modalCount = () => stack.filter(m => !m.closing).length;

function Frame({ m }: { m: Entry }) {
  const ref = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(false);
  // Start the slide-in straight away; never wait on an animation frame that may not come.
  useLayoutEffect(() => { void ref.current?.offsetWidth; setShown(true); }, []);
  return (
    <div ref={ref} className={`modal-back ${shown && !m.closing ? 'in' : ''}`} style={m.closing ? { pointerEvents: 'none' } : undefined}
      onMouseDown={e => { if (e.target === e.currentTarget) closeModal(); }}>
      <div className={`modal ${m.wide ? 'wide' : ''}`} role="dialog" aria-modal="true">{m.render()}</div>
    </div>
  );
}
export function ModalHost() { return <>{stack.map(m => <Frame key={m.id} m={m} />)}</>; }

export function ModalHead({ title, sub }: { title: ReactNode; sub?: ReactNode }) {
  return (
    <div className="modal-head">
      <div><h2>{title}</h2>{sub ? <div className="small faint">{sub}</div> : null}</div>
      <button type="button" className="btn ghost icon sm" data-act="closeModal" aria-label="Close" onClick={closeModal}><Icon name="x" /></button>
    </div>
  );
}
/** Keeps Tab inside the top pop-up. */
export function trapTab(e: KeyboardEvent) {
  const boxes = document.querySelectorAll<HTMLElement>('.modal-back.in'); const box = boxes[boxes.length - 1]; if (!box) return;
  const els = [...box.querySelectorAll<HTMLElement>('button, [href], input:not([type=hidden]), select, textarea')].filter(x => !(x as HTMLButtonElement).disabled && x.offsetParent !== null);
  if (!els.length) return;
  const first = els[0], last = els[els.length - 1];
  if (!box.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
  else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
}
