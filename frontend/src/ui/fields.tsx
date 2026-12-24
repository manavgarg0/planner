// Text fields that save themselves.
import { useEffect, useLayoutEffect, useRef } from 'react';
import type { InputHTMLAttributes, KeyboardEvent, TextareaHTMLAttributes } from 'react';

export const grow = (el: HTMLTextAreaElement) => { el.style.height = 'auto'; el.style.height = Math.max(el.scrollHeight + 2, 40) + 'px'; };

interface SyncedProps {
  /** The saved value. Shown whenever you are not in the middle of typing. */
  value: string | number | null | undefined;
  onSave: (text: string) => void;
  /** Also save shortly after you stop typing, not only when you leave the field. */
  auto?: boolean;
  multiline?: boolean;
}
type Passthrough = Omit<InputHTMLAttributes<HTMLInputElement> & TextareaHTMLAttributes<HTMLTextAreaElement>, 'value' | 'defaultValue' | 'onInput' | 'onBlur' | 'onChange'> & { [dataAttr: `data-${string}`]: string | number | undefined };

/**
 * A field bound to one saved value. Give it a `key` that names what it edits (for example the
 * date plus the field name): switching to another day then mounts a fresh field, and anything
 * still being typed in the old one is saved under the old day as it unmounts.
 */
export function Synced({ value, onSave, auto, multiline, ...rest }: SyncedProps & Passthrough) {
  const ref = useRef<HTMLInputElement & HTMLTextAreaElement>(null);
  const text = value == null ? '' : String(value);
  const sent = useRef(text);          // what the server has (or has been sent)
  const latest = useRef(text);        // what is in the box
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const save = useRef(onSave); save.current = onSave;

  const commit = () => {
    clearTimeout(timer.current); timer.current = undefined;
    if (latest.current !== sent.current) { sent.current = latest.current; save.current(latest.current); }
  };
  useLayoutEffect(() => {             // the saved value changed elsewhere: show it, unless you are typing here
    const el = ref.current; if (!el) return;
    if (document.activeElement !== el) { if (el.value !== text) el.value = text; sent.current = latest.current = text; }
    if (multiline) grow(el);
  }, [text, multiline]);
  useEffect(() => commit, []);        // leaving the page or switching day: save what was typed

  const props = {
    ...rest, ref, defaultValue: text,
    onInput: () => {
      const el = ref.current!; latest.current = el.value;
      if (multiline) grow(el);
      if (auto) { clearTimeout(timer.current); timer.current = setTimeout(commit, 700); }
    },
    onBlur: commit,
    onKeyDown: (e: KeyboardEvent) => { if (e.key === 'Enter' && !multiline) commit(); },
  };
  return multiline ? <textarea data-grow="" {...props} /> : <input {...props} />;
}
