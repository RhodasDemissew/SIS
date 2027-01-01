import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, LogOut, Moon, Sun } from 'lucide-react';
import { SIS_ALLOWED_ROLES } from '../lib/session';
import { useTheme } from '../lib/theme';
import Avatar from './Avatar';

const ROLE_NAMES = { admin: 'Administrator', student: 'Student' };

/** Two or more choices side by side, one of them on. options: [{ id, label, icon? }] */
function Choice({ label, options, value, onChange }) {
  return (
    <div role="group" aria-label={label}>
      <p className="mb-1.5 text-sm text-muted" aria-hidden="true">{label}</p>
      <div className="flex gap-1 rounded-lg bg-sunken p-1">
        {options.map(({ id, label: text, icon: Icon }) => (
          <button
            key={id}
            type="button"
            aria-pressed={value === id}
            onClick={() => onChange(id)}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-sm font-semibold ${
              value === id ? 'bg-accent text-white' : 'text-muted hover:text-ink'
            }`}
          >
            {Icon && <Icon size={16} aria-hidden="true" />}
            {text}
          </button>
        ))}
      </div>
    </div>
  );
}

export default function ProfileMenu({ user, role, onRoleChange, onLogout }) {
  const [open, setOpen] = useState(false);
  const [theme, setTheme] = useTheme();
  const box = useRef(null);
  const button = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onPointer = (e) => !box.current?.contains(e.target) && setOpen(false);
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const roles = (user?.roles || []).filter((r) => SIS_ALLOWED_ROLES.includes(r));

  return (
    <div
      ref={box}
      className="relative shrink-0"
      onBlur={(e) => e.relatedTarget && !box.current.contains(e.relatedTarget) && setOpen(false)}
    >
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        aria-label={user ? `Your account, ${user.name}` : 'Your account'}
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-2 rounded-full p-1 hover:bg-sunken md:pr-2"
      >
        <Avatar name={user?.name} size="sm" />
        <span className="hidden max-w-[10rem] truncate text-sm font-semibold text-ink md:block">{user?.name}</span>
        <ChevronDown size={16} aria-hidden="true" className={`hidden text-muted transition-transform md:block ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="absolute right-0 top-full z-50 mt-2 w-72 max-w-[calc(100vw-2rem)] rounded-2xl border border-line bg-surface shadow-xl">
          <div className="flex items-center gap-3 border-b border-line p-4">
            <Avatar name={user?.name} size="lg" />
            <div className="min-w-0">
              <p className="break-words font-bold leading-snug text-ink">{user?.name || 'Loading…'}</p>
              {user?.email && <p className="truncate text-sm text-muted" title={user.email}>{user.email}</p>}
              <p className="text-sm text-muted">{ROLE_NAMES[role]}</p>
            </div>
          </div>
          <div className="space-y-4 p-4">
            {roles.length > 1 && (
              <Choice label="View the SIS as" value={role} onChange={onRoleChange} options={roles.map((id) => ({ id, label: ROLE_NAMES[id] }))} />
            )}
            <Choice
              label="Appearance" value={theme} onChange={setTheme}
              options={[{ id: 'light', label: 'Light', icon: Sun }, { id: 'dark', label: 'Dark', icon: Moon }]}
            />
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="flex w-full items-center gap-2 rounded-b-2xl border-t border-line px-4 py-3 text-sm font-semibold text-ink hover:bg-sunken"
          >
            <LogOut size={18} aria-hidden="true" />
            Log out
          </button>
        </div>
      )}
    </div>
  );
}
