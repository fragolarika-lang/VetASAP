import { useState, type FormEvent } from 'react';
import { accountsEnabled } from '../lib/supabase';
import { deleteAccount, resendVerification, sendPasswordReset, setNewPassword, signIn, signOut, signUp, useAuth } from '../lib/account';
import { getOpenAlexKey, setOpenAlexKey } from '../lib/openalex';
import { useStore } from '../store';
import { InstallCard } from './InstallCard';

type Mode = 'signin' | 'signup' | 'reset';

export function AccountView() {
  const { user, recovery, syncState, lastSynced } = useAuth();
  const prefs = useStore((s) => s.data.prefs);
  const setPref = useStore((s) => s.setPref);
  const counts = {
    favs: useStore((s) => Object.keys(s.data.favorites).length),
    journals: useStore((s) => s.data.followedJournals.length),
    rules: useStore((s) => s.data.rules.length),
  };

  return (
    <div className="account-view">
      <h1 className="large-title">Account</h1>

      {!accountsEnabled ? (
        <div className="card-plain">
          <h3>Guest mode</h3>
          <p className="muted">
            Accounts are not set up on this server yet, so your favorites, journals and alerts are saved in this browser only. See README → “Accounts” to connect
            Supabase.
          </p>
        </div>
      ) : recovery ? (
        <NewPasswordForm />
      ) : user ? (
        <div className="card-plain">
          <p className="muted small">Signed in as</p>
          <h3>{user.email}</h3>
          <p className="muted small">
            {syncState === 'syncing' ? 'Syncing…' : syncState === 'error' ? 'Sync failed. Changes are kept on this device and will retry.' : lastSynced ? `Synced ${new Date(lastSynced).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : 'Synced'}
          </p>
          <p className="small">
            {counts.favs} favorite papers · {counts.journals} journals · {counts.rules} alerts
          </p>
          <button className="btn" onClick={signOut}>
            Sign out
          </button>
          <DeleteAccount />
        </div>
      ) : (
        <AuthForm />
      )}

      <section>
        <h3 className="section-title">Feed settings</h3>
        <ul className="list-group">
          <li className="list-row">
            <label className="row-label">
              <span className="row-title">Research papers only</span>
              <span className="row-sub">Hide news, obituaries and items without a full abstract</span>
              <input type="checkbox" className="switch" checked={prefs.researchOnly} onChange={(e) => setPref('researchOnly', e.target.checked)} />
            </label>
          </li>
        </ul>
      </section>

      <InstallCard />

      <OpenAlexKeyForm />

      <section className="about muted small">
        <p>
          VetASAP is free. Papers come from OpenAlex, Europe PMC and ORCID, all open scholarly databases. Brand-new papers can take a few days to appear with full
          author details.
        </p>
      </section>
    </div>
  );
}

function DeleteAccount() {
  const [step, setStep] = useState<'idle' | 'confirm' | 'busy'>('idle');
  const [error, setError] = useState<string | null>(null);
  const showToast = useStore((s) => s.showToast);
  if (step === 'idle')
    return (
      <div className="danger-zone">
        <button className="link-btn danger-link" onClick={() => setStep('confirm')}>
          Delete account…
        </button>
      </div>
    );
  return (
    <div className="danger-zone confirm">
      <p className="small">
        <strong>Delete your account permanently?</strong> Your e-mail, favorites, journals, interests and alerts are erased from our server. This cannot be undone.
      </p>
      {error && <p className="error">{error}</p>}
      <div className="danger-actions">
        <button className="btn" disabled={step === 'busy'} onClick={() => setStep('idle')}>
          Cancel
        </button>
        <button
          className="btn danger"
          disabled={step === 'busy'}
          onClick={async () => {
            setStep('busy');
            const err = await deleteAccount();
            if (err) {
              setError(err);
              setStep('confirm');
            } else showToast('Account deleted. Goodbye 👋');
          }}
        >
          {step === 'busy' ? 'Deleting…' : 'Delete forever'}
        </button>
      </div>
    </div>
  );
}

function OpenAlexKeyForm() {
  const [key, setKey] = useState(getOpenAlexKey());
  const [saved, setSaved] = useState(Boolean(getOpenAlexKey()));
  const showToast = useStore((s) => s.showToast);
  return (
    <section>
      <h3 className="section-title">Data allowance</h3>
      <form
        className="card-plain"
        onSubmit={(e) => {
          e.preventDefault();
          setOpenAlexKey(key);
          setSaved(Boolean(key.trim()));
          showToast(key.trim() ? 'OpenAlex key saved on this device' : 'OpenAlex key removed');
        }}
      >
        <p className="muted small" style={{ marginTop: 0 }}>
          Papers come from OpenAlex, which gives each network a free daily allowance. On a busy shared network (e.g. a university) it can run out. A free personal
          key from{' '}
          <a href="https://openalex.org/settings/api" target="_blank" rel="noreferrer">
            openalex.org
          </a>{' '}
          gives you your own allowance. It is stored only in this browser.
        </p>
        <div className="rule-input">
          <input type="password" autoComplete="off" placeholder="OpenAlex API key (optional)" value={key} onChange={(e) => setKey(e.target.value)} aria-label="OpenAlex API key" />
          <button className="btn" type="submit">
            {saved && key ? 'Update' : 'Save'}
          </button>
        </div>
      </form>
    </section>
  );
}

function AuthForm() {
  const [mode, setMode] = useState<Mode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setInfo(null);
    if (mode === 'signup') {
      if (password.length < 8) {
        setError('Use at least 8 characters for your password.');
        setBusy(false);
        return;
      }
      const err = await signUp(email, password);
      if (err) setError(err);
      else setInfo(`We sent a verification link to ${email}. Open it to activate your account, then sign in.`);
    } else if (mode === 'signin') {
      const err = await signIn(email, password);
      if (err) setError(err);
    } else {
      const err = await sendPasswordReset(email);
      if (err) setError(err);
      else setInfo(`If an account exists for ${email}, a reset link is on its way.`);
    }
    setBusy(false);
  };

  return (
    <form className="card-plain auth-form" onSubmit={submit}>
      <div className="segmented wide">
        <button type="button" className={mode === 'signin' ? 'on' : ''} onClick={() => setMode('signin')}>
          Sign in
        </button>
        <button type="button" className={mode === 'signup' ? 'on' : ''} onClick={() => setMode('signup')}>
          Create account
        </button>
      </div>
      <p className="muted small">
        {mode === 'signup'
          ? 'Free. Your favorites, journals, interests and alerts sync across your devices. We e-mail you a link to verify your address.'
          : mode === 'reset'
            ? 'Enter your e-mail and we will send a link to choose a new password.'
            : 'Sign in to sync your library across devices.'}
      </p>
      <label className="field">
        E-mail
        <input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      </label>
      {mode !== 'reset' && (
        <label className="field">
          Password
          <input
            type="password"
            autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
            required
            minLength={mode === 'signup' ? 8 : undefined}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
      )}
      {error && <p className="error">{error}</p>}
      {info && <p className="info">{info}</p>}
      <button className="btn primary block" disabled={busy}>
        {busy ? 'Please wait…' : mode === 'signup' ? 'Create account' : mode === 'reset' ? 'Send reset link' : 'Sign in'}
      </button>
      <div className="auth-links">
        {mode !== 'reset' ? (
          <button type="button" className="link-btn" onClick={() => setMode('reset')}>
            Forgot password?
          </button>
        ) : (
          <button type="button" className="link-btn" onClick={() => setMode('signin')}>
            Back to sign in
          </button>
        )}
        {(info || error?.includes('verify')) && email && mode !== 'reset' && (
          <button
            type="button"
            className="link-btn"
            onClick={async () => {
              const err = await resendVerification(email);
              setInfo(err ?? 'Verification e-mail sent again.');
            }}
          >
            Resend verification e-mail
          </button>
        )}
      </div>
    </form>
  );
}

function NewPasswordForm() {
  const [password, setPassword] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <form
      className="card-plain auth-form"
      onSubmit={async (e) => {
        e.preventDefault();
        if (password.length < 8) return setMsg('Use at least 8 characters.');
        const err = await setNewPassword(password);
        setMsg(err ?? 'Password updated. You are signed in.');
      }}
    >
      <h3>Choose a new password</h3>
      <label className="field">
        New password
        <input type="password" autoComplete="new-password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} />
      </label>
      {msg && <p className="info">{msg}</p>}
      <button className="btn primary block">Save password</button>
    </form>
  );
}
