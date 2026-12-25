import { useRef } from 'react';
import type { ReactNode } from 'react';
import { LOCAL } from '../lib/format';
import { DENSITIES, LAYOUTS, STYLES } from '../lib/looks';
import type { StyleChoice } from '../lib/looks';
import { S, UI, alwaysDark, deleteAccount, logout, look, restoreBackup, setLook, setSetting, setTheme, speedCheck } from '../lib/store';
import { toast } from '../lib/toast';
import { shortcutsModal } from '../dialogs';
import { Synced } from '../ui/fields';

// Where the app and its database run, for the speed check.
const VERCEL_REGIONS: Record<string, string> = { iad1: 'Washington, D.C.', cle1: 'Cleveland', pdx1: 'Portland', sfo1: 'San Francisco', gru1: 'São Paulo', fra1: 'Frankfurt', lhr1: 'London', cdg1: 'Paris', dub1: 'Dublin', arn1: 'Stockholm', bom1: 'Mumbai', sin1: 'Singapore', hnd1: 'Tokyo', kix1: 'Osaka', icn1: 'Seoul', hkg1: 'Hong Kong', syd1: 'Sydney', cpt1: 'Cape Town', dxb1: 'Dubai' };
const DB_REGIONS: Record<string, [string, string]> = { 'us-east-1': ['N. Virginia', 'iad1'], 'us-east-2': ['Ohio', 'cle1'], 'us-west-2': ['Oregon', 'pdx1'], 'eu-central-1': ['Frankfurt', 'fra1'], 'eu-west-2': ['London', 'lhr1'], 'eu-west-1': ['Ireland', 'dub1'], 'ap-southeast-1': ['Singapore', 'sin1'], 'ap-southeast-2': ['Sydney', 'syd1'], 'ap-south-1': ['Mumbai', 'bom1'], 'ap-northeast-1': ['Tokyo', 'hnd1'], 'sa-east-1': ['São Paulo', 'gru1'] };

function SpeedCard() {
  const r = UI.speed;
  let body: ReactNode = null;
  if (r === 'checking') body = <p className="muted">Checking…</p>;
  else if (r && 'error' in r) body = <p style={{ color: 'var(--bad)' }}>{r.error}</p>;
  else if (r) {
    const db = DB_REGIONS[r.db_region], want = db?.[1];
    const app = !r.hosted ? 'This computer' : VERCEL_REGIONS[r.app_region] ? `${VERCEL_REGIONS[r.app_region]} (${r.app_region})` : (r.app_region || 'Unknown');
    const where = r.database === 'sqlite' ? 'A file on this computer' : db ? `${db[0]} (${r.db_region})` : (r.db_region || 'Postgres');
    const far = r.hosted && r.db_ms > 25 && r.app_region !== want;
    body = <>
      <div className="shortcuts num">
        <span>This device to the app and back</span><b>{r.total} ms</b>
        <span>The app runs in</span><b>{app}</b>
        <span>The database is in</span><b>{where}</b>
        <span>App to database and back</span><b style={far ? { color: 'var(--bad)' } : undefined}>{r.db_ms} ms</b>
      </div>
      {far
        ? <div className="banner" style={{ margin: 0, background: 'var(--warn-soft)' }}><span><b>The app and the database are far apart.</b> Every save and load pays about {Math.round(r.db_ms)} ms for it. In Vercel open Settings → Functions → Function Region, choose <b>{want ? `${VERCEL_REGIONS[want]} (${want})` : 'the region closest to your database'}</b>, then redeploy.</span></div>
        : r.total > 500
          ? <p className="small muted">The app and database are close together. What remains is the distance from this device to the app, plus a short wake-up if the planner has been idle for a few minutes.</p>
          : <p className="small muted">This looks healthy.</p>}
    </>;
  }
  return <div className="card stack" style={{ gap: 14 }}>
    <div className="row between"><h2>Speed</h2><button className="btn sm" data-act="speedCheck" disabled={r === 'checking'} onClick={() => void speedCheck()}>{r && r !== 'checking' ? 'Check again' : 'Check speed'}</button></div>
    {body ?? <p className="small muted">How long a save takes from this device.</p>}</div>;
}

/** A tiny picture of a style: a menu strip and two cards in that style's colours. */
function StyleArt({ a }: { a: StyleChoice['art'] }) {
  const card = { background: a.card, border: a.edge, borderRadius: a.radius, boxShadow: a.shadow };
  return (
    <span className="look-art" style={{ background: a.bg }} aria-hidden="true">
      <i className="la-side" style={{ background: a.side, borderRight: a.edge }} />
      <span className="la-main">
        <i className="la-card" style={card}><b style={{ background: a.accent, borderRadius: Math.min(a.radius, 3) }} /><u style={{ background: a.line }} /></i>
        <i className="la-card" style={card}><u style={{ background: a.line }} /><u style={{ background: a.line, width: '62%' }} /></i>
      </span>
    </span>
  );
}

function Appearance() {
  const l = look(), fixedDark = alwaysDark();
  return (
    <div className="card stack span2" style={{ gap: 18 }}>
      <h2>Appearance</h2>
      <div className="field"><span className="flabel">Style</span>
        <div className="looks">{STYLES.map(x =>
          <button key={x.id} className={`look ${l.style === x.id ? 'on' : ''}`} data-act="style" data-v={x.id} aria-pressed={l.style === x.id} onClick={() => setLook('style', x.id)}>
            <StyleArt a={x.art} /><b>{x.name}</b><span className="small faint">{x.blurb}</span></button>)}</div></div>
      <div className="grid g2">
        <div className="field"><span className="flabel">Menu position</span>
          <div className="looks">{LAYOUTS.map(x =>
            <button key={x.id} className={`look ${l.layout === x.id ? 'on' : ''}`} data-act="layout" data-v={x.id} aria-pressed={l.layout === x.id} onClick={() => setLook('layout', x.id)}>
              <span className={`look-art wire ${x.id}`} aria-hidden="true"><i /><em /></span><b>{x.name}</b><span className="small faint">{x.blurb}</span></button>)}</div>
          <span className="small faint">On a phone the menu is always a bar along the bottom.</span></div>
        <div className="stack" style={{ gap: 14 }}>
          <div className="field"><span className="flabel">Light or dark</span>
            <div><div className="seg" style={fixedDark ? { opacity: .5, pointerEvents: 'none' } : undefined}>{([['auto', 'Match system'], ['light', 'Light'], ['dark', 'Dark']] as const).map(([k, t]) =>
              <button key={k} className={l.theme === k ? 'on' : ''} data-act="theme" data-v={k} disabled={fixedDark} onClick={() => setTheme(k)}>{t}</button>)}</div></div>
            {fixedDark ? <span className="small faint">This style only comes in dark.</span> : null}</div>
          <div className="field"><span className="flabel">Spacing</span>
            <div><div className="seg">{DENSITIES.map(([k, t]) =>
              <button key={k} className={l.density === k ? 'on' : ''} data-act="density" data-v={k} onClick={() => setLook('density', k)}>{t}</button>)}</div></div></div>
        </div>
      </div>
    </div>
  );
}

/** Your name, who is signed in, log out and (for Google accounts) deleting the account. */
function You() {
  const email = S.me?.email;
  const remove = async () => {
    const typed = prompt('This permanently deletes your account and everything in your planner: goals, to-dos, journal, finances, clients. It cannot be undone.\n\nDownload a backup first if you might want any of it.\n\nType DELETE to confirm.');
    if (typed == null) return;
    if (typed.trim().toUpperCase() !== 'DELETE') return void toast('Nothing was deleted', { kind: 'error' });
    try { await deleteAccount(); }
    catch (e) { toast('Could not delete the account: ' + (e as Error).message, { kind: 'error' }); }
  };
  return (
    <div className="card stack" style={{ gap: 14 }}>
      <h2>You</h2>
      <label className="field"><span className="flabel">Name</span>
        <Synced type="text" auto value={S.settings.name} onSave={v => setSetting('name', v)} data-change="setting" data-k="name" /></label>
      {S.auth ? <>
        <p className="muted">{email ? <>Signed in with Google as <b className="account-email">{email}</b>.</> : 'Signed in with the planner password.'}</p>
        <div className="row wrap">
          <button className="btn" data-act="logout" onClick={() => void logout()}>Log out</button>
          {email ? <button className="btn danger" data-act="deleteAccount" onClick={() => void remove()}>Delete account…</button> : null}
        </div>
      </> : null}
    </div>
  );
}

export function Settings() {
  const file = useRef<HTMLInputElement>(null);
  const restore = async () => {
    const f = file.current?.files?.[0]; if (!f) return;
    if (confirm('Restore from this backup? All current planner data will be replaced.')) {
      try { await restoreBackup(f); toast('Backup restored'); }
      catch (e) { toast('Restore failed: ' + (e as Error).message, { kind: 'error' }); }
    }
    if (file.current) file.current.value = '';
  };
  return <>
    <div className="page-head"><h1>Settings</h1>
      <button className="btn hover-only" data-act="shortcuts" onClick={shortcutsModal}>Keyboard shortcuts</button></div>
    <div className="grid g2">
      <You />
      <div className="card stack" style={{ gap: 14 }}>
        <h2>Backup & restore</h2>
        <p className="muted">Restoring replaces everything in this planner with what is in the file.</p>
        <div className="row wrap"><a className="btn" href="/api/export" download>Download backup</a>
          <label className="btn">Restore from file<input ref={file} type="file" accept="application/json,.json" data-change="import" hidden onChange={() => void restore()} /></label></div>
        {LOCAL && !S.auth ? <p className="small faint">The database file is <code>planner/data/planner.db</code></p> : null}
      </div>
      <Appearance />
      <SpeedCard />
    </div>
  </>;
}
