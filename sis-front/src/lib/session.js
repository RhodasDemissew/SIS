/** Everything about the signed-in session that is kept in this browser. */

export const SIS_TOKEN_KEY = 'sis_token';
export const SIS_TENANT_KEY = 'sis_tenant';
export const SIS_ACTIVE_ROLE_KEY = 'sis_active_role';
export const SIS_LAST_ACTIVITY_KEY = 'sis_last_activity_at';
const SIS_SESSION_EXPIRES_KEY = 'sis_session_expires_at';
const SIS_LAST_SITE_KEY = 'sis_last_site';
const SIS_IDLE_MINUTES_KEY = 'sis_idle_timeout_minutes';
const DEFAULT_IDLE_MINUTES = 360;
export const SIS_ALLOWED_ROLES = ['admin', 'student'];

const LMS_NAME_FALLBACK = {
  ecamel: 'DNEC ECAMEL LMS',
  etss: 'DNEC ETSS LMS',
};

/** Shown on the login page until the server has sent its own list. */
export const KNOWN_SITES = Object.entries(LMS_NAME_FALLBACK).map(([id, label]) => ({ id, label }));

/** The site someone last signed in to. It stays after logging out, so they need not pick it again. */
export const readLastSite = () => window.localStorage.getItem(SIS_LAST_SITE_KEY) || KNOWN_SITES[0].id;
export const rememberLastSite = (id) => window.localStorage.setItem(SIS_LAST_SITE_KEY, id);

export function resolveLmsName(tenantId, tenantLabel) {
  if (tenantLabel && String(tenantLabel).trim()) {
    return String(tenantLabel).trim();
  }
  const id = String(tenantId || 'ecamel').toLowerCase();
  return LMS_NAME_FALLBACK[id] || 'LMS';
}

function parseIdleMinutesFromEnv() {
  const raw = import.meta.env.VITE_SIS_IDLE_TIMEOUT_MINUTES;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : DEFAULT_IDLE_MINUTES;
}

function getStoredIdleTimeoutMs() {
  if (typeof window === 'undefined') return DEFAULT_IDLE_MINUTES * 60 * 1000;
  const raw = window.localStorage.getItem(SIS_IDLE_MINUTES_KEY);
  const minutes = raw ? Number(raw) : parseIdleMinutesFromEnv();
  const safe = Number.isFinite(minutes) && minutes > 0 ? minutes : DEFAULT_IDLE_MINUTES;
  return safe * 60 * 1000;
}

export function persistSessionMeta(session, { resetActivity = false } = {}) {
  if (typeof window === 'undefined' || !session) return;
  if (session.expires_at) {
    window.localStorage.setItem(SIS_SESSION_EXPIRES_KEY, String(session.expires_at));
  }
  if (session.idle_timeout_minutes != null) {
    window.localStorage.setItem(SIS_IDLE_MINUTES_KEY, String(session.idle_timeout_minutes));
  }
  if (resetActivity) {
    window.localStorage.setItem(SIS_LAST_ACTIVITY_KEY, String(Date.now()));
  }
}

export function clearAuthStorage() {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem(SIS_TOKEN_KEY);
  window.localStorage.removeItem(SIS_TENANT_KEY);
  window.localStorage.removeItem(SIS_ACTIVE_ROLE_KEY);
  window.localStorage.removeItem(SIS_LAST_ACTIVITY_KEY);
  window.localStorage.removeItem(SIS_SESSION_EXPIRES_KEY);
  window.localStorage.removeItem(SIS_IDLE_MINUTES_KEY);
}

export function isIdleSessionExpired() {
  if (typeof window === 'undefined') return false;
  const raw = window.localStorage.getItem(SIS_LAST_ACTIVITY_KEY);
  if (!raw) return false;
  const lastActivityAt = Number(raw);
  if (!Number.isFinite(lastActivityAt)) return false;
  return Date.now() - lastActivityAt >= getStoredIdleTimeoutMs();
}

export function readInitialAuthState() {
  if (typeof window === 'undefined') return { loggedIn: false };
  const token = window.localStorage.getItem(SIS_TOKEN_KEY);
  if (!token) return { loggedIn: false };
  if (isIdleSessionExpired()) {
    clearAuthStorage();
    return { loggedIn: false };
  }
  return { loggedIn: true };
}

export function applyAuthFromPayload(data, { setCurrentUser, setLmsName, setUserRole }) {
  const user = data?.user || null;
  if (!user) return;
  setCurrentUser(user);
  if (data.tenant && typeof window !== 'undefined') {
    window.localStorage.setItem(SIS_TENANT_KEY, data.tenant);
  }
  setLmsName(resolveLmsName(data.tenant, data.tenant_label));
  const rolesRaw = Array.isArray(user.roles) && user.roles.length ? user.roles : ['student'];
  const roles = rolesRaw.filter((role) => SIS_ALLOWED_ROLES.includes(role));
  if (!roles.length) roles.push('student');
  const storedRole = typeof window !== 'undefined' ? window.localStorage.getItem(SIS_ACTIVE_ROLE_KEY) : null;
  const preferred = storedRole || (roles.includes('admin') ? 'admin' : roles[0]);
  const nextRole = roles.includes(preferred) ? preferred : roles[0];
  setUserRole(nextRole);
  if (data?.session) {
    persistSessionMeta(data.session);
  }
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(SIS_ACTIVE_ROLE_KEY, nextRole);
  }
}
