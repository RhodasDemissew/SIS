import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Download, RefreshCw } from 'lucide-react';
import GradeDetailModal from '../components/GradeDetailModal';
import InlineStateMessage from '../components/InlineStateMessage';
import StudentList from '../components/StudentList';
import { apiJson } from '../lib/api';
import { downloadCsv } from '../lib/csv';
import { SIS_NAV } from '../lib/nav';
import { useSchoolData } from '../lib/schoolData';
import { MSG } from '../userMessages';

const BANDS = [
  { title: 'Excelling', range: '70% and above', none: 'No courses at 70% or above.', has: (p) => p >= 70, bar: 'bg-emerald-600', text: 'text-emerald-800' },
  { title: 'Progressing', range: '50% to 69%', none: 'No courses between 50% and 69%.', has: (p) => p >= 50 && p < 70, bar: 'bg-amber-500', text: 'text-amber-800' },
  { title: 'Needs attention', range: 'below 50%', none: 'No courses below 50%.', has: (p) => p < 50, bar: 'bg-rose-600', text: 'text-rose-700' },
];

/** The course total in percent, or null when there is no grade yet. */
function percentOf(grade) {
  if (grade.course_total_percentage != null) return Number(grade.course_total_percentage);
  if (grade.grade != null && Number(grade.max_grade) > 0) return (Number(grade.grade) / Number(grade.max_grade)) * 100;
  return null;
}
const formatPercent = (p) => `${Number(p.toFixed(1))}%`;

/** One student's grades in every course. Students see only their own (lockedMoodleUserId). */
const GradeReports = ({ lockedMoodleUserId = null }) => {
  const { students } = useSchoolData();
  const [searchParams, setSearchParams] = useSearchParams();
  const isStudent = lockedMoodleUserId !== null;
  const studentId = String(isStudent ? lockedMoodleUserId : searchParams.get('student') ?? '');
  const student = students.find((s) => String(s.id) === studentId);
  const studentName = isStudent ? 'My grades' : student?.fullname || (studentId ? `Student ${studentId}` : '');

  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [openCourse, setOpenCourse] = useState(null);
  const latest = useRef(0);
  const reportRef = useRef(null);
  const scrollToReport = useRef(false);

  const load = useCallback(async (refresh = false) => {
    const request = ++latest.current;
    setLoading(true);
    setError(null);
    try {
      const data = await apiJson(`/api/moodle/site-students/${studentId}/grades${refresh ? '?refresh=1' : ''}`);
      if (request === latest.current) setReport(data);
    } catch {
      if (request === latest.current) setError(MSG.FETCH_GRADES_FAILED);
    } finally {
      if (request === latest.current) setLoading(false);
    }
  }, [studentId]);

  useEffect(() => {
    setReport(null);
    setOpenCourse(null);
    if (studentId) load();
    return () => {
      latest.current += 1;
    };
  }, [studentId, load]);

  const selectStudent = (s) => {
    // On a phone the grades are below the list, so go to them once they are on the page.
    scrollToReport.current = window.matchMedia('(max-width: 1023px)').matches && String(s.id) !== studentId;
    setSearchParams({ student: s.id });
  };
  useEffect(() => {
    if (!report || !scrollToReport.current) return;
    scrollToReport.current = false;
    reportRef.current?.scrollIntoView({ block: 'start' });
  }, [report]);

  const closeCourse = useCallback(() => setOpenCourse(null), []);

  const rows = (report?.grades || []).map((g) => ({ ...g, name: g.course_name || `Course ${g.course_id}`, percent: percentOf(g) }));
  const graded = rows.filter((r) => r.percent !== null);
  const average = graded.length ? graded.reduce((sum, r) => sum + r.percent, 0) / graded.length : null;

  const exportCsv = () => {
    const name = (student?.fullname || 'grades').replace(/[^\p{L}\p{N}\s-]/gu, '').trim().replace(/\s+/g, '-');
    downloadCsv(`${name}-${new Date().toISOString().slice(0, 10)}.csv`, [
      ['Course', 'Course total %'],
      ...rows.map((r) => [r.name, r.percent === null ? '' : Number(r.percent.toFixed(2))]),
    ]);
  };

  const button =
    'inline-flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-semibold text-gray-800 hover:border-indigo-600 hover:text-indigo-800 disabled:opacity-60 disabled:pointer-events-none';

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <h2 className="text-2xl font-bold text-gray-900">{SIS_NAV.moodle.label}</h2>

      <div className={isStudent ? '' : 'grid gap-6 lg:grid-cols-[20rem_minmax(0,1fr)] lg:items-start'}>
        {!isStudent && <StudentList selectedId={studentId} onSelect={selectStudent} />}

        <section ref={reportRef} aria-label="Grades" className="min-w-0 rounded-xl border border-gray-200 bg-white">
          {studentId ? (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-gray-200 p-4">
                <div className="min-w-0 flex-1 basis-60">
                  <h3 className="text-lg font-bold text-gray-900 break-words">{studentName}</h3>
                  {!isStudent && student && <p className="text-sm text-gray-600 break-words">{student.email || student.username}</p>}
                  <p className="mt-1 min-h-[1.25rem] text-sm text-gray-600" role="status">
                    {loading ? 'Loading grades…' : average !== null && (
                      <>
                        Average <strong className="text-gray-900">{formatPercent(average)}</strong> across{' '}
                        {graded.length === 1 ? '1 graded course' : `${graded.length} graded courses`}
                      </>
                    )}
                  </p>
                </div>
                <div className="flex gap-2 shrink-0">
                  {!isStudent && (
                    <button type="button" onClick={() => load(true)} disabled={loading} className={button}>
                      <RefreshCw size={16} aria-hidden="true" className={loading ? 'animate-spin motion-reduce:animate-none' : ''} />
                      Update
                    </button>
                  )}
                  <button type="button" onClick={exportCsv} disabled={rows.length === 0} className={button}>
                    <Download size={16} aria-hidden="true" />
                    Export CSV
                  </button>
                </div>
              </div>

              {error && <div className="p-4"><InlineStateMessage type="error">{error}</InlineStateMessage></div>}
              {report?.incomplete && <div className="p-4"><InlineStateMessage type="warning">{MSG.GRADES_INCOMPLETE}</InlineStateMessage></div>}
              {report && !loading && rows.length === 0 && (
                <p className="p-4 text-sm text-gray-600">{isStudent ? 'You have' : 'This student has'} no courses with grades yet.</p>
              )}
              {rows.length > 0 && (
                <ul className="divide-y divide-gray-100">
                  {rows.map((course, index) => (
                    <li key={course.course_id ?? index}>
                      <button
                        type="button"
                        disabled={!course.course_id}
                        onClick={() => setOpenCourse({ course_id: course.course_id, course_name: course.name, student_name: isStudent ? '' : studentName })}
                        className="group flex w-full items-center gap-4 px-4 py-3 text-left text-sm hover:bg-gray-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-600"
                      >
                        <span className="min-w-0 flex-1 font-semibold text-gray-900">{course.name}</span>
                        <span className={`tabular-nums ${course.percent === null ? 'text-gray-600' : 'font-bold text-gray-900'}`}>
                          {course.percent === null ? 'No grade yet' : formatPercent(course.percent)}
                        </span>
                        <span className="hidden sm:inline font-semibold text-indigo-700 group-hover:underline">View details</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </>
          ) : (
            <p className="p-6 text-gray-600">Select a student from the list to see their grades.</p>
          )}
        </section>
      </div>

      {graded.length > 0 && (
        <section aria-labelledby="performance-title" className="rounded-xl border border-gray-200 bg-white p-4 sm:p-6">
          <h3 id="performance-title" className="text-lg font-bold text-gray-900">Course performance overview</h3>
          <div className="mt-4 grid gap-8 md:grid-cols-3">
            {BANDS.map((band) => {
              const courses = graded.filter((r) => band.has(r.percent)).sort((a, b) => b.percent - a.percent);
              return (
                <div key={band.title} className="min-w-0">
                  <h4 className={`font-bold ${band.text}`}>
                    {band.title} <span className="text-sm font-normal text-gray-600">{band.range}</span>
                  </h4>
                  {courses.length === 0 ? (
                    <p className="mt-3 text-sm text-gray-600">{band.none}</p>
                  ) : (
                    <ul className="mt-3 space-y-3">
                      {courses.map((course, index) => (
                        <li key={course.course_id ?? index} className="text-sm">
                          <span className="flex justify-between gap-3">
                            <span className="min-w-0 text-gray-800">{course.name}</span>
                            <span className={`font-bold tabular-nums ${band.text}`}>{formatPercent(course.percent)}</span>
                          </span>
                          <span className="mt-1 block h-2 rounded-sm bg-gray-100" aria-hidden="true">
                            <span className={`block h-2 rounded-sm ${band.bar}`} style={{ width: `${Math.max(0, Math.min(100, course.percent))}%` }} />
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {openCourse && <GradeDetailModal studentId={studentId} course={openCourse} onClose={closeCourse} />}
    </div>
  );
};

export default GradeReports;
