import React from 'react';
import { NavLink } from 'react-router-dom';
import { LogOut } from 'lucide-react';
import Logo from './Logo';

const Sidebar = ({ menuItems, onLogout, onNavigate }) => (
  <div className="flex min-h-0 flex-1 flex-col">
    <div className="flex shrink-0 items-center gap-3 p-5">
      <Logo size={44} />
      <div>
        <p className="text-xl font-bold leading-tight text-white">SIS</p>
        <p className="text-sm leading-tight text-indigo-200">Student Information System</p>
      </div>
    </div>

    <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-2" aria-label="Main">
      {menuItems.map((item) => (
        <NavLink
          key={item.path}
          to={`/${item.path}`}
          end
          onClick={onNavigate}
          className={({ isActive }) =>
            `flex items-center gap-3 rounded-xl px-4 py-3 font-semibold transition-colors focus-visible:outline-white ${
              isActive ? 'bg-indigo-600 text-white' : 'text-indigo-200 hover:bg-white/10 hover:text-white'
            }`
          }
        >
          <item.icon size={20} aria-hidden="true" />
          {item.label}
        </NavLink>
      ))}
    </nav>

    <div className="shrink-0 border-t border-white/10 p-3">
      <button
        type="button"
        onClick={onLogout}
        className="flex w-full items-center gap-3 rounded-xl px-4 py-3 font-semibold text-indigo-200 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-white"
      >
        <LogOut size={20} aria-hidden="true" />
        Log out
      </button>
    </div>
  </div>
);

export default Sidebar;
