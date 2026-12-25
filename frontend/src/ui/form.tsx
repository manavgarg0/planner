// One form component for every "new / edit" pop-up. A form is described as a list of fields.
import { useEffect, useRef } from 'react';
import type { FormEvent } from 'react';
import { addDays, mondayOf, today } from '../lib/dates';
import { AREAS, MOD, areaColor } from '../lib/format';
import { grow } from './fields';
import { Icon } from './icons';
import { ModalHead, closeModal, openModal } from './modal';

type Opt = [string | number, string];
export interface FieldDef {
  k: string; label: string;
  type?: 'text' | 'number' | 'date' | 'time' | 'email' | 'tel' | 'textarea' | 'select' | 'seg' | 'area';
  required?: boolean; full?: boolean; big?: boolean; ph?: string; step?: string;
  /** A word after the label, in the same quiet style as "required". */
  hint?: string;
  default?: string | number;
  options?: Opt[]; groups?: { label: string; options: Opt[] }[];
  /** Date field with Today / Tomorrow / Next week / No date shortcuts. */
  quick?: boolean;
}
export type FormValues = Record<string, any>;
interface FormConfig { title: string; fields: FieldDef[]; values?: FormValues; onSave: (v: FormValues) => void; onDelete?: (() => void) | false | 0 | null; saveLabel?: string }

export function openForm(cfg: FormConfig) { openModal(() => <FormModal {...cfg} />); }

function Field({ f, v }: { f: FieldDef; v: unknown }) {
  const val = String(v ?? f.default ?? '');
  const cls = `field ${f.full ? 'full' : ''}`;
  const label = <>{f.label}{f.required ? <> <i>required</i></> : f.hint ? <> <i>{f.hint}</i></> : null}</>;
  if (f.type === 'textarea') {
    return <label className={cls} data-f={f.k}><span className="flabel">{label}</span>
      <textarea name={f.k} data-grow="" placeholder={f.ph} defaultValue={val} ref={el => { if (el) grow(el); }} onInput={e => grow(e.currentTarget)} /></label>;
  }
  if (f.type === 'select') {
    const opt = ([ov, ol]: Opt) => <option key={String(ov)} value={String(ov)}>{ol}</option>;
    return <label className={cls} data-f={f.k}><span className="flabel">{label}</span>
      <select name={f.k} defaultValue={val}>{f.groups ? f.groups.map(g => <optgroup key={g.label} label={g.label}>{g.options.map(opt)}</optgroup>) : (f.options || []).map(opt)}</select></label>;
  }
  if (f.type === 'seg' || f.type === 'area') {
    const opts: Opt[] = f.type === 'area' ? AREAS.map(a => [a, a]) : (f.options || []);
    return <div className={cls} data-f={f.k} role="radiogroup" aria-label={f.label}><span className="flabel">{label}</span>
      <div><div className={f.type === 'area' ? 'radio-chips' : 'seg radio'}>{opts.map(([ov, ol]) =>
        <label key={String(ov)}><input type="radio" name={f.k} value={String(ov)} defaultChecked={String(ov) === val} />
          <span>{f.type === 'area' ? <i className="dot" style={{ background: areaColor(String(ov)) }} /> : null}{ol}</span></label>)}</div></div></div>;
  }
  const pick = (q: string, el: HTMLElement) => {
    const inp = el.closest('.field')!.querySelector('input')!;
    inp.value = q === '' ? '' : q === 'w' ? addDays(mondayOf(today()), 7) : addDays(today(), +q);
    inp.focus();
  };
  return <div className={cls} data-f={f.k}><label className="flabel" htmlFor={`f-${f.k}`}>{label}</label>
    <input id={`f-${f.k}`} className={f.big ? 'title-input' : undefined} type={f.type || 'text'} name={f.k} defaultValue={val} step={f.step} placeholder={f.ph} autoComplete="off" />
    {f.quick ? <div className="quick">{([['0', 'Today'], ['1', 'Tomorrow'], ['w', 'Next week'], ['', 'No date']] as const).map(([q, l]) =>
      <button key={l} type="button" className="chip" data-act="pickDate" data-v={q} onClick={e => pick(q, e.currentTarget)}>{l}</button>)}</div> : null}</div>;
}

function FormModal({ title, fields, values = {}, onSave, onDelete, saveLabel = 'Save' }: FormConfig) {
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    const t = setTimeout(() => {
      const el = ref.current?.querySelector<HTMLInputElement>('input:not([type=radio]),select,textarea');
      el?.focus(); if (el?.type === 'text') el.select();
    }, 30);
    return () => clearTimeout(t);
  }, []);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const form = ref.current!, out: FormValues = {};
    for (const f of fields) {
      const el = form.elements.namedItem(f.k) as { value?: string } | null;
      const raw = String(el?.value ?? '').trim();
      out[f.k] = f.type === 'number' ? (raw === '' ? null : Number(raw)) : (raw === '' ? null : raw);
    }
    const missing = fields.find(f => f.required && out[f.k] == null);
    if (missing) {
      const box = form.querySelector<HTMLElement>(`[data-f="${missing.k}"]`)!;
      box.classList.remove('invalid'); void box.offsetWidth; box.classList.add('invalid');   // restart the shake
      box.querySelector<HTMLElement>('input,select,textarea')?.focus();
      return;
    }
    closeModal();
    onSave(out);
  };
  return (
    <form noValidate ref={ref} onSubmit={submit} onInput={e => (e.target as Element).closest('.field')?.classList.remove('invalid')}>
      <ModalHead title={title} />
      <div className="modal-body"><div className="fields">{fields.map(f => <Field key={f.k} f={f} v={values[f.k]} />)}</div></div>
      <div className="modal-foot">
        <div>{onDelete ? <button type="button" className="btn ghost danger" data-role="delete" onClick={() => { closeModal(); onDelete(); }}><Icon name="trash" /> Delete</button> : null}</div>
        <div className="row">
          <button type="button" className="btn ghost" data-act="closeModal" onClick={closeModal}>Cancel</button>
          <button type="submit" className="btn primary">{saveLabel} <kbd style={{ background: 'transparent', borderColor: 'rgba(255,255,255,.35)', color: '#fff' }}>{MOD}↵</kbd></button>
        </div>
      </div>
    </form>
  );
}
