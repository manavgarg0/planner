// Drag and drop: to-dos and events onto days, clients between pipeline stages, to-dos into a new order.
import type { DragEvent } from 'react';
import { relDate } from '../lib/dates';
import { STAGES } from '../lib/format';
import { byId, patchUndo, reorderTasks } from '../lib/store';
import type { Task } from '../lib/types';

type Kind = 'tasks' | 'events' | 'clients';
let drag: { kind: Kind; id: number } | null = null;
let over: HTMLElement | null = null;
const clearOver = () => { over?.classList.remove('drop-over', 'drop-before', 'drop-after'); over = null; };
const endDrag = () => { document.querySelectorAll('.dragging').forEach(x => x.classList.remove('dragging')); clearOver(); drag = null; };
const accepts = (zone: 'date' | 'stage') => !!drag && (zone === 'date' ? drag.kind !== 'clients' : drag.kind === 'clients');

export const draggable = (kind: Kind, id: number) => ({
  draggable: true, 'data-drag': `${kind}:${id}`,
  onDragStart: (e: DragEvent<HTMLElement>) => {
    e.stopPropagation();
    drag = { kind, id }; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', `${kind}:${id}`);
    const el = e.currentTarget; setTimeout(() => el.classList.add('dragging'), 0);
  },
  onDragEnd: endDrag,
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

/**
 * A to-do row in a list you can put in order: drop another to-do from the same list on it.
 * Dragging down puts it after this row, dragging up puts it before, and a line shows which.
 */
export const reorderTarget = (id: number, list: Task[]) => {
  const place = () => {
    if (!drag || drag.kind !== 'tasks' || drag.id === id) return 0;
    const from = list.findIndex(x => x.id === drag!.id), to = list.findIndex(x => x.id === id);
    return from < 0 || to < 0 ? 0 : from < to ? 1 : -1;
  };
  return {
    onDragOver: (e: DragEvent<HTMLElement>) => {
      const where = place(); if (!where) return;
      e.preventDefault(); e.dataTransfer.dropEffect = 'move';
      if (over !== e.currentTarget) { clearOver(); over = e.currentTarget; over.classList.add(where > 0 ? 'drop-after' : 'drop-before'); }
    },
    onDragLeave: (e: DragEvent<HTMLElement>) => { if (over === e.currentTarget && !e.currentTarget.contains(e.relatedTarget as Node | null)) clearOver(); },
    onDrop: (e: DragEvent<HTMLElement>) => {
      if (!place() || !drag) return;
      e.preventDefault();
      const dragged = drag.id; endDrag();
      reorderTasks(list, dragged, id);
    },
  };
};
