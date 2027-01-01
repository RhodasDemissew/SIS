import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Download, RefreshCw } from 'lucide-react';
import Avatar from '../components/Avatar';
import BandLegend from '../components/BandLegend';
import BarList from '../components/charts/BarList';
import ChartCard from '../components/charts/ChartCard';
import ColumnChart from '../components/charts/ColumnChart';
import GradeDetailModal from '../components/GradeDetailModal';
import InlineStateMessage from '../components/InlineStateMessage';
import { SkeletonRows } from '../components/Skeleton';
import StatTile from '../components/StatTile';
import { apiFetch } from '../lib/api';
import { downloadCsv } from '../lib/csv';
import { sortGradeLevels } from '../lib/gradeLevels';
import { PASS_MARK, average, bandOf, formatPercent, passRate, spread } from '../lib/grades';
import { SIS_NAV } from '../lib/nav';
import { MSG, messageForHttpStatus } from '../userMessages';

const courseLabel = (course) => course.fullname || course.shortname || `Course ${course.id}`;
const csvRow = (s) => ({
  Name: s.fullname ?? '',
  Email: s.email ?? '',
  'Course Total %': s.course_total_percentage != null ? s.course_total_percentage : '',
});

const BrowseGrades = () => {
  const [loadingCats, setLoadingCats] = useState(false);
  const [catError, setCatError] = useState(null);
  const [categories, setCategories] = useState([]);
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedCategoryId = searchParams.get('grade') || '';
  const setSelectedCategoryId = (id) => setSearchParams(id ? { grade: id } : {});

  const [loadingCourses, setLoadingCourses] = useState(false);
  const [courseError, setCourseError] = useState(null);
  const [moodleCourses, setMoodleCourses] = useState([]);
  const [selectedCourse, setSelectedCourse] = useState(null);

  const [loadingStudents, setLoadingStudents] = useState(false);
  const [studentError, setStudentError] = useState(null);
  const [courseStudents, setCourseStudents] = useState([]);
  const [studentsFetchedAt, setStudentsFetchedAt] = useState(null);
  const [compareMode, setCompareMode] = useState(false);
  const [compareSelected, setCompareSelected] = useState({});
  const [detailCourse, setDetailCourse] = useState(null);
  const closeDetail = React.useCallback(() => setDetailCourse(null), []);
  const [incomplete, setIncomplete] = useState(false);
  const latestRequest = React.useRef(0);

  const [studentSearch, setStudentSearch] = useState('');
  const [sortDir, setSortDir] = useState('desc');
  const [studentsPage, setStudentsPage] = useState(1);
  const deferredStudentSearch = React.useDeferredValue(studentSearch);

  useEffect(() => {
    let alive = true;
    setLoadingCats(true);
    setCatError(null);
    apiFetch('/api/moodle/categories')
      .then((res) => res.ok ? res.json() : Promise.reject(res))
      .then((data) => {
        if (!alive) return;
        const cats = Array.isArray(data.categories) ? data.categories : [];
        setCategories(sortGradeLevels(cats));
      })
      .catch((res) =>
        alive &&
        setCatError(
          res?.status ? messageForHttpStatus(res.status) : MSG.LOAD_CATEGORIES
        )
      )
      .finally(() => alive && setLoadingCats(false));
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    if (!selectedCategoryId) {
      setMoodleCourses([]);
      setSelectedCourse(null);
      setCourseStudents([]);
      return;
    }
    let alive = true;
    setLoadingCourses(true);
    setCourseError(null);
    latestRequest.current += 1;
    setLoadingStudents(false);
    setSelectedCourse(null);
    setCourseStudents([]);
    setMoodleCourses([]);
    apiFetch(`/api/moodle/courses/${selectedCategoryId}`)
      .then((res) => res.ok ? res.json() : Promise.reject(res))
      .then((data) => {
        if (!alive) return;
        const list = Array.isArray(data.courses) ? data.courses : [];
        setMoodleCourses(list);
        // The address can name a course too, for example from the dashboard or after a reload.
        const wanted = list.find((c) => String(c.id) === searchParams.get('course'));
        if (wanted) loadCourseStudents(wanted);
      })
      .catch((res) =>
        alive &&
        setCourseError(
          res?.status ? messageForHttpStatus(res.status) : MSG.LOAD_COURSES_GRADE
        )
      )
      .finally(() => alive && setLoadingCourses(false));
    return () => { alive = false; };
  }, [selectedCategoryId]);

  const loadCourseStudents = async (course, opts = {}) => {
    setSelectedCourse(course);
    setLoadingStudents(true);
    setStudentError(null);
    setCourseStudents([]);
    setStudentsFetchedAt(null);
    setCompareSelected({});
    setDetailCourse(null);
    setIncomplete(false);
    const request = ++latestRequest.current;
    try {
      const refresh = !!opts.refresh;
      const url = refresh
        ? `/api/moodle/course-students/${course.id}?refresh=1`
        : `/api/moodle/course-students/${course.id}`;
      const res = await apiFetch(url);
      const data = await res.json().catch(() => ({}));
      if (request !== latestRequest.current) return; // another course was picked meanwhile
      if (!res.ok) {
        setStudentError(
          res.status ? messageForHttpStatus(res.status) : MSG.LOAD_COURSE_STUDENTS
        );
        return;
      }
      setCourseStudents(Array.isArray(data.students) ? data.students : []);
      setStudentsFetchedAt(data.fetched_at || null);
      setIncomplete(data.incomplete === true);
    } catch {
      if (request === latestRequest.current) setStudentError(MSG.LOAD_COURSE_STUDENTS);
    } finally {
      if (request === latestRequest.current) setLoadingStudents(false);
    }
  };

  const selectCourse = (course) => {
    setSearchParams({ grade: selectedCategoryId, course: course.id }, { replace: true });
    loadCourseStudents(course);
  };

  const handleViewStudentGrades = (studentRow) => {
    if (!selectedCourse?.id) return;
    if (!studentRow?.moodle_user_id) return;

    const courseForModal = {
      student_id: studentRow.moodle_user_id,
      course_id: selectedCourse.id,
      course_name: courseLabel(selectedCourse),
      student_name: studentRow.fullname || studentRow.email || `Student ${studentRow.moodle_user_id}`,
    };

    setDetailCourse(courseForModal);
  };

  const toggleCompare = () => setCompareMode((v) => !v);

  const toggleStudentSelect = (moodleUserId) => {
    setCompareSelected((prev) => ({
      ...prev,
      [moodleUserId]: !prev[moodleUserId],
    }));
  };

  const selectedForCompare = React.useMemo(
    () => courseStudents.filter((s) => compareSelected[s.moodle_user_id]),
    [courseStudents, compareSelected]
  );
  const leaderboard = React.useMemo(() => {
    return [...selectedForCompare].sort((a, b) => {
      const pa = a.course_total_percentage;
      const pb = b.course_total_percentage;
      if (pa == null && pb == null) return 0;
      if (pa == null) return 1;
      if (pb == null) return -1;
      return pb - pa;
    });
  }, [selectedForCompare]);

  const filteredStudents = React.useMemo(() => {
    const query = deferredStudentSearch.trim().toLowerCase();
    if (!query) return courseStudents;
    return courseStudents.filter((s) =>
      (s.fullname || '').toLowerCase().includes(query) ||
      (s.email || '').toLowerCase().includes(query)
    );
  }, [courseStudents, deferredStudentSearch]);

  const sortedStudents = React.useMemo(() => {
    return [...filteredStudents].sort((a, b) => {
      const pa = a.course_total_percentage;
      const pb = b.course_total_percentage;
      if (pa == null && pb == null) return 0;
      if (pa == null) return sortDir === 'desc' ? 1 : -1;
      if (pb == null) return sortDir === 'desc' ? -1 : 1;
      return sortDir === 'desc' ? pb - pa : pa - pb;
    });
  }, [filteredStudents, sortDir]);
  const studentsPageSize = 25;
  const studentsTotalPages = React.useMemo(
    () => Math.max(1, Math.ceil(sortedStudents.length / studentsPageSize)),
    [sortedStudents.length]
  );
  const pagedSortedStudents = React.useMemo(() => {
    const start = (studentsPage - 1) * studentsPageSize;
    return sortedStudents.slice(start, start + studentsPageSize);
  }, [sortedStudents, studentsPage]);

  useEffect(() => {
    setStudentsPage(1);
  }, [selectedCourse?.id, deferredStudentSearch, sortDir]);

  useEffect(() => {
    if (studentsPage > studentsTotalPages) setStudentsPage(studentsTotalPages);
  }, [studentsPage, studentsTotalPages]);

  /** Students with a grade, best first. The others are left out of every figure, not counted as 0%. */
  const graded = React.useMemo(
    () => courseStudents
      .filter((s) => s.course_total_percentage != null)
      .sort((a, b) => b.course_total_percentage - a.course_total_percentage),
    [courseStudents]
  );
  const percents = React.useMemo(() => graded.map((s) => Number(s.course_total_percentage)), [graded]);
  const studentCount = courseStudents.length;
  const avgPct = average(percents);
  const passed = percents.filter((p) => p >= PASS_MARK).length;
  const needSupport = graded.slice(passed).reverse(); // lowest first

  const exportStudents = (students, suffix) =>
    downloadCsv(`course-${selectedCourse.id}-${suffix}.csv`, students.map(csvRow));

  const studentBars = (students, numbered = false) => students.map((s, i) => {
    const percent = s.course_total_percentage;
    return {
      key: s.moodle_user_id,
      label: (
        <>
          {numbered ? `${i + 1}. ${s.fullname}` : s.fullname}
          {s.email && <span className="block truncate text-xs text-muted">{s.email}</span>}
        </>
      ),
      value: percent ?? 0,
      text: percent != null ? formatPercent(Number(percent)) : 'No grade',
      bar: percent != null ? bandOf(percent).bar : undefined,
      onClick: () => handleViewStudentGrades(s),
    };
  });

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-ink">{SIS_NAV.curriculum.label}</h2>
          <p className="text-muted">Choose a grade level, then a course, to see its students and grades.</p>
        </div>
        <button type="button" onClick={toggleCompare} aria-pressed={compareMode} className={compareMode ? 'btn-primary' : 'btn'}>
          {compareMode ? 'Stop comparing' : 'Compare students'}
        </button>
      </div>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-4">
          <div className="card p-5">
            <label htmlFor="browse-level" className="mb-3 block font-bold text-ink">1. Choose a grade level</label>
            {catError ? (
              <InlineStateMessage type="error">{catError}</InlineStateMessage>
            ) : (
              <select
                id="browse-level"
                value={selectedCategoryId}
                onChange={(e) => setSelectedCategoryId(e.target.value)}
                disabled={loadingCats}
                className="field !py-3"
              >
                <option value="">{loadingCats ? 'Loading…' : 'Select a grade level'}</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            )}
          </div>

          <div className="card p-5">
            <h3 className="mb-3 font-bold text-ink">2. Choose a course</h3>
            {!selectedCategoryId ? (
              <p className="text-sm text-muted">{MSG.VALIDATION_PICK_GRADE}</p>
            ) : courseError ? (
              <InlineStateMessage type="error">{courseError}</InlineStateMessage>
            ) : loadingCourses ? (
              <SkeletonRows rows={5} label="Loading courses…" />
            ) : moodleCourses.length === 0 ? (
              <p className="text-sm text-muted">No courses found in this category.</p>
            ) : (
              <ul className="-mx-2 max-h-[22rem] space-y-1 overflow-y-auto px-2 lg:max-h-[55vh]">
                {moodleCourses.map((c) => {
                  const selected = selectedCourse?.id === c.id;
                  return (
                    <li key={c.id}>
                      <button
                        type="button"
                        aria-current={selected ? 'true' : undefined}
                        onClick={() => selectCourse(c)}
                        className={`w-full rounded-xl px-4 py-2.5 text-left ${selected ? 'bg-accent text-white' : 'text-ink hover:bg-sunken'}`}
                      >
                        <span className="block text-sm font-semibold">{courseLabel(c)}</span>
                        {typeof c.student_count === 'number' && (
                          <span className={`block text-xs ${selected ? 'text-white' : 'text-muted'}`}>
                            {c.student_count === 1 ? '1 student' : `${c.student_count} students`}
                          </span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>

        <div className="card min-w-0 p-5 lg:col-span-8">
          <h3 className="font-bold text-ink">3. Students and grades</h3>
          {selectedCourse && (
            <>
              <p className="mt-1 break-words text-lg font-semibold leading-snug text-ink">{courseLabel(selectedCourse)}</p>
              <div className="my-4 flex flex-col gap-2 sm:flex-row">
                <input
                  type="search"
                  aria-label="Search students in this course"
                  value={studentSearch}
                  onChange={(e) => setStudentSearch(e.target.value)}
                  placeholder="Search name or email"
                  className="field min-w-0 sm:flex-1"
                />
                <div className="flex gap-2">
                  <button type="button" onClick={() => loadCourseStudents(selectedCourse, { refresh: true })} disabled={loadingStudents} className="btn">
                    <RefreshCw size={16} aria-hidden="true" className={loadingStudents ? 'animate-spin motion-reduce:animate-none' : ''} />
                    Update
                  </button>
                  <button type="button" onClick={() => exportStudents(courseStudents, 'grades')} disabled={courseStudents.length === 0} className="btn">
                    <Download size={16} aria-hidden="true" />
                    Export CSV
                  </button>
                </div>
              </div>
            </>
          )}
          {!selectedCourse ? (
            <p className="mt-3 text-sm text-muted">{MSG.VALIDATION_SELECT_COURSE}</p>
          ) : studentError ? (
            <InlineStateMessage type="error">{studentError}</InlineStateMessage>
          ) : loadingStudents ? (
            <>
              <p className="mb-4 text-sm text-muted">Loading students and grades. A large course can take about 10 seconds.</p>
              <SkeletonRows rows={7} label="" />
            </>
          ) : courseStudents.length === 0 ? (
            <InlineStateMessage>{MSG.EMPTY_NO_STUDENTS_COURSE}</InlineStateMessage>
          ) : (
            <div className="min-w-0 space-y-3">
              {incomplete && <InlineStateMessage type="warning">{MSG.GRADES_INCOMPLETE}</InlineStateMessage>}
              <div className="flex items-center justify-between gap-3 border-b pb-2 text-sm font-semibold text-muted">
                <span>Student</span>
                <button
                  type="button"
                  onClick={() => setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'))}
                  className="hover:text-accent-text"
                >
                  Course total, {sortDir === 'desc' ? 'highest first ↓' : 'lowest first ↑'}
                </button>
              </div>
              {sortedStudents.length === 0 && <p className="text-sm text-muted">No student in this course matches. Check the spelling or try their email.</p>}
              <ul className="-mx-2 max-h-[55vh] min-w-0 divide-y divide-line overflow-y-auto overflow-x-hidden px-2">
                {pagedSortedStudents.map((s, index) => {
                  const percent = s.course_total_percentage;
                  return (
                    <li key={s.moodle_user_id} className="flex items-center gap-3 py-2.5">
                      {compareMode && (
                        <input
                          type="checkbox"
                          aria-label={`Compare ${s.fullname}`}
                          checked={!!compareSelected[s.moodle_user_id]}
                          onChange={() => toggleStudentSelect(s.moodle_user_id)}
                          className="h-5 w-5 shrink-0 accent-[rgb(var(--accent))]"
                        />
                      )}
                      <span className="hidden w-6 shrink-0 text-right text-xs tabular-nums text-muted sm:block">{(studentsPage - 1) * studentsPageSize + index + 1}</span>
                      <Avatar name={s.fullname} size="sm" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-ink">{s.fullname}</p>
                        <p className="truncate text-xs text-muted">{s.email || MSG.STUDENT_ACCOUNT_FALLBACK}</p>
                      </div>
                      <span className="hidden h-2 w-24 shrink-0 md:block" aria-hidden="true">
                        {percent != null && (
                          <span className={`block h-2 rounded-r ${bandOf(percent).bar}`} style={{ width: `${Math.max(2, Math.min(100, percent))}%` }} />
                        )}
                      </span>
                      <span className={`w-16 shrink-0 text-right text-sm tabular-nums ${percent != null ? 'font-bold text-ink' : 'text-muted'}`}>
                        {percent != null ? formatPercent(Number(percent)) : 'No grade'}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleViewStudentGrades(s)}
                        aria-label={`View grades of ${s.fullname}`}
                        className="shrink-0 rounded text-sm font-semibold text-accent-text hover:underline"
                      >
                        View<span className="hidden sm:inline"> grades</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              {sortedStudents.length > studentsPageSize && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 text-sm text-muted">
                  <p>
                    Showing {(studentsPage - 1) * studentsPageSize + 1} to {Math.min(studentsPage * studentsPageSize, sortedStudents.length)} of {sortedStudents.length} (page {studentsPage} of {studentsTotalPages})
                  </p>
                  <div className="flex items-center gap-2">
                    <button type="button" onClick={() => setStudentsPage((p) => Math.max(1, p - 1))} disabled={studentsPage === 1} className="btn !py-1.5">Previous</button>
                    <button type="button" onClick={() => setStudentsPage((p) => Math.min(studentsTotalPages, p + 1))} disabled={studentsPage === studentsTotalPages} className="btn !py-1.5">Next</button>
                  </div>
                </div>
              )}
            </div>
          )}
          {studentsFetchedAt && (
            <p className="mt-3 text-xs text-muted">Last updated {new Date(studentsFetchedAt).toLocaleString()}</p>
          )}
        </div>
      </div>

      {selectedCourse && !loadingStudents && courseStudents.length > 0 && (
        <>
          {compareMode && (
            <ChartCard title="Comparison" note={`Chosen students in ${courseLabel(selectedCourse)}, highest first.`}>
              {leaderboard.length === 0
                ? <p className="text-sm text-muted">Tick some students in the list above to compare them.</p>
                : <BarList items={studentBars(leaderboard, true)} max={100} />}
            </ChartCard>
          )}

          <dl className="grid grid-cols-2 gap-4 lg:grid-cols-5">
            <StatTile label="Students" value={studentCount} note={graded.length < studentCount ? `${studentCount - graded.length} without a grade` : 'All have a grade'} />
            <StatTile label="Course average" value={avgPct === null ? 'None yet' : formatPercent(avgPct)} />
            <StatTile
              label="Pass rate"
              value={graded.length ? `${passRate(passed, graded.length)}%` : 'None yet'}
              note={graded.length ? `${passed} of ${graded.length} at ${PASS_MARK}% or above` : undefined}
            />
            <StatTile label="Highest grade" value={graded.length ? formatPercent(percents[0]) : 'None yet'} />
            <StatTile label="Lowest grade" value={graded.length ? formatPercent(percents[percents.length - 1]) : 'None yet'} />
          </dl>

          {graded.length > 0 && (
            <div className="grid items-start gap-6 lg:grid-cols-2">
              <ChartCard title="How grades spread" note="Number of students in each range.">
                <ColumnChart
                  unit="students"
                  items={spread(percents).map((r) => ({ key: r.min, label: r.min === 0 ? 'Below 50' : `${r.min}+`, name: r.label, value: r.count }))}
                />
              </ChartCard>
              <ChartCard title="Top 3 students">
                <BarList items={studentBars(graded.slice(0, 3), true)} max={100} />
                <div className="mt-5"><BandLegend /></div>
              </ChartCard>
            </div>
          )}

          {graded.length > 0 && (
            <ChartCard
              title={needSupport.length > 0 ? `Needs support (${needSupport.length})` : 'Needs support'}
              note={`Students below ${PASS_MARK}% in this course, lowest first. Select one to see each grade.`}
            >
              {needSupport.length === 0 ? (
                <p className="text-sm text-muted">Nobody with a grade is below {PASS_MARK}%.</p>
              ) : (
                <>
                  <div className="max-h-80 overflow-y-auto px-2 -mx-2"><BarList items={studentBars(needSupport)} max={100} /></div>
                  <button type="button" onClick={() => exportStudents(needSupport, 'needs-support')} className="btn mt-4">
                    <Download size={16} aria-hidden="true" />
                    Export this list
                  </button>
                </>
              )}
            </ChartCard>
          )}
        </>
      )}

      {detailCourse && (
        <GradeDetailModal
          studentId={detailCourse.student_id}
          course={detailCourse}
          onClose={closeDetail}
        />
      )}
    </div>
  );
};

export default BrowseGrades;
