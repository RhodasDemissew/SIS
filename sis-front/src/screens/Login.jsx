import React, { useEffect, useState } from 'react';
import { buildApiUrl } from '../lib/api';
import { SIS_TENANT_KEY, SIS_TOKEN_KEY, persistSessionMeta, resolveLmsName } from '../lib/session';
import { MSG, loginMessageForStatus } from '../userMessages';

const Login = ({ onLogin }) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [tenant, setTenant] = useState(() =>
    window.localStorage.getItem(SIS_TENANT_KEY) || 'ecamel'
  );
  const [tenants, setTenants] = useState(() => {
    const initialTenant =
      window.localStorage.getItem(SIS_TENANT_KEY) || 'ecamel';
    return [{ id: initialTenant, label: resolveLmsName(initialTenant) }];
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  useEffect(() => {
    fetch(buildApiUrl('/api/tenants'))
      .then((r) => r.json())
      .then((data) => {
        const list = Array.isArray(data.tenants) ? data.tenants : [];
        setTenants(list.length ? list : [{ id: tenant, label: resolveLmsName(tenant) }]);
        if (list.length > 0 && !list.some((t) => t.id === tenant)) {
          setTenant(data.default_tenant || list[0].id);
        }
      })
      .catch(() => {
        setTenants((prev) => (prev.length ? prev : [{ id: tenant, label: resolveLmsName(tenant) }]));
      });
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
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
        body: JSON.stringify({ username: username.trim(), password, tenant }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(loginMessageForStatus(res.status));
        return;
      }
      if (data.token) {
        window.localStorage.setItem(SIS_TOKEN_KEY, data.token);
        window.localStorage.setItem(SIS_TENANT_KEY, data.tenant || tenant);
        persistSessionMeta(data.session, { resetActivity: true });
        onLogin(data);
      } else {
        setError(MSG.AUTH_UNEXPECTED);
      }
    } catch {
      setError(MSG.AUTH_UNAVAILABLE);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-indigo-950 flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-md">
        <div className="bg-white rounded-3xl shadow-2xl overflow-hidden border border-indigo-100">
          <div className="p-8 pb-6 bg-indigo-900 text-white text-center">
            <h1 className="text-3xl font-bold tracking-tight text-white">SIS</h1>
            <p className="text-indigo-200 text-sm mt-2 font-semibold">Student Information System</p>
            <p className="text-indigo-300/90 text-xs mt-3 max-w-xs mx-auto">
              View grades and manage student information in one place.
            </p>
          </div>
          <form onSubmit={handleSubmit} className="p-8 pt-6 space-y-5">
            {error && (
              <p role="alert" className="text-red-600 bg-red-50 border border-red-100 rounded-xl px-4 py-2 text-sm">{error}</p>
            )}
            <div>
              <label htmlFor="login-site" className="block text-sm font-semibold text-gray-700 mb-1.5">
                LMS site
              </label>
              <select
                id="login-site"
                value={tenant}
                onChange={(e) => setTenant(e.target.value)}
                className="w-full px-4 py-3 border border-gray-200 rounded-xl text-sm bg-gray-50 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none"
              >
                {tenants.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="login-username" className="block text-sm font-semibold text-gray-700 mb-1.5">Username</label>
              <input
                id="login-username"
                type="text"
                placeholder="Your DNEC username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full px-4 py-3 border border-gray-200 rounded-xl text-sm bg-gray-50 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none transition-all"
                autoComplete="username"
              />
            </div>
            <div>
              <label htmlFor="login-password" className="block text-sm font-semibold text-gray-700 mb-1.5">Password</label>
              <input
                id="login-password"
                type="password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-4 py-3 border border-gray-200 rounded-xl text-sm bg-gray-50 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none transition-all"
                autoComplete="current-password"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full py-4 bg-indigo-600 text-white rounded-xl font-bold text-sm hover:bg-indigo-700 disabled:opacity-70 transition-all shadow-lg shadow-indigo-100"
            >
              {loading ? 'Signing in…' : 'Sign in with DNEC account'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};

export default Login;
