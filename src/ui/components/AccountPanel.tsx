import { useState } from 'react';
import type { OnlineSession } from '../hooks/useOnlineGame';
import { ChallengePanel } from './ChallengePanel';

type Mode = 'login' | 'register' | 'recover';

/** Optional sign-in. Playing works without it; signing in keeps a record against each opponent. */
export function AccountPanel({ session }: { session: OnlineSession }) {
  const [mode, setMode] = useState<Mode>('login');
  const [open, setOpen] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [recoveryKey, setRecoveryKey] = useState('');
  const [showSecurity, setShowSecurity] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const connected = session.status === 'open';

  const persistenceWarning = !session.persistent && (
    <div className="warn-box">
      <strong>Heads up:</strong> this game server has no database attached yet, so accounts created here are wiped whenever the server
      restarts. The server owner needs to set <code>MONGODB_URI</code> (see DEPLOY.md).
    </div>
  );

  const keyBanner = session.recoveryKey && (
    <div className="key-box" role="alert">
      <div className="field-label" style={{ marginBottom: 6 }}>
        Your recovery key — save it now
      </div>
      <div className="recovery-key">{session.recoveryKey}</div>
      <p>
        This is the only way to reset your password if you forget it. It is shown <strong>once</strong>. Write it down or copy it somewhere safe.
      </p>
      <div className="row" style={{ justifyContent: 'flex-start', marginTop: 10 }}>
        <button
          className="btn btn-sm"
          onClick={() => navigator.clipboard?.writeText(session.recoveryKey!).catch(() => prompt('Copy your recovery key:', session.recoveryKey!))}
        >
          Copy key
        </button>
        <button className="btn btn-primary btn-sm" onClick={session.dismissRecoveryKey}>
          I've saved it
        </button>
      </div>
    </div>
  );

  if (session.user) {
    return (
      <div className="account-panel">
        <div className="account-head">
          <div>
            <span className="field-label" style={{ marginBottom: 2 }}>
              Signed in as
            </span>
            <strong>{session.user.username}</strong>
          </div>
          <div className="row" style={{ margin: 0, gap: 6 }}>
            <button className="btn btn-ghost btn-sm" onClick={() => setShowSecurity((s) => !s)}>
              Security
            </button>
            <button className="btn btn-ghost btn-sm" onClick={session.logout}>
              Sign out
            </button>
          </div>
        </div>
        {persistenceWarning}
        {keyBanner}
        {session.notice && <div className="notice-text">{session.notice}</div>}
        {showSecurity && (
          <div className="security-box">
            <form
              className="account-form"
              onSubmit={(e) => {
                e.preventDefault();
                session.changePassword(currentPassword, newPassword);
                setCurrentPassword('');
                setNewPassword('');
              }}
            >
              <span className="field-label">Change password</span>
              <input className="text-input" type="password" placeholder="Current password" autoComplete="current-password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} />
              <input className="text-input" type="password" placeholder="New password (6+ characters)" autoComplete="new-password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
              {session.authError && <span className="error-text">{session.authError}</span>}
              <button className="btn btn-sm" type="submit" disabled={!currentPassword || newPassword.length < 6}>
                Update password
              </button>
            </form>
            <div>
              <span className="field-label">Recovery key</span>
              <p className="rules-summary" style={{ margin: '0 0 8px' }}>
                Lost your key? Generate a new one. The old key stops working immediately.
              </p>
              <button className="btn btn-sm" onClick={session.newRecoveryKey}>
                Generate new recovery key
              </button>
            </div>
          </div>
        )}
        <ChallengePanel session={session} />
        {session.stats.length > 0 ? (
          <table className="record-table">
            <thead>
              <tr>
                <th>Opponent</th>
                <th>Games</th>
                <th>Won</th>
                <th>Lost</th>
              </tr>
            </thead>
            <tbody>
              {session.stats.slice(0, 8).map((s) => (
                <tr key={s.opponentId}>
                  <td>{s.opponent}</td>
                  <td>{s.games}</td>
                  <td className="win">{s.wins}</td>
                  <td className="loss">{s.losses}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="rules-summary" style={{ margin: 0 }}>
            No games recorded yet. Finish a game against another signed-in player and it will show up here.
          </p>
        )}
      </div>
    );
  }

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === 'login') session.login(username, password);
    else if (mode === 'register') session.register(username, password);
    else session.recover(username, recoveryKey, password);
  };
  const ready = mode === 'login' ? !!username && password.length > 0 : mode === 'register' ? !!username && password.length >= 6 : !!username && recoveryKey.replace(/[^a-z0-9]/gi, '').length === 16 && password.length >= 6;

  return (
    <div className="account-panel">
      <div className="account-head">
        <div>
          <strong>Playing as a guest</strong>
          <div className="rules-summary" style={{ margin: 0, fontSize: 13 }}>
            Sign in to keep your wins and losses against each friend.
          </div>
        </div>
        <button className="btn btn-sm" onClick={() => setOpen((o) => !o)} disabled={!connected}>
          {open ? 'Close' : 'Sign in'}
        </button>
      </div>
      {persistenceWarning}
      {open && (
        <form className="account-form" onSubmit={submit}>
          <div className="tabs" style={{ margin: '4px 0 8px' }}>
            <button type="button" className={mode === 'login' ? 'active' : ''} onClick={() => setMode('login')}>
              Sign in
            </button>
            <button type="button" className={mode === 'register' ? 'active' : ''} onClick={() => setMode('register')}>
              Create account
            </button>
            <button type="button" className={mode === 'recover' ? 'active' : ''} onClick={() => setMode('recover')}>
              Forgot password
            </button>
          </div>
          <input className="text-input" placeholder="Username" value={username} autoComplete="username" maxLength={16} onChange={(e) => setUsername(e.target.value)} />
          {mode === 'recover' && (
            <input
              className="text-input code-key"
              placeholder="Recovery key (XXXX-XXXX-XXXX-XXXX)"
              value={recoveryKey}
              autoComplete="off"
              onChange={(e) => setRecoveryKey(e.target.value.toUpperCase())}
            />
          )}
          <input
            className="text-input"
            placeholder={mode === 'login' ? 'Password' : mode === 'register' ? 'Password (6+ characters)' : 'New password (6+ characters)'}
            type="password"
            value={password}
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            onChange={(e) => setPassword(e.target.value)}
          />
          {mode === 'register' && (
            <p className="rules-summary" style={{ margin: 0, fontSize: 12 }}>
              You'll get a recovery key after signing up. Keep it safe — it's the only way to reset a forgotten password.
            </p>
          )}
          {session.authError && <span className="error-text">{session.authError}</span>}
          <button className="btn btn-primary" type="submit" disabled={session.authBusy || !ready}>
            {session.authBusy ? 'Please wait…' : mode === 'login' ? 'Sign in' : mode === 'register' ? 'Create account' : 'Reset password & sign in'}
          </button>
        </form>
      )}
    </div>
  );
}
