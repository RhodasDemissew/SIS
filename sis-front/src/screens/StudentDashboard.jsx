import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDown, ArrowUp, BookOpen, Printer } from 'lucide-react';
import BandLegend from '../components/BandLegend';
import BarList from '../components/charts/BarList';
import ChartCard from '../components/charts/ChartCard';
import ColumnChart from '../components/charts/ColumnChart';
import GradeDetailModal from '../components/GradeDetailModal';
import InlineStateMessage from '../components/InlineStateMessage';
import ProgressRing from '../components/ProgressRing';
import { DashboardSkeleton } from '../components/Skeleton';
import StatTile from '../components/StatTile';
import WelcomeBanner from '../components/WelcomeBanner';
import { apiJson } from '../lib/api';
import { bandOf, formatPercent, spread, summarize } from '../lib/grades';
import { SIS_NAV } from '../lib/nav';
import { MSG } from '../userMessages';

const StudentDashboard = ({ moodleUserId, studentName }) => {
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(!!moodleUserId);
  const [error, setError] = useState(null);
  const [openCourse, setOpenCourse] = useState(null);

  useEffect(() => {
    if (!moodleUserId) return undefined;
    let cancelled = false;
    setLoading(true);
    setError(null);
    apiJson(`/api/moodle/site-students/${moodleUserId}/grades`)
      .then((data) => !cancelled && setReport(data))
      .catch(() => !cancelled && setError(MSG.LOAD_GRADE_OVERVIEW))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [moodleUserId]);

  const closeCourse = React.useCallback(() => setOpenCourse(null), []);

  // Courses without a grade yet are left out of the average, not counted as 0%.
  const { rows, graded, average } = useMemo(() => summarize(report?.grades || []), [report]);
  const bars = (courses) => courses.map((course, index) => ({
    key: course.course_id ?? index,
    label: course.name,
    value: course.percent,
    text: formatPercent(course.percent),
    bar: bandOf(course.percent).bar,
    onClick: course.course_id ? () => setOpenCourse({ course_id: course.course_id, course_name: course.name }) : undefined,
  }));
  const toWorkOn = graded.filter((c) => c.percent < 70).slice(-3).reverse();
  const waiting = rows.length - graded.length;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <WelcomeBanner
        title={`Hello, ${studentName || 'student'}`}
        action={graded.length > 0 && (
          <Link
            to={`/${SIS_NAV.moodle.path}`}
            className="inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-sm font-semibold text-night hover:bg-indigo-100 focus-visible:outline-white"
          >
            <Printer size={16} aria-hidden="true" />
            Print my report card
          </Link>
        )}
      >
        <p role="status">{loading ? 'Loading your latest grades…' : 'Your grades across all your courses.'}</p>
      </WelcomeBanner>

      {error && <InlineStateMessage type="error">{error}</InlineStateMessage>}
      {report?.incomplete && <InlineStateMessage type="warning">{MSG.GRADES_INCOMPLETE}</InlineStateMessage>}
      {loading && <DashboardSkeleton label="Loading your grades…" />}

      {!loading && report && graded.length === 0 && (
        <InlineStateMessage>
          {rows.length === 0 ? 'You have no courses with grades yet.' : `None of your ${rows.length} courses has a grade yet.`} Your average and graphs appear here after your first grade.
        </InlineStateMessage>
      )}

      {!loading && graded.length > 0 && (
        <>
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,2fr)]">
            <div className="card flex items-center p-5"><ProgressRing percent={average} label="My average" size={128} /></div>
            <dl className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <StatTile icon={BookOpen} label="My courses" value={rows.length} note={waiting > 0 ? `${waiting} without a grade yet` : 'All have a grade'} />
              <StatTile icon={ArrowUp} label="Best course" value={formatPercent(graded[0].percent)} note={graded[0].name} />
              <StatTile icon={ArrowDown} label="Lowest course" value={formatPercent(graded[graded.length - 1].percent)} note={graded[graded.length - 1].name} />
            </dl>
          </div>

          <ChartCard title="Every course" note="Select a course to see each grade in it.">
            <BandLegend />
            <div className="mt-4"><BarList items={bars(graded)} max={100} /></div>
          </ChartCard>

          <div className="grid items-start gap-6 lg:grid-cols-3">
            <ChartCard title="My strongest courses"><BarList items={bars(graded.slice(0, 3))} max={100} stacked /></ChartCard>
            <ChartCard title="Worth some extra work">
              {toWorkOn.length > 0
                ? <BarList items={bars(toWorkOn)} max={100} stacked />
                : <p className="text-sm text-muted">Every graded course is at 70% or above. Keep going.</p>}
            </ChartCard>
            <ChartCard title="How my grades spread" note="Number of courses in each range.">
              <ColumnChart
                unit="courses" height="h-28"
                items={spread(graded.map((c) => c.percent)).map((r) => ({ key: r.min, label: r.min === 0 ? '<50' : `${r.min}+`, name: r.label, value: r.count }))}
              />
            </ChartCard>
          </div>
        </>
      )}

      {openCourse && <GradeDetailModal studentId={moodleUserId} course={openCourse} onClose={closeCourse} />}
    </div>
  );
};

export default StudentDashboard;
