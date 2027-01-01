import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, Loader2 } from 'lucide-react';
import InlineStateMessage from '../components/InlineStateMessage';
import LoginScene from '../components/LoginScene';
import Logo from '../components/Logo';
import { buildApiUrl } from '../lib/api';
import { KNOWN_SITES, SIS_TENANT_KEY, SIS_TOKEN_KEY, persistSessionMeta, readLastSite, rememberLastSite } from '../lib/session';
import { MSG, loginMessageForStatus } from '../userMessages';

const SLOW_SERVER_MS = 3000;

const Login = ({ onLogin }) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const [sites, setSites] = useState(KNOWN_SITES);
  const [site, setSite] = useState(readLastSite);
  const [serverStarting, setServerStarting] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // Asking for the sites also wakes the server, so it is ready by the time someone has typed their password.
  useEffect(() => {
    let cancelled = false;
    const slow = setTimeout(() => setServerStarting(true), SLOW_SERVER_MS);
    fetch(buildApiUrl('/api/tenants'))
      .then((res) => (res.ok ? res.json() : Promise.reject(res)))
      .then((data) => {
        const list = Array.isArray(data.tenants) ? data.tenants : [];
        if (cancelled || list.length === 0) return;
        setSites(list);
        setSite((chosen) => (list.some((s) => s.id === chosen) ? chosen : data.default_tenant || list[0].id));
      })
      .catch(() => {}) // The known sites stay, and signing in reports any real problem.
      .finally(() => {
        clearTimeout(slow);
        if (!cancelled) setServerStarting(false);
      });
    return () => {
      cancelled = true;
      clearTimeout(slow);
    };
  }, []);

  const watchCapsLock = (e) => setCapsLock(e.getModifierState?.('CapsLock') ?? false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (loading) return;
    setError(null);
    if (!username.trim() || !password) {
      setError(MSG.AUTH_MISSING_FIELDS);
      return;
    }
    setLoading(true);
    try {
      const res = await fetch(buildApiUrl('/api/login'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify({ username: username.trim(), password, tenant: site }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(loginMessageForStatus(res.status));
        return;
      }
      if (data.token) {
        window.localStorage.setItem(SIS_TOKEN_KEY, data.token);
        window.localStorage.setItem(SIS_TENANT_KEY, data.tenant || site);
        rememberLastSite(data.tenant || site);
        persistSessionMeta(data.session, { resetActivity: true });
        onLogin(data);
      } else {
        setError(MSG.AUTH_UNEXPECTED);
      }
    } catch {
      setError(MSG.AUTH_NO_CONNECTION);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-surface lg:flex-row">
      <div className="flex h-64 shrink-0 flex-col bg-[#3730A3] px-5 pb-8 pt-5 text-white dark:bg-[#2A2575] sm:h-[26rem] sm:px-8 sm:pt-8 lg:h-auto lg:w-1/2 lg:p-12">
        <p className="text-lg font-bold sm:text-xl">Dr. Nega Education Center</p>
        <p className="mt-3 hidden max-w-lg text-4xl font-bold leading-tight lg:block xl:text-5xl">
          Every grade, every course, in one place.
        </p>
        <div className="relative mt-3 min-h-0 flex-1 lg:mt-8">
          <LoginScene className="absolute inset-0 h-full w-full" />
        </div>
      </div>

      <main className="relative -mt-6 flex flex-1 items-center justify-center rounded-t-3xl bg-surface px-5 py-8 sm:px-8 lg:mt-0 lg:w-1/2 lg:flex-none lg:rounded-none">
        <div className="w-full max-w-sm">
          <div className="flex items-center gap-3">
            <Logo size={52} />
            <div>
              <h1 className="text-2xl font-bold leading-tight text-ink">Sign in to SIS</h1>
              <p className="text-sm text-muted">Student Information System</p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="mt-8 space-y-5" noValidate>
            <div role="alert">{error && <InlineStateMessage type="error">{error}</InlineStateMessage>}</div>

            {sites.length > 1 && (
              <fieldset>
                <legend className="mb-1.5 text-sm font-semibold text-ink">Your LMS site</legend>
                <div className="grid grid-cols-2 gap-1 rounded-xl bg-sunken p-1">
                  {sites.map((s) => (
                    <label
                      key={s.id}
                      className={`flex cursor-pointer items-center justify-center rounded-lg px-2 py-2.5 text-center text-sm font-semibold focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent-text ${
                        site === s.id ? 'bg-accent text-white shadow-sm' : 'text-muted hover:text-ink'
                      }`}
                    >
                      <input type="radio" name="site" value={s.id} checked={site === s.id} onChange={() => setSite(s.id)} className="sr-only" />
                      {s.label}
                    </label>
                  ))}
                </div>
              </fieldset>
            )}

            <div>
              <label htmlFor="login-username" className="mb-1.5 block text-sm font-semibold text-ink">Username</label>
              <input
                id="login-username"
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="field !rounded-xl !px-4 !py-3 !text-base"
                autoComplete="username"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
              />
            </div>

            <div>
              <label htmlFor="login-password" className="mb-1.5 block text-sm font-semibold text-ink">Password</label>
              <div className="relative">
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  onKeyDown={watchCapsLock}
                  onKeyUp={watchCapsLock}
                  onBlur={() => setCapsLock(false)}
                  aria-describedby="login-caps"
                  className="field !rounded-xl !py-3 !pl-4 !pr-12 !text-base"
                  autoComplete="current-password"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((shown) => !shown)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  title={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute inset-y-0 right-0 flex w-12 items-center justify-center rounded-r-xl text-muted hover:text-accent-text"
                >
                  {showPassword ? <EyeOff size={20} aria-hidden="true" /> : <Eye size={20} aria-hidden="true" />}
                </button>
              </div>
              <p id="login-caps" role="status" className="text-sm font-semibold text-fair-text">{capsLock && <span className="mt-1.5 block">Caps Lock is on.</span>}</p>
            </div>

            <button type="submit" disabled={loading} className="btn-primary w-full !rounded-xl !py-3.5 !text-base">
              {loading && <Loader2 size={18} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />}
              {loading ? 'Signing in…' : 'Sign in'}
            </button>
            <div role="status">
              {serverStarting && <InlineStateMessage>The server is starting up. The first sign-in can take up to a minute.</InlineStateMessage>}
            </div>
          </form>

          <details className="mt-6 text-sm text-muted">
            <summary className="w-fit cursor-pointer font-semibold text-accent-text">Trouble signing in?</summary>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              <li>Use the same username and password as on your LMS site.</li>
              {sites.length > 1 && <li>Check that you picked the right site. Each one has its own accounts.</li>}
              <li>If you forgot your password, reset it on the LMS, then sign in here with the new one.</li>
            </ul>
          </details>
        </div>
      </main>
    </div>
  );
};

export default Login;
