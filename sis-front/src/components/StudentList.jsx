import React, { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import { findStudents } from '../lib/findStudents';
import { useSchoolData } from '../lib/schoolData';
import InlineStateMessage from './InlineStateMessage';

/** Every student in a scrolling list, with a box to narrow it down. */
export default function StudentList({ selectedId, onSelect }) {
  const { students, metrics, loadFailed, syncing } = useSchoolData();
  const [text, setText] = useState('');
  const query = useDeferredValue(text);
  const shown = useMemo(() => findStudents(students, query), [students, query]);
  const listRef = useRef(null);

  // Bring the chosen student into view inside the list, for example after a search on another page.
  useEffect(() => {
    const list = listRef.current;
    const row = list?.querySelector('[aria-current="true"]');
    if (!row) return;
    const top = row.offsetTop;
    if (top < list.scrollTop || top + row.offsetHeight > list.scrollTop + list.clientHeight) {
      list.scrollTop = top - list.clientHeight / 2;
    }
  }, [selectedId, students]);

  let empty = null;
  if (students.length === 0) {
    if (loadFailed) empty = 'The student list could not be loaded. Check your internet connection and reload the page.';
    else if (syncing) empty = 'Getting the student list from the LMS. This takes a minute or two.';
    else empty = metrics ? 'There are no students to show yet.' : 'Loading students…';
  } else if (shown.length === 0) {
    empty = 'No student matches. Check the spelling or try their email.';
  }

  return (
    <section aria-label="Students" className="rounded-xl border border-gray-200 bg-white">
      <div className="p-4 border-b border-gray-200">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="font-bold text-gray-900">Students</h3>
          {students.length > 0 && (
            <span className="text-sm text-gray-600 tabular-nums" role="status">
              {query.trim() ? `${shown.length.toLocaleString()} of ${students.length.toLocaleString()}` : students.length.toLocaleString()}
            </span>
          )}
        </div>
        <div className="relative mt-3">
          <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500 pointer-events-none" aria-hidden="true" />
          <input
            type="search"
            aria-label="Search students"
            placeholder="Search name, username or email"
            autoComplete="off"
            value={text}
            onChange={(e) => setText(e.target.value)}
            className="w-full pl-10 pr-3 py-2 rounded-lg border border-gray-300 bg-white text-sm text-gray-900 placeholder:text-gray-500 focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:border-indigo-600"
          />
        </div>
      </div>
      {empty ? (
        <div className="p-4"><InlineStateMessage>{empty}</InlineStateMessage></div>
      ) : (
        <ul ref={listRef} className="relative max-h-64 lg:max-h-[28rem] overflow-y-auto divide-y divide-gray-100">
          {shown.map((s) => {
            const selected = String(s.id) === selectedId;
            return (
              <li key={s.id}>
                <button
                  type="button"
                  aria-current={selected ? 'true' : undefined}
                  onClick={() => onSelect(s)}
                  className={`block w-full px-4 py-2.5 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-600 ${
                    selected ? 'bg-indigo-600 text-white' : 'text-gray-900 hover:bg-indigo-50'
                  }`}
                >
                  <span className="block truncate text-sm font-semibold">{s.fullname}</span>
                  <span className={`block truncate text-xs ${selected ? 'text-indigo-100' : 'text-gray-600'}`}>{s.email || s.username}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
