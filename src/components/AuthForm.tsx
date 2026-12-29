import { useRef, useState } from 'react';
import { logIn, logInByCode, signUp } from '../lib/account';
import { toast } from '../lib/ui';
import { Icon } from './Icon';

type Mode = 'signup' | 'password' | 'code';

function PasswordField({ label, value, onChange, autoComplete }: {
  label: string; value: string; onChange: (v: string) => void; autoComplete: string;
}) {
  const [show, setShow] = useState(false);
  return (
    <label className="field">
      <span>{label}</span>
      <span className="field-row">
        <input type={show ? 'text' : 'password'} value={value} autoComplete={autoComplete}
          onChange={(e) => onChange(e.target.value)} required />
        <button type="button" className="icon" aria-label={show ? 'Hide password' : 'Show password'} onClick={() => setShow((s) => !s)}>
          <Icon name={show ? 'eyeOff' : 'eye'} size={18} />
        </button>
      </span>
    </label>
  );
}

/** Eight boxes — three, a hyphen, five — that fill themselves as you type or paste. */
function CodeBoxes({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const setAt = (i: number, raw: string) => {
    const ch = raw.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
    if (!ch) {
      const next = value.slice(0, i) + value.slice(i + 1);
      onChange(next);
      refs.current[i]?.focus();
      return;
    }
    // typing one character (or pasting several) fills forward from here
    const filled = (value.slice(0, i) + ch + value.slice(i + ch.length)).slice(0, 8);
    onChange(filled);
    const focusAt = Math.min(7, i + ch.length);
    refs.current[focusAt]?.focus();
  };
  return (
    <div className="code-boxes" role="group" aria-label="Your 8-character code"
      onPaste={(e) => {
        e.preventDefault();
        const text = (e.clipboardData.getData('text') || '').replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 8);
        if (text) { onChange(text); refs.current[Math.min(7, text.length)]?.focus(); }
      }}>
      {[0, 1, 2].map((i) => (
        <input key={i} ref={(el) => { refs.current[i] = el; }} value={value[i] ?? ''} inputMode="text" autoFocus={i === 0}
          autoComplete={i === 0 ? 'one-time-code' : 'off'} maxLength={8}
          aria-label={`Code character ${i + 1}`}
          onChange={(e) => setAt(i, e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Backspace' && !value[i] && i > 0) refs.current[i - 1]?.focus(); }} />
      ))}
      <span className="code-dash" aria-hidden="true">–</span>
      {[3, 4, 5, 6, 7].map((i) => (
        <input key={i} ref={(el) => { refs.current[i] = el; }} value={value[i] ?? ''} inputMode="text"
          autoComplete="off" maxLength={8}
          aria-label={`Code character ${i + 1}`}
          onChange={(e) => setAt(i, e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Backspace' && !value[i] && i > 0) refs.current[i - 1]?.focus(); }} />
      ))}
    </div>
  );
}

export function AuthForm({ onSuccess }: { onSuccess?: () => void }) {
  const [mode, setMode] = useState<Mode>('signup');
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [code, setCode] = useState('');
  const [shownCode, setShownCode] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const run = async (fn: () => Promise<void>) => {
    setError(''); setBusy(true);
    try { await fn(); }
    catch (e) { setError((e as Error).message || 'Something went wrong'); }
    finally { setBusy(false); }
  };

  const submitSignup = () => void run(async () => {
    if (password.length < 8 || password.length > 64) { setError('Password must be 8–64 characters'); return; }
    if (password !== confirm) { setError('Passwords don’t match'); return; }
    const r = await signUp(name.trim(), username.trim(), password);
    if (r.code) setShownCode(r.code);
    else onSuccess?.();
  });
  const submitPassword = () => void run(async () => {
    await logIn(username.trim(), password);
    onSuccess?.();
  });
  const submitCode = () => void run(async () => {
    await logInByCode(code);
    onSuccess?.();
  });

  if (shownCode) {
    return (
      <div className="auth-done">
        <p className="muted">Your code</p>
        <p className="auth-code">{shownCode}</p>
        <p className="muted small">It signs you in by itself — keep it somewhere safe.</p>
        <div className="row wrap">
          <button type="button" className="btn" onClick={() => {
            void navigator.clipboard?.writeText(shownCode).then(() => toast('Code copied')).catch(() => {});
          }}><Icon name="copy" size={16} />Copy</button>
          <button type="button" className="btn on" onClick={() => onSuccess?.()}>Done</button>
        </div>
      </div>
    );
  }

  return (
    <div className="auth-form">
      <div className="row wrap auth-modes" role="tablist" aria-label="Account">
        <button type="button" role="tab" aria-selected={mode === 'signup'} className={`btn ${mode === 'signup' ? 'on' : ''}`} onClick={() => { setMode('signup'); setError(''); }}>New user</button>
        <button type="button" role="tab" aria-selected={mode === 'password'} className={`btn ${mode === 'password' ? 'on' : ''}`} onClick={() => { setMode('password'); setError(''); }}>Log in</button>
        <button type="button" role="tab" aria-selected={mode === 'code'} className={`btn ghost ${mode === 'code' ? 'on' : ''}`} onClick={() => { setMode('code'); setError(''); }}><Icon name="key" size={15} />Use a code</button>
      </div>

      {mode === 'signup' && (
        <form onSubmit={(e) => { e.preventDefault(); submitSignup(); }}>
          <label className="field"><span>Name</span>
            <input value={name} autoComplete="name" maxLength={40} onChange={(e) => setName(e.target.value)} required />
          </label>
          <label className="field"><span>Username</span>
            <input value={username} autoComplete="username" maxLength={24} onChange={(e) => setUsername(e.target.value.trim())} required />
          </label>
          <PasswordField label="Password" value={password} onChange={setPassword} autoComplete="new-password" />
          <PasswordField label="Again" value={confirm} onChange={setConfirm} autoComplete="new-password" />
          <button className="btn on auth-submit" disabled={busy || !name.trim() || !username.trim() || !password}>Create account</button>
        </form>
      )}

      {mode === 'password' && (
        <form onSubmit={(e) => { e.preventDefault(); submitPassword(); }}>
          <label className="field"><span>Username</span>
            <input value={username} autoComplete="username" onChange={(e) => setUsername(e.target.value.trim())} required />
          </label>
          <PasswordField label="Password" value={password} onChange={setPassword} autoComplete="current-password" />
          <button className="btn on auth-submit" disabled={busy || !username.trim() || !password}>Log in</button>
        </form>
      )}

      {mode === 'code' && (
        <form onSubmit={(e) => { e.preventDefault(); submitCode(); }}>
          <CodeBoxes value={code} onChange={setCode} />
          <button className="btn on auth-submit" disabled={busy || code.length !== 8}>Log in</button>
        </form>
      )}

      {error && <p className="auth-error" role="alert">{error}</p>}
    </div>
  );
}
