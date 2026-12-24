import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { login } from '../lib/store';

/** Shown by the hosted planner until the right password is entered. */
export function Login() {
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    document.body.classList.add('locked');
    const t = setTimeout(() => input.current?.focus(), 30);
    return () => { document.body.classList.remove('locked'); clearTimeout(t); };
  }, []);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const el = input.current!; if (!el.value) return el.focus();
    setBusy(true); setError('');
    try { await login(el.value); }
    catch (err) { setError((err as Error).message); setBusy(false); el.select(); }
  };
  return (
    <div id="login">
      <form className="login-card" noValidate onSubmit={submit}>
        <div className="brand"><b>Planner</b></div>
        <div><h1>Welcome back</h1><p className="muted" style={{ marginTop: 4 }}>Enter your password to open your planner.</p></div>
        <input type="text" name="username" autoComplete="username" defaultValue="planner" hidden readOnly />
        <label className="field"><span className="flabel">Password</span><input ref={input} type="password" name="password" autoComplete="current-password" /></label>
        <p className="login-error" role="alert">{error}</p>
        <button className="btn primary" type="submit" disabled={busy}>{busy ? 'Checking…' : 'Log in'}</button>
      </form>
    </div>
  );
}
