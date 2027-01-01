import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Download, Printer, RefreshCw } from 'lucide-react';
import Avatar from '../components/Avatar';
import BarList from '../components/charts/BarList';
import ChartCard from '../components/charts/ChartCard';
import GradeDetailModal from '../components/GradeDetailModal';
import InlineStateMessage from '../components/InlineStateMessage';
import ProgressRing from '../components/ProgressRing';
import ReportCard from '../components/ReportCard';
import { SkeletonRows } from '../components/Skeleton';
import StudentList from '../components/StudentList';
import { apiJson } from '../lib/api';
import { downloadCsv } from '../lib/csv';
import { BANDS, formatPercent, summarize } from '../lib/grades';
import { SIS_NAV } from '../lib/nav';
import { useSchoolData } from '../lib/schoolData';
import { MSG } from '../userMessages';

/** One student's grades in every course. Students see only their own (lockedMoodleUserId). */
const GradeReports = ({ lockedMoodleUserId = null, ownName = '', ownAccount = '', site }) => {
  const { students } = useSchoolData();
  const [searchParams, setSearchParams] = useSearchParams();
  const isStudent = lockedMoodleUserId !== null;
  const studentId = String(isStudent ? lockedMoodleUserId : searchParams.get('student') ?? '');
  const student = students.find((s) => String(s.id) === studentId);
  const studentName = isStudent ? 'My grades' : student?.fullname || (studentId ? `Student ${studentId}` : '');

  const hasName = isStudent || Boolean(student); // No report card without the student's real name.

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

  const { rows, graded, average } = useMemo(() => summarize(report?.grades || []), [report]);
  const openDetails = (course) =>
    setOpenCourse({ course_id: course.course_id, course_name: course.name, student_name: isStudent ? '' : studentName });

  const exportCsv = () => {
    const name = (student?.fullname || 'grades').replace(/[^\p{L}\p{N}\s-]/gu, '').trim().replace(/\s+/g, '-');
    downloadCsv(`${name}-${new Date().toISOString().slice(0, 10)}.csv`, [
      ['Course', 'Course total %'],
      ...rows.map((r) => [r.name, r.percent === null ? '' : Number(r.percent.toFixed(2))]),
    ]);
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <h2 className="text-2xl font-bold text-ink">{SIS_NAV.moodle.label}</h2>

      <div className={isStudent ? '' : 'grid gap-6 lg:grid-cols-[20rem_minmax(0,1fr)] lg:items-start'}>
        {!isStudent && <StudentList selectedId={studentId} onSelect={selectStudent} />}

        <section ref={reportRef} aria-label="Grades" className="card min-w-0">
          {studentId ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-4 border-b p-4 sm:p-5">
                <div className="flex min-w-0 flex-1 basis-60 items-center gap-3">
                  <Avatar name={isStudent ? ownName : student?.fullname} size="lg" />
                  <div className="min-w-0">
                    <h3 className="break-words text-lg font-bold text-ink">{studentName}</h3>
                    {!isStudent && student && <p className="break-words text-sm text-muted">{student.email || student.username}</p>}
                    <p className="text-sm text-muted" role="status">{loading && 'Loading grades…'}</p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {!isStudent && (
                    <button type="button" onClick={() => load(true)} disabled={loading} className="btn">
                      <RefreshCw size={16} aria-hidden="true" className={loading ? 'animate-spin motion-reduce:animate-none' : ''} />
                      Update
                    </button>
                  )}
                  <button type="button" onClick={exportCsv} disabled={rows.length === 0} className="btn">
                    <Download size={16} aria-hidden="true" />
                    Export CSV
                  </button>
                  <button type="button" onClick={() => window.print()} disabled={rows.length === 0 || loading || !hasName} className="btn-primary">
                    <Printer size={16} aria-hidden="true" />
                    Print report card
                  </button>
                </div>
              </div>

              {error && <div className="p-4"><InlineStateMessage type="error">{error}</InlineStateMessage></div>}
              {report?.incomplete && <div className="p-4"><InlineStateMessage type="warning">{MSG.GRADES_INCOMPLETE}</InlineStateMessage></div>}
              {loading && !report && <div className="p-5"><SkeletonRows rows={6} label="Loading grades…" /></div>}
              {report && !loading && rows.length === 0 && (
                <p className="p-4 text-sm text-muted">{isStudent ? 'You have' : 'This student has'} no courses with grades yet.</p>
              )}
              {average !== null && (
                <div className="border-b p-4 sm:p-5">
                  <ProgressRing percent={average} label={`Average of ${graded.length === 1 ? '1 graded course' : `${graded.length} graded courses`}`} />
                </div>
              )}
              {rows.length > 0 && (
                <ul className="divide-y divide-line">
                  {rows.map((course, index) => (
                    <li key={course.course_id ?? index}>
                      <button
                        type="button"
                        disabled={!course.course_id}
                        onClick={() => openDetails(course)}
                        className="group flex w-full items-center gap-4 px-4 py-3 text-left text-sm hover:bg-sunken focus-visible:outline-offset-[-2px] sm:px-5"
                      >
                        <span className="min-w-0 flex-1 font-semibold text-ink">{course.name}</span>
                        <span className={`tabular-nums ${course.percent === null ? 'text-muted' : 'font-bold text-ink'}`}>
                          {course.percent === null ? 'No grade yet' : formatPercent(course.percent)}
                        </span>
                        <span className="hidden font-semibold text-accent-text group-hover:underline sm:inline">View details</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </>
          ) : (
            <p className="p-6 text-muted">Select a student from the list to see their grades.</p>
          )}
        </section>
      </div>

      {graded.length > 0 && (
        <ChartCard title="Course performance overview">
          <div className="grid gap-8 md:grid-cols-3">
            {BANDS.map((band) => {
              const courses = graded.filter((r) => band.has(r.percent));
              return (
                <div key={band.id} className="min-w-0">
                  <h4 className="flex flex-wrap items-center gap-x-2 font-bold text-ink">
                    <span className={`h-3 w-3 rounded-sm ${band.bar}`} aria-hidden="true" />
                    {band.title} <span className="text-sm font-normal text-muted">{band.range}</span>
                  </h4>
                  <div className="mt-3">
                    {courses.length === 0 ? (
                      <p className="text-sm text-muted">{band.none}</p>
                    ) : (
                      <BarList
                        stacked max={100}
                        items={courses.map((c, index) => ({
                          key: c.course_id ?? index, label: c.name, value: c.percent, text: formatPercent(c.percent), bar: band.bar,
                          onClick: c.course_id ? () => openDetails(c) : undefined,
                        }))}
                      />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </ChartCard>
      )}

      {rows.length > 0 && hasName && (
        <ReportCard
          name={isStudent ? ownName : studentName}
          account={isStudent ? ownAccount : student?.email || student?.username}
          site={site} rows={rows} average={average} gradedCount={graded.length} incomplete={report?.incomplete}
        />
      )}
      {openCourse && <GradeDetailModal studentId={studentId} course={openCourse} onClose={closeCourse} />}
    </div>
  );
};

export default GradeReports;
