import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { S, login, signinProblem } from '../lib/store';

const PROBLEMS: Record<string, string> = {
  cancelled: 'Sign-in was cancelled.',
  expired: 'That sign-in took too long, or was started in a different browser. Please try again.',
  failed: "Google sign-in didn't go through. Please try again.",
  unverified: "Google hasn't verified that email address yet.",
  not_allowed: "This planner is invite-only, and that Google account isn't on the list.",
  mismatch: 'That email address is linked to a different Google account.',
  setup: "Google sign-in isn't fully set up yet. The site's owner needs to add the OWNER_EMAIL setting, then redeploy.",
};

const GoogleLogo = () => (
  <svg viewBox="0 0 48 48" aria-hidden="true">
    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
  </svg>
);

/** Shown until someone signs in: with Google (each account has its own planner), with the owner's password, or either. */
export function Login() {
  const { google, password } = S.ways;
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [usePassword, setUsePassword] = useState(false);
  const showForm = password && (!google || usePassword);
  useEffect(() => {
    document.body.classList.add('locked');
    return () => { document.body.classList.remove('locked'); };
  }, []);
  useEffect(() => {
    if (!showForm) return;
    const t = setTimeout(() => input.current?.focus(), 30);
    return () => clearTimeout(t);
  }, [showForm]);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const el = input.current!; if (!el.value) return el.focus();
    setBusy(true); setError('');
    try { await login(el.value); }
    catch (err) { setError((err as Error).message); setBusy(false); el.select(); }
  };
  return (
    <div id="login">
      <div className="login-card">
        <div className="brand"><b>Planner</b></div>
        {google
          ? <div><h1>Sign in to your planner</h1><p className="muted" style={{ marginTop: 4 }}>Use your Google account. Each account gets its own private planner.</p></div>
          : <div><h1>Welcome back</h1><p className="muted" style={{ marginTop: 4 }}>Enter your password to open your planner.</p></div>}
        {google ? <>
          <a className="btn google" href="/api/auth/google/start" data-act="google"><GoogleLogo />Continue with Google</a>
          {signinProblem ? <p className="login-error" role="alert">{PROBLEMS[signinProblem] || PROBLEMS.failed}</p> : null}
        </> : null}
        {google && password && !usePassword
          ? <button type="button" className="login-alt" data-act="usePassword" onClick={() => setUsePassword(true)}>Use the owner password instead</button> : null}
        {showForm
          ? <form noValidate onSubmit={submit}>
            {google ? <div className="login-or">or</div> : null}
            <input type="text" name="username" autoComplete="username" defaultValue="planner" hidden readOnly />
            <label className="field"><span className="flabel">{google ? 'Owner password' : 'Password'}</span><input ref={input} type="password" name="password" autoComplete="current-password" /></label>
            <p className="login-error" role="alert">{error}</p>
            <button className={`btn ${google ? '' : 'primary'}`} type="submit" disabled={busy}>{busy ? 'Checking…' : 'Log in'}</button>
          </form> : null}
      </div>
    </div>
  );
}
