import React from 'react';
import { BookOpen, BookX, Layers, RefreshCw, Users } from 'lucide-react';
import BarList from '../components/charts/BarList';
import ChartCard from '../components/charts/ChartCard';
import ColumnChart from '../components/charts/ColumnChart';
import GrowthChart from '../components/charts/GrowthChart';
import InlineStateMessage from '../components/InlineStateMessage';
import { DashboardSkeleton } from '../components/Skeleton';
import StatTile from '../components/StatTile';
import WelcomeBanner from '../components/WelcomeBanner';
import { schoolYear, sortGradeLevels } from '../lib/gradeLevels';
import { SIS_NAV } from '../lib/nav';
import { useSchoolData } from '../lib/schoolData';

const formatTime = (iso) =>
  new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const gradeLink = (id) => `/${SIS_NAV.curriculum.path}?grade=${id}`;

function Growth({ history }) {
  const points = history.map((h) => ({ day: h.day, value: h.students }));
  if (points.length < 2) {
    return (
      <ChartCard title="Students over time">
        <p className="text-sm text-muted">The graph appears once the SIS has numbers from two different days. Each day you open the dashboard adds a point.</p>
      </ChartCard>
    );
  }
  const change = points[points.length - 1].value - points[0].value;
  const since = new Date(`${points[0].day}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
  const note = change === 0
    ? `The same number of students as on ${since}.`
    : `${Math.abs(change).toLocaleString()} ${change > 0 ? 'more' : 'fewer'} ${Math.abs(change) === 1 ? 'student' : 'students'} than on ${since}.`;
  return (
    <ChartCard title="Students over time" note={note}>
      <GrowthChart points={points} unit="students" />
      <details className="mt-3 text-sm text-muted">
        <summary className="w-fit cursor-pointer font-semibold text-accent-text">Show as a table</summary>
        <div className="mt-2 max-h-56 overflow-y-auto">
          <table className="w-full max-w-sm text-left tabular-nums">
            <thead><tr className="border-b"><th className="py-1.5 font-semibold">Day</th><th className="py-1.5 text-right font-semibold">Students</th><th className="py-1.5 text-right font-semibold">Courses</th></tr></thead>
            <tbody>
              {[...history].reverse().map((h) => (
                <tr key={h.day} className="border-b text-ink">
                  <td className="py-1.5">{new Date(`${h.day}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}</td>
                  <td className="py-1.5 text-right">{h.students.toLocaleString()}</td>
                  <td className="py-1.5 text-right">{h.courses.toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </ChartCard>
  );
}

function Programmes({ title, programmes, emptyNames }) {
  return (
    <ChartCard title={title} note="Select a programme to see its courses.">
      {programmes.length > 0 ? (
        <BarList items={programmes.map((p) => ({ key: p.id, label: p.name, value: p.count, to: gradeLink(p.id) }))} />
      ) : (
        <p className="text-sm text-muted">Nobody is enrolled here yet.</p>
      )}
      {emptyNames.length > 0 && (
        <details className="mt-4 text-sm text-muted">
          <summary className="w-fit cursor-pointer font-semibold text-accent-text">{emptyNames.length} without students</summary>
          <p className="mt-2 max-w-prose">{emptyNames.join(', ')}</p>
        </details>
      )}
    </ChartCard>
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
  const largest = metrics?.largest_courses || [];
  const sizes = (metrics?.course_sizes || []).map((s) => {
    const label = s.max === null ? `${s.min}+` : `${s.min}–${s.max}`;
    return { key: s.min, label, name: `${label} students`, value: s.courses };
  });

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <WelcomeBanner
        title={lmsName}
        action={
          <button
            type="button"
            onClick={sync}
            disabled={syncing || !metrics}
            className="inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-sm font-semibold text-night hover:bg-indigo-100 focus-visible:outline-white disabled:pointer-events-none disabled:opacity-70"
          >
            <RefreshCw size={16} className={syncing ? 'animate-spin motion-reduce:animate-none' : ''} aria-hidden="true" />
            {syncing ? 'Updating' : 'Update now'}
          </button>
        }
      >
        <p className="min-h-[1.5rem]" role="status">{status}</p>
      </WelcomeBanner>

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
          <dl className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatTile icon={Users} label="Students" value={metrics.total_students} note="Each counted once" />
            <StatTile icon={BookOpen} label="Courses" value={metrics.total_courses} />
            <StatTile icon={BookX} label="Courses without students" value={metrics.empty_courses} />
            <StatTile icon={Layers} label="Grade levels in use" value={withStudents.length} note={`of ${metrics.total_categories}`} />
          </dl>
          {years.length > 0 && (
            <ChartCard title="Students in each grade" note="Select a grade to see its courses.">
              <ColumnChart unit="students" items={years.map((y) => ({ key: y.id, label: y.label, name: y.name, value: y.count, to: gradeLink(y.id) }))} />
            </ChartCard>
          )}
          {metrics.history && <Growth history={metrics.history} />}
          <div className="grid items-start gap-6 lg:grid-cols-2">
            {largest.length > 0 && (
              <ChartCard title="Largest courses" note="Students enrolled. Select a course to see its grades.">
                <BarList
                  labelWidth="w-1/2"
                  items={largest.map((c) => ({ key: c.id, label: c.name, value: c.student_count, to: `${gradeLink(c.category_id)}&course=${c.id}` }))}
                />
              </ChartCard>
            )}
            {sizes.length > 0 && (
              <ChartCard title="Course sizes" note="Number of courses by how many students they have.">
                <ColumnChart unit="courses" items={sizes} />
              </ChartCard>
            )}
          </div>
          <Programmes title={years.length > 0 ? 'Other programmes' : 'Students in each programme'} programmes={programmes} emptyNames={emptyNames} />
        </>
      ) : syncing ? (
        <>
          <InlineStateMessage>
            This is the first update, so there are no numbers to show yet. They will appear here when it finishes.
          </InlineStateMessage>
          <DashboardSkeleton label="" />
        </>
      ) : (
        !metrics && !loadFailed && <DashboardSkeleton label="Loading the dashboard…" />
      )}
    </div>
  );
};

export default AdminDashboard;
