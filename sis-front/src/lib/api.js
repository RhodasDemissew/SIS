import { SIS_ACTIVE_ROLE_KEY, SIS_ALLOWED_ROLES, SIS_TENANT_KEY, SIS_TOKEN_KEY, clearAuthStorage } from './session';

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');

export function buildApiUrl(path) {
  if (!API_BASE_URL) return path;
  if (/^https?:\/\//i.test(path)) return path;
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `${API_BASE_URL}${normalized}`;
}

export function apiFetch(url, options = {}) {
  const token = typeof window !== 'undefined' ? window.localStorage.getItem(SIS_TOKEN_KEY) : null;
  const tenant = typeof window !== 'undefined' ? window.localStorage.getItem(SIS_TENANT_KEY) : null;
  const activeRole = typeof window !== 'undefined' ? window.localStorage.getItem(SIS_ACTIVE_ROLE_KEY) : null;
  const headers = { ...options.headers };
  if (!headers['Accept'] && !headers['accept']) headers['Accept'] = 'application/json';
  if (token) headers['Authorization'] = `Bearer ${token}`;
  if (tenant) headers['X-SIS-Tenant'] = tenant;
  if (activeRole && SIS_ALLOWED_ROLES.includes(activeRole)) headers['X-SIS-ROLE'] = activeRole;
  return fetch(buildApiUrl(url), { ...options, headers }).then((res) => {
    if (res.status === 401 && typeof window !== 'undefined') {
      if (document.hidden) {
        window.__sisPendingUnauthorized = true;
      } else {
        clearAuthStorage();
        if (window.__sisOnUnauthorized) window.__sisOnUnauthorized('expired');
      }
    }
    if (res.status === 403 && typeof window !== 'undefined') {
      if (window.__sisOnForbidden) window.__sisOnForbidden();
    }
    return res;
  });
}

/** GET (or other) request that resolves to parsed JSON and rejects with the response when it is not OK. */
export async function apiJson(url, options) {
  const res = await apiFetch(url, options);
  if (!res.ok) throw res;
  return res.json();
}
