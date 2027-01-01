import React, { useState } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import InlineStateMessage from './components/InlineStateMessage';
import ProfileMenu from './components/ProfileMenu';
import Sidebar from './components/Sidebar';
import { DashboardSkeleton } from './components/Skeleton';
import StudentSearch from './components/StudentSearch';
import { apiFetch } from './lib/api';
import { LEGACY_ROUTE_REDIRECT, PATH_TO_TAB, SIS_NAV } from './lib/nav';
import { SchoolDataProvider } from './lib/schoolData';
import {
  SIS_ACTIVE_ROLE_KEY,
  SIS_LAST_ACTIVITY_KEY,
  SIS_TENANT_KEY,
  SIS_TOKEN_KEY,
  applyAuthFromPayload,
  clearAuthStorage,
  isIdleSessionExpired,
  persistSessionMeta,
  readInitialAuthState,
  resolveLmsName,
} from './lib/session';
import AdminDashboard from './screens/AdminDashboard';
import BrowseGrades from './screens/BrowseGrades';
import GradeReports from './screens/GradeReports';
import Login from './screens/Login';
import StudentBrowseGrades from './screens/StudentBrowseGrades';
import StudentDashboard from './screens/StudentDashboard';
import { MSG } from './userMessages';

const App = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const [isLoggedIn, setIsLoggedIn] = useState(() => readInitialAuthState().loggedIn);
  const [currentUser, setCurrentUser] = useState(null);
  const [startFailed, setStartFailed] = useState(false);
  const [globalNotice, setGlobalNotice] = useState(null);
  const [userRole, setUserRole] = useState(() => {
    return window.localStorage.getItem(SIS_ACTIVE_ROLE_KEY) || 'student';
  });
  const [lmsName, setLmsName] = useState(() =>
    resolveLmsName(
      typeof window !== 'undefined' ? window.localStorage.getItem(SIS_TENANT_KEY) : 'ecamel',
      null
    )
  );
  const pathname = (location.pathname || '/').replace(/^\//, '') || SIS_NAV.dashboard.path;
  const activeTab = PATH_TO_TAB[pathname] ?? pathname;
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const closeSidebar = React.useCallback(() => setSidebarOpen(false), []);

  React.useEffect(() => {
    closeSidebar();
  }, [pathname, closeSidebar]);

  const handleLogin = React.useCallback((session) => {
    window.__sisPendingUnauthorized = false; // left over from an earlier session
    if (session?.session) {
      persistSessionMeta(session.session, { resetActivity: true });
    } else if (typeof window !== 'undefined') {
      window.localStorage.setItem(SIS_LAST_ACTIVITY_KEY, String(Date.now()));
    }
    if (session?.user) {
      applyAuthFromPayload(session, { setCurrentUser, setLmsName, setUserRole });
    }
    setIsLoggedIn(true);
  }, []);

  const changeRole = React.useCallback((role) => {
    window.localStorage.setItem(SIS_ACTIVE_ROLE_KEY, role);
    setUserRole(role);
  }, []);

  const handleLogout = React.useCallback((reason) => {
    const hadToken = typeof window !== 'undefined' && !!window.localStorage.getItem(SIS_TOKEN_KEY);
    if (hadToken) {
      apiFetch('/api/logout', { method: 'POST' }).catch(() => {});
    }
    clearAuthStorage();
    setStartFailed(false);
    setCurrentUser(null);
    setIsLoggedIn(false);
  }, []);

  React.useEffect(() => {
    window.__sisOnUnauthorized = (reason) => handleLogout(reason || 'expired');
    window.__sisOnForbidden = () => {
      setGlobalNotice({
        type: 'warning',
        message: MSG.PERMISSION_DENIED,
      });
    };
    return () => {
      window.__sisOnUnauthorized = null;
      window.__sisOnForbidden = null;
    };
  }, [handleLogout]);

  React.useEffect(() => {
    if (!isLoggedIn || currentUser || startFailed) return;
    let cancelled = false;
    apiFetch('/api/me')
      .then((res) => (res.ok ? res.json() : Promise.reject(res)))
      .then((data) => {
        if (cancelled) return;
        applyAuthFromPayload(data, { setCurrentUser, setLmsName, setUserRole });
      })
      .catch(() => {
        // apiFetch signs out when the session is rejected (401). Anything else, such as a dropped
        // connection or a server that is still waking up, is worth another try.
        if (!cancelled) setStartFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [isLoggedIn, currentUser, startFailed]);

  React.useEffect(() => {
    if (!isLoggedIn || typeof window === 'undefined') return;

    let lastWrite = 0;
    const touchActivity = () => {
      const now = Date.now();
      // Throttle localStorage writes during high-frequency events.
      if (now - lastWrite < 1000) return;
      lastWrite = now;
      window.localStorage.setItem(SIS_LAST_ACTIVITY_KEY, String(now));
    };

    const checkIdleTimeout = () => {
      if (isIdleSessionExpired()) {
        handleLogout('idle');
        return true;
      }
      return false;
    };

    if (checkIdleTimeout()) return;

    const activityEvents = ['mousemove', 'mousedown', 'keydown', 'scroll', 'touchstart', 'click'];
    activityEvents.forEach((evt) => window.addEventListener(evt, touchActivity, { passive: true }));
    window.addEventListener('focus', touchActivity);
    const onVisibilityChange = () => {
      if (document.hidden) return;
      if (window.__sisPendingUnauthorized) {
        window.__sisPendingUnauthorized = false;
        handleLogout('expired');
        return;
      }
      if (!checkIdleTimeout()) {
        touchActivity();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    const intervalId = window.setInterval(checkIdleTimeout, 60 * 1000);

    return () => {
      activityEvents.forEach((evt) => window.removeEventListener(evt, touchActivity));
      window.removeEventListener('focus', touchActivity);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.clearInterval(intervalId);
    };
  }, [isLoggedIn, handleLogout]);

  const menuItems = Object.values(SIS_NAV);
  const isAdmin = userRole === 'admin';
  // Grade Reports has its own searchable student list.
  const showStudentSearch = isAdmin && activeTab !== 'moodle';
  const activeMenuLabel = SIS_NAV[activeTab]?.label || '';

  const renderContent = () => {
    // After a page reload, wait until the server has said who is signed in.
    if (!currentUser) {
      return startFailed ? (
        <InlineStateMessage type="error">
          The SIS is not answering. Check your internet connection, then{' '}
          <button type="button" onClick={() => setStartFailed(false)} className="font-semibold underline">try again</button>.
        </InlineStateMessage>
      ) : (
        <DashboardSkeleton />
      );
    }
    if (!isAdmin) {
      const me = { moodleUserId: currentUser.moodle_user_id, studentName: currentUser.name };
      if (activeTab === 'curriculum') return <StudentBrowseGrades {...me} />;
      if (activeTab === 'moodle') return <GradeReports lockedMoodleUserId={me.moodleUserId ?? ''} ownName={me.studentName} ownAccount={currentUser.email} site={lmsName} />;
      return <StudentDashboard {...me} />;
    }
    if (activeTab === 'curriculum') return <BrowseGrades />;
    if (activeTab === 'moodle') return <GradeReports site={lmsName} />;
    return <AdminDashboard />;
  };

  if (!isLoggedIn) {
    return (
      <Routes>
        <Route path="/" element={<Login onLogin={handleLogin} />} />
        <Route path="/login" element={<Login onLogin={handleLogin} />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  }

  if (location.pathname === '/' || pathname === 'login') {
    return <Navigate to={`/${SIS_NAV.dashboard.path}`} replace />;
  }

  const legacyRedirect = LEGACY_ROUTE_REDIRECT[pathname];
  if (legacyRedirect) {
    return <Navigate to={legacyRedirect} replace />;
  }

  const knownPaths = new Set(Object.values(SIS_NAV).map((nav) => nav.path));
  if (!knownPaths.has(pathname)) {
    return <Navigate to={`/${SIS_NAV.dashboard.path}`} replace />;
  }

  return (
    <SchoolDataProvider enabled={isAdmin && !!currentUser} lmsName={lmsName} key={currentUser?.id ?? 'none'}>
    <div className="flex min-h-screen bg-page font-sans text-ink">
      {/* Desktop sidebar */}
      <div className="hidden lg:flex lg:flex-col lg:w-64 lg:h-screen lg:sticky lg:top-0 bg-night text-white shrink-0">
        <Sidebar
          menuItems={menuItems}
          onLogout={() => handleLogout()}
        />
      </div>

      {/* Mobile drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            className="absolute inset-0 bg-black/50"
            aria-label="Close menu"
            onClick={closeSidebar}
          />
          <div className="absolute inset-y-0 left-0 w-64 max-w-[85vw] bg-night text-white flex flex-col shadow-xl">
            <div className="flex justify-end p-2 pb-0">
              <button
                type="button"
                onClick={closeSidebar}
                className="rounded-lg p-2 text-indigo-200 hover:bg-white/10 hover:text-white"
                aria-label="Close menu"
              >
                <X size={22} />
              </button>
            </div>
            <Sidebar
              menuItems={menuItems}
              onLogout={() => handleLogout()}
              onNavigate={closeSidebar}
            />
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-h-screen min-w-0">
        <header className="h-14 sm:h-16 bg-surface border-b border-line flex items-center justify-between px-4 sm:px-6 lg:px-8 shrink-0 gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 -ml-2 text-muted hover:bg-sunken rounded-lg shrink-0"
              aria-label="Open menu"
            >
              <Menu size={22} />
            </button>
            <span className={`truncate font-semibold text-ink ${showStudentSearch ? 'hidden sm:inline' : ''}`}>{activeMenuLabel}</span>
          </div>
          {showStudentSearch && (
            <StudentSearch
              className="flex-1 max-w-md"
              onSelect={(student) => navigate(`/${SIS_NAV.moodle.path}?student=${student.id}`)}
            />
          )}
          <ProfileMenu user={currentUser} role={userRole} onRoleChange={changeRole} onLogout={() => handleLogout()} />
        </header>

        <main className="p-4 md:p-8 overflow-y-auto flex-1 min-h-0">
          {globalNotice && (
            <div className="mb-4">
              <InlineStateMessage type={globalNotice.type}>
                <div className="flex items-center justify-between gap-3">
                  <span>{globalNotice.message}</span>
                  <button
                    type="button"
                    onClick={() => setGlobalNotice(null)}
                    className="text-xs font-semibold opacity-80 hover:opacity-100"
                  >
                    Dismiss
                  </button>
                </div>
              </InlineStateMessage>
            </div>
          )}
          {renderContent()}
        </main>
      </div>

    </div>
    </SchoolDataProvider>
  );
};

export default App;
