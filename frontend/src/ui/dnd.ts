// Drag and drop: to-dos and events onto days, clients between pipeline stages.
import type { DragEvent } from 'react';
import { relDate } from '../lib/dates';
import { STAGES } from '../lib/format';
import { byId, patchUndo } from '../lib/store';

type Kind = 'tasks' | 'events' | 'clients';
let drag: { kind: Kind; id: number } | null = null;
let over: HTMLElement | null = null;
const clearOver = () => { over?.classList.remove('drop-over'); over = null; };
const accepts = (zone: 'date' | 'stage') => !!drag && (zone === 'date' ? drag.kind !== 'clients' : drag.kind === 'clients');

export const draggable = (kind: Kind, id: number) => ({
  draggable: true, 'data-drag': `${kind}:${id}`,
  onDragStart: (e: DragEvent<HTMLElement>) => {
    e.stopPropagation();
    drag = { kind, id }; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', `${kind}:${id}`);
    const el = e.currentTarget; setTimeout(() => el.classList.add('dragging'), 0);
  },
  onDragEnd: () => { document.querySelectorAll('.dragging').forEach(x => x.classList.remove('dragging')); clearOver(); drag = null; },
});

export const dropZone = (zone: 'date' | 'stage', value: string) => ({
  'data-drop': `${zone}:${value}`,
  onDragOver: (e: DragEvent<HTMLElement>) => {
    if (!accepts(zone)) return;
    e.preventDefault(); e.dataTransfer.dropEffect = 'move';
    if (over !== e.currentTarget) { clearOver(); over = e.currentTarget; over.classList.add('drop-over'); }
  },
  onDragLeave: (e: DragEvent<HTMLElement>) => { if (over === e.currentTarget && !e.currentTarget.contains(e.relatedTarget as Node | null)) clearOver(); },
  onDrop: (e: DragEvent<HTMLElement>) => {
    if (!accepts(zone) || !drag) return;
    e.preventDefault();
    const { kind, id } = drag;
    document.querySelectorAll('.dragging').forEach(x => x.classList.remove('dragging')); clearOver(); drag = null;
    if (zone === 'date') {
      if (kind === 'tasks') { if (byId('tasks', id)?.due_date !== value) patchUndo('tasks', id, { due_date: value }, `Moved to ${relDate(value)}`); }
      else if (byId('events', id)?.date !== value) patchUndo('events', id, { date: value }, `Moved to ${relDate(value)}`);
    } else if (byId('clients', id)?.stage !== value) {
      patchUndo('clients', id, { stage: value }, `Moved to ${STAGES.find(s => s[0] === value)![1]}`);
    }
  },
});
