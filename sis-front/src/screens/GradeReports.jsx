import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Download, RefreshCw } from 'lucide-react';
import GradeDetailModal from '../components/GradeDetailModal';
import InlineStateMessage from '../components/InlineStateMessage';
import StudentSearch from '../components/StudentSearch';
import { apiJson } from '../lib/api';
import { downloadCsv } from '../lib/csv';
import { SIS_NAV } from '../lib/nav';
import { useSchoolData } from '../lib/schoolData';
import { MSG } from '../userMessages';

const BANDS = [
  { title: 'Needs attention', range: 'below 50%', has: (p) => p !== null && p < 50, bar: 'bg-rose-600', text: 'text-rose-700' },
  { title: 'Progressing', range: '50% to 69%', has: (p) => p !== null && p >= 50 && p < 70, bar: 'bg-amber-500', text: 'text-amber-800' },
  { title: 'Excelling', range: '70% and above', has: (p) => p !== null && p >= 70, bar: 'bg-emerald-600', text: 'text-emerald-800' },
  { title: 'No grade yet', range: '', has: (p) => p === null },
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

  const closeCourse = useCallback(() => setOpenCourse(null), []);

  if (!studentId && !isStudent) {
    return (
      <div className="mx-auto max-w-xl pt-6 sm:pt-16">
        <h2 className="text-2xl font-bold text-gray-900">{SIS_NAV.moodle.label}</h2>
        <p className="mt-1 mb-4 text-gray-600">Type a name, username or email to see that student&apos;s grades.</p>
        <StudentSearch autoFocus onSelect={(s) => setSearchParams({ student: s.id })} />
      </div>
    );
  }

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

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h2 className="text-2xl font-bold text-gray-900 break-words">{studentName}</h2>
          {!isStudent && student && <p className="text-gray-600 break-words">{student.email || student.username}</p>}
          <p className="mt-1 min-h-[1.5rem] text-gray-600" role="status">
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
            <button
              type="button"
              onClick={() => load(true)}
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-semibold text-gray-800 hover:border-indigo-600 hover:text-indigo-800 disabled:opacity-60"
            >
              <RefreshCw size={16} aria-hidden="true" className={loading ? 'animate-spin motion-reduce:animate-none' : ''} />
              Update
            </button>
          )}
          <button
            type="button"
            onClick={exportCsv}
            disabled={rows.length === 0}
            className="inline-flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-semibold text-gray-800 hover:border-indigo-600 hover:text-indigo-800 disabled:opacity-60"
          >
            <Download size={16} aria-hidden="true" />
            Export CSV
          </button>
        </div>
      </div>

      {error && <InlineStateMessage type="error">{error}</InlineStateMessage>}
      {report?.incomplete && <InlineStateMessage type="warning">{MSG.GRADES_INCOMPLETE}</InlineStateMessage>}
      {report && !loading && rows.length === 0 && (
        <InlineStateMessage>{isStudent ? 'You have' : 'This student has'} no courses with grades yet.</InlineStateMessage>
      )}

      {BANDS.map((band) => {
        const courses = rows.filter((r) => band.has(r.percent)).sort((a, b) => a.percent - b.percent || a.name.localeCompare(b.name));
        if (courses.length === 0) return null;
        return (
          <section key={band.title} aria-label={band.title}>
            <h3 className="font-bold text-gray-900">
              {band.title} {band.range && <span className="font-normal text-gray-600">{band.range}</span>}
            </h3>
            <ul className="mt-2 divide-y divide-gray-100 rounded-xl border border-gray-200 bg-white">
              {courses.map((course, index) => (
                <li key={course.course_id ?? index}>
                  <button
                    type="button"
                    disabled={!course.course_id}
                    onClick={() => setOpenCourse({ course_id: course.course_id, course_name: course.name, student_name: isStudent ? '' : studentName })}
                    className="group flex w-full items-center gap-4 px-4 py-3 text-left hover:bg-gray-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-600"
                  >
                    <span className="min-w-0 flex-1 text-sm font-semibold text-gray-900 group-hover:text-indigo-800 group-hover:underline">
                      {course.name}
                    </span>
                    {course.percent !== null && (
                      <>
                        <span className="hidden h-2 w-40 rounded-sm bg-gray-100 sm:block" aria-hidden="true">
                          <span className={`block h-2 rounded-sm ${band.bar}`} style={{ width: `${Math.max(0, Math.min(100, course.percent))}%` }} />
                        </span>
                        <span className={`w-16 text-right font-bold tabular-nums ${band.text}`}>{formatPercent(course.percent)}</span>
                      </>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        );
      })}

      {openCourse && <GradeDetailModal studentId={studentId} course={openCourse} onClose={closeCourse} />}
    </div>
  );
};

export default GradeReports;
