import React from 'react';
import { Link } from 'react-router-dom';
import { RefreshCw } from 'lucide-react';
import InlineStateMessage from '../components/InlineStateMessage';
import { schoolYear, sortGradeLevels } from '../lib/gradeLevels';
import { SIS_NAV } from '../lib/nav';
import { useSchoolData } from '../lib/schoolData';

const formatTime = (iso) =>
  new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const gradeLink = (id) => `/${SIS_NAV.curriculum.path}?grade=${id}`;
const countStudents = (n) => (n === 1 ? '1 student' : `${n.toLocaleString()} students`);

function Figure({ label, value, note }) {
  return (
    <div className="py-4 sm:px-6 sm:first:pl-0">
      <dt className="text-sm text-gray-600">{label}</dt>
      <dd className="mt-1 text-3xl font-bold text-gray-900 tabular-nums">{value.toLocaleString()}</dd>
      {note && <dd className="mt-0.5 text-sm text-gray-600">{note}</dd>}
    </div>
  );
}

/** Pre-KG to Grade 12 side by side, in the order pupils move through the school. */
function SchoolYears({ years }) {
  const max = Math.max(1, ...years.map((y) => y.count));
  return (
    <section aria-labelledby="years-title" className="rounded-xl border border-gray-200 bg-white p-4 sm:p-6">
      <h3 id="years-title" className="text-lg font-bold text-gray-900">Students in each grade</h3>
      <p className="text-sm text-gray-600">Select a grade to see its courses.</p>
      <ol className="mt-6 flex items-stretch gap-1 sm:gap-3">
        {years.map((year) => (
          <li key={year.id} className="flex-1 min-w-0">
            <Link
              to={gradeLink(year.id)}
              aria-label={`${year.name}: ${countStudents(year.count)}`}
              className="group block rounded-md focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2"
            >
              <span className="flex h-48 flex-col justify-end">
                <span className="text-center text-xs sm:text-sm font-semibold text-gray-900 tabular-nums">{year.count}</span>
                <span
                  className="mt-1 block rounded-t bg-indigo-600 group-hover:bg-indigo-800"
                  style={{ height: `${(year.count / max) * 85}%` }}
                />
              </span>
              <span className="block border-t-2 border-indigo-950 pt-1.5 text-center text-xs sm:text-sm text-gray-700 group-hover:text-indigo-800 group-hover:underline">
                {year.label}
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Programmes({ title, programmes, emptyNames }) {
  const max = Math.max(1, ...programmes.map((p) => p.count));
  return (
    <section aria-labelledby="programmes-title" className="rounded-xl border border-gray-200 bg-white p-4 sm:p-6">
      <h3 id="programmes-title" className="text-lg font-bold text-gray-900">{title}</h3>
      {programmes.length > 0 ? (
        <ul className="mt-3 divide-y divide-gray-100">
          {programmes.map((p) => (
            <li key={p.id}>
              <Link to={gradeLink(p.id)} className="flex items-center gap-4 py-2.5 text-sm hover:text-indigo-800">
                <span className="w-1/2 sm:w-1/3 truncate font-semibold" title={p.name}>{p.name}</span>
                <span className="flex-1" aria-hidden="true">
                  <span className="block h-2 rounded-sm bg-indigo-600" style={{ width: `${(p.count / max) * 100}%`, minWidth: 2 }} />
                </span>
                <span className="w-24 text-right tabular-nums text-gray-700">{countStudents(p.count)}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-sm text-gray-600">Nobody is enrolled here yet.</p>
      )}
      {emptyNames.length > 0 && (
        <details className="mt-4 text-sm text-gray-600">
          <summary className="cursor-pointer w-fit font-semibold text-indigo-700 hover:text-indigo-900">
            {emptyNames.length} without students
          </summary>
          <p className="mt-2 max-w-prose">{emptyNames.join(', ')}</p>
        </details>
      )}
    </section>
  );
}

const AdminDashboard = () => {
  const { metrics, loadFailed, syncing, sync, reload, lmsName } = useSchoolData();
  const syncedAt = metrics?.sync?.synced_at;

  let status = 'Loading…';
  if (syncing) status = `Getting the latest from ${lmsName}. This takes a minute or two, and you can keep working.`;
  else if (syncedAt) status = `Last updated ${formatTime(syncedAt)}`;
  else if (metrics || loadFailed) status = '';

  const levels = sortGradeLevels(
    (metrics?.students_per_category || []).map((c) => ({ id: c.category_id, name: c.category_name.trim(), count: c.student_count }))
  );
  const withStudents = levels.filter((l) => l.count > 0);
  const years = withStudents.map((l) => ({ ...l, ...schoolYear(l.name) })).filter((l) => l.label);
  const programmes = withStudents.filter((l) => !schoolYear(l.name)).sort((a, b) => b.count - a.count);
  const emptyNames = levels.filter((l) => l.count === 0).map((l) => l.name);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">{lmsName}</h2>
          <p className="mt-1 min-h-[1.5rem] text-gray-600" role="status">{status}</p>
        </div>
        <button
          type="button"
          onClick={sync}
          disabled={syncing || !metrics}
          className="inline-flex w-fit items-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-semibold text-gray-800 hover:border-indigo-600 hover:text-indigo-800 disabled:opacity-60 disabled:pointer-events-none"
        >
          <RefreshCw size={16} className={syncing ? 'animate-spin motion-reduce:animate-none' : ''} aria-hidden="true" />
          {syncing ? 'Updating' : 'Update now'}
        </button>
      </div>

      {loadFailed && (
        <InlineStateMessage type="error">
          The dashboard could not be loaded. Check your internet connection, then{' '}
          <button type="button" onClick={reload} className="font-semibold underline">try again</button>.
        </InlineStateMessage>
      )}
      {!syncing && metrics?.sync?.last_failed && (
        <InlineStateMessage type="warning">
          {syncedAt
            ? `${lmsName} could not finish the last update, so these are the complete numbers from ${formatTime(syncedAt)}. Try "Update now" in a few minutes.`
            : `${lmsName} could not finish the first update. Try "Update now" in a few minutes.`}
        </InlineStateMessage>
      )}
      {metrics?.unreadable_courses > 0 && (
        <InlineStateMessage type="warning">
          {lmsName} did not let the SIS read {metrics.unreadable_courses === 1 ? '1 course' : `${metrics.unreadable_courses} courses`}, so
          students who are only in {metrics.unreadable_courses === 1 ? 'that course' : 'those courses'} are missing from these numbers.
        </InlineStateMessage>
      )}

      {syncedAt ? (
        <>
          <dl className="grid grid-cols-2 gap-x-6 border-y border-gray-300 sm:grid-cols-4 sm:gap-x-0 sm:divide-x sm:divide-gray-200">
            <Figure label="Students" value={metrics.total_students} note="Each counted once" />
            <Figure label="Courses" value={metrics.total_courses} />
            <Figure label="Courses without students" value={metrics.empty_courses} />
            <Figure label="Grade levels in use" value={withStudents.length} note={`of ${metrics.total_categories}`} />
          </dl>
          {years.length > 0 && <SchoolYears years={years} />}
          <Programmes title={years.length > 0 ? 'Other programmes' : 'Students in each programme'} programmes={programmes} emptyNames={emptyNames} />
        </>
      ) : (
        syncing && (
          <InlineStateMessage>
            This is the first update, so there are no numbers to show yet. They will appear here when it finishes.
          </InlineStateMessage>
        )
      )}
    </div>
  );
};

export default AdminDashboard;
