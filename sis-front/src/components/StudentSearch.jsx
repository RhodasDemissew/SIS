import React, { useDeferredValue, useId, useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { findStudents } from '../lib/findStudents';
import { useSchoolData } from '../lib/schoolData';

const MAX_RESULTS = 8;

/** Find a student by name, username or email. Works with the mouse or arrow keys and Enter. */
export default function StudentSearch({ onSelect, className = '' }) {
  const { students, metrics } = useSchoolData();
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const listId = useId();
  const query = useDeferredValue(text).trim();

  const matches = useMemo(() => (query ? findStudents(students, query) : []), [students, query]);
  const shown = matches.slice(0, MAX_RESULTS);
  const showList = open && query !== '';

  const choose = (student) => {
    setText('');
    setOpen(false);
    onSelect(student);
  };

  const onKeyDown = (e) => {
    if (e.key === 'Escape') {
      setOpen(false);
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (shown.length === 0) return;
      setOpen(true);
      setActive((i) => (i + (e.key === 'ArrowDown' ? 1 : shown.length - 1)) % shown.length);
    } else if (e.key === 'Enter' && showList && shown[active]) {
      e.preventDefault();
      choose(shown[active]);
    }
  };

  return (
    <div className={`relative ${className}`}>
      <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted pointer-events-none" aria-hidden="true" />
      <input
        type="text"
        role="combobox"
        aria-label="Find a student"
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={showList && shown[active] ? `${listId}-${active}` : undefined}
        autoComplete="off"
        value={text}
        placeholder="Find a student"
        onChange={(e) => {
          setText(e.target.value);
          setActive(0);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={onKeyDown}
        className="w-full pl-10 pr-3 py-2 rounded-lg border border-line-strong bg-surface text-sm text-ink placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-accent focus:border-accent"
      />
      {showList && (
        <div className="absolute left-0 right-0 top-full mt-1 z-40 rounded-lg border border-line bg-surface shadow-lg overflow-hidden">
          <ul id={listId} role="listbox" aria-label="Matching students">
            {shown.map((s, i) => (
              <li
                key={s.id}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={i === active}
                onMouseDown={(e) => e.preventDefault()}
                onMouseEnter={() => setActive(i)}
                onClick={() => choose(s)}
                className={`px-3 py-2 cursor-pointer ${i === active ? 'bg-accent-soft' : ''}`}
              >
                <p className="text-sm font-semibold text-ink truncate">{s.fullname}</p>
                <p className="text-xs text-muted truncate">{s.email || s.username}</p>
              </li>
            ))}
          </ul>
          {matches.length > shown.length && (
            <p className="px-3 py-2 text-xs text-muted border-t border-line">
              {matches.length - shown.length} more. Keep typing to narrow the list.
            </p>
          )}
          {matches.length === 0 && (
            <p className="px-3 py-3 text-sm text-muted">
              {metrics?.sync?.synced_at || students.length
                ? 'No student matches. Check the spelling or try their email.'
                : 'The student list is not ready yet.'}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
