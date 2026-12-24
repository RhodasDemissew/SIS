import React from 'react';
import { NavLink } from 'react-router-dom';
import { LogOut, UserCircle } from 'lucide-react';
import { SIS_ACTIVE_ROLE_KEY, SIS_ALLOWED_ROLES } from '../lib/session';

const Sidebar = ({
  menuItems,
  userRole,
  currentUser,
  setUserRole,
  handleLogout,
  onNavigate,
}) => (
  <div className="flex flex-col flex-1 min-h-0">
    <div className="p-4 sm:p-6 border-b border-indigo-900 shrink-0">
      <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white">SIS</h1>
      <p className="text-indigo-300 text-sm mt-1">Student Information System</p>
    </div>

    <nav className="flex-1 p-4 space-y-1 overflow-y-auto">
      {menuItems.map((item) => (
        <NavLink
          key={item.path}
          to={`/${item.path}`}
          end
          onClick={onNavigate}
          className={({ isActive }) =>
            `w-full flex items-center space-x-3 px-4 py-3 rounded-xl transition-all ${
              isActive ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-950/50' : 'text-indigo-300 hover:bg-indigo-900 hover:text-white'
            }`
          }
        >
          <item.icon size={20} />
          <span className="font-medium">{item.label}</span>
        </NavLink>
      ))}
    </nav>

    <div className="p-4 border-t border-indigo-900 shrink-0 mt-auto">
      <div className="flex items-center space-x-3 mb-4 px-4 text-sm">
        <UserCircle size={20} className="text-indigo-400 shrink-0" />
        <div className="truncate min-w-0">
          <p className="text-xs text-indigo-300 mb-0.5">Signed in as</p>
          <p className="text-white text-sm font-semibold">{currentUser?.name || 'User'}</p>
          {(currentUser?.roles || []).length > 1 ? (
            <select
              value={userRole}
              onChange={(e) => {
                const next = e.target.value;
                setUserRole(next);
                if (typeof window !== 'undefined') {
                  window.localStorage.setItem(SIS_ACTIVE_ROLE_KEY, next);
                }
              }}
              className="mt-2 w-full bg-indigo-900 border border-indigo-700 rounded text-[11px] px-2 py-1 text-indigo-100"
            >
              {((currentUser?.roles || []).filter((r) => SIS_ALLOWED_ROLES.includes(r))).map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          ) : (
            <p className="mt-1 text-[11px] text-indigo-400 capitalize">{userRole}</p>
          )}
        </div>
      </div>
      <button
        type="button"
        onClick={() => handleLogout()}
        className="w-full flex items-center space-x-3 px-4 py-3 text-indigo-400 hover:text-white hover:bg-indigo-900 rounded-xl transition-colors"
      >
        <LogOut size={18} />
        <span className="text-sm font-medium">Logout</span>
      </button>
    </div>
  </div>
);

export default Sidebar;
