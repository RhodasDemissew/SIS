import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Download } from 'lucide-react';
import GradeDetailModal from '../components/GradeDetailModal';
import InlineStateMessage from '../components/InlineStateMessage';
import { apiFetch } from '../lib/api';
import { downloadCsv } from '../lib/csv';
import { sortGradeLevels } from '../lib/gradeLevels';
import { SIS_NAV } from '../lib/nav';
import { MSG, messageForHttpStatus } from '../userMessages';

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

  const handleViewStudentGrades = (studentRow) => {
    if (!selectedCourse?.id) return;
    if (!studentRow?.moodle_user_id) return;

    const courseForModal = {
      student_id: studentRow.moodle_user_id,
      course_id: selectedCourse.id,
      course_name: selectedCourse.fullname || selectedCourse.shortname || `Course ${selectedCourse.id}`,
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

  const nonNullStudents = React.useMemo(
    () => courseStudents.filter((s) => s.course_total_percentage != null),
    [courseStudents]
  );
  const studentCount = courseStudents.length;
  const avgPct = React.useMemo(() => {
    if (nonNullStudents.length === 0) return null;
    return nonNullStudents.reduce((sum, s) => sum + (s.course_total_percentage || 0), 0) / nonNullStudents.length;
  }, [nonNullStudents]);
  const minPct = React.useMemo(() => {
    if (nonNullStudents.length === 0) return null;
    return nonNullStudents.reduce(
      (min, s) =>
        s.course_total_percentage != null && s.course_total_percentage < min
          ? s.course_total_percentage
          : min,
      nonNullStudents[0].course_total_percentage
    );
  }, [nonNullStudents]);
  const maxPct = React.useMemo(() => {
    if (nonNullStudents.length === 0) return null;
    return nonNullStudents.reduce(
      (max, s) =>
        s.course_total_percentage != null && s.course_total_percentage > max
          ? s.course_total_percentage
          : max,
      nonNullStudents[0].course_total_percentage
    );
  }, [nonNullStudents]);

  const bucketsConfig = [
    { id: '0-50', label: '0–50', min: 0, max: 50 },
    { id: '50-60', label: '50–60', min: 50, max: 60 },
    { id: '60-70', label: '60–70', min: 60, max: 70 },
    { id: '70-80', label: '70–80', min: 70, max: 80 },
    { id: '80-90', label: '80–90', min: 80, max: 90 },
    { id: '90-100', label: '90–100', min: 90, max: 101 },
  ];

  const bucketCounts = React.useMemo(() => {
    return bucketsConfig.map((bucket) => {
      const count = nonNullStudents.filter((s) => {
        const p = s.course_total_percentage;
        return p != null && p >= bucket.min && p < bucket.max;
      }).length;
      return { ...bucket, count };
    });
  }, [nonNullStudents]);

  const maxBucketCount = React.useMemo(
    () => bucketCounts.reduce((m, b) => (b.count > m ? b.count : m), 0) || 1,
    [bucketCounts]
  );

  const globalLeaderboard = React.useMemo(
    () => [...nonNullStudents].sort((a, b) => b.course_total_percentage - a.course_total_percentage),
    [nonNullStudents]
  );
  const top3 = React.useMemo(() => globalLeaderboard.slice(0, 3), [globalLeaderboard]);
  const lowest3 = React.useMemo(() => [...globalLeaderboard].slice(-3).reverse(), [globalLeaderboard]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-xl font-bold text-gray-900">{SIS_NAV.curriculum.label}</h3>
          <p className="text-sm text-gray-500">Grade level → course → students and grades</p>
        </div>
        <button
          onClick={toggleCompare}
          className={`px-4 py-2 rounded-xl text-sm font-bold border transition-all w-full sm:w-auto ${
            compareMode ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-indigo-700 border-indigo-200 hover:bg-indigo-50'
          }`}
        >
          {compareMode ? 'Compare: ON' : 'Compare students'}
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="bg-white p-5 rounded-2xl shadow-sm border border-gray-100 lg:col-span-3">
          <div className="flex items-center justify-between mb-3">
            <h4 className="font-bold text-gray-800">1. Choose a grade level</h4>
            {loadingCats && <span className="text-xs text-gray-400">Loading…</span>}
          </div>
          {catError ? (
            <InlineStateMessage type="error">{catError}</InlineStateMessage>
          ) : (
            <select
              value={selectedCategoryId}
              onChange={(e) => setSelectedCategoryId(e.target.value)}
              className="w-full px-4 py-3 border border-gray-200 rounded-xl text-sm"
            >
              <option value="">— Select —</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="bg-white p-5 rounded-2xl shadow-sm border border-gray-100 lg:col-span-3">
          <div className="flex items-center justify-between mb-3">
            <h4 className="font-bold text-gray-800">2. Choose a course</h4>
            {loadingCourses && <span className="text-xs text-gray-400">Loading…</span>}
          </div>
          {!selectedCategoryId ? (
            <InlineStateMessage>{MSG.VALIDATION_PICK_GRADE}</InlineStateMessage>
          ) : courseError ? (
            <InlineStateMessage type="error">{courseError}</InlineStateMessage>
          ) : loadingCourses ? (
            <InlineStateMessage>Loading courses…</InlineStateMessage>
          ) : moodleCourses.length === 0 ? (
            <InlineStateMessage>No courses found in this category.</InlineStateMessage>
          ) : (
            <div className="space-y-2 max-h-[55vh] overflow-y-auto pr-1">
              {moodleCourses.map((c) => (
                <button
                  key={c.id}
                  onClick={() => loadCourseStudents(c)}
                  className={`w-full text-left px-4 py-3 rounded-xl border transition-all ${
                    selectedCourse?.id === c.id
                      ? 'border-indigo-300 bg-indigo-50'
                      : 'border-gray-100 hover:border-gray-200 hover:bg-gray-50'
                  }`}
                >
                  <div className="text-sm font-bold text-gray-900">{c.fullname || c.shortname || `Course ${c.id}`}</div>
                  {typeof c.student_count === 'number' && (
                    <div className="text-xs text-gray-500">
                      {c.student_count === 1 ? '1 student' : `${c.student_count} students`}
                    </div>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white p-5 rounded-2xl shadow-sm border border-gray-100 min-w-0 overflow-hidden lg:col-span-6">
          <div className="space-y-4 mb-4">
            <div className="min-w-0">
              <h4 className="font-bold text-gray-800 text-sm sm:text-base">3. Students and grades</h4>
              {selectedCourse && (
                <>
                  <p className="mt-1.5 text-sm font-semibold text-gray-800 break-words leading-snug">
                    {selectedCourse.fullname || selectedCourse.shortname || `Course ${selectedCourse.id}`}
                  </p>
                  <dl className="mt-2 flex flex-wrap gap-2">
                    <div className="rounded-lg bg-gray-50 border border-gray-100 px-2.5 py-1 text-xs text-gray-600">
                      <dt className="sr-only">Students</dt>
                      <dd>
                        <span className="font-semibold text-gray-800">{studentCount}</span> students
                      </dd>
                    </div>
                    {avgPct != null && (
                      <div className="rounded-lg bg-gray-50 border border-gray-100 px-2.5 py-1 text-xs text-gray-600">
                        <dt className="sr-only">Course average</dt>
                        <dd>
                          Avg <span className="font-semibold text-gray-800">{avgPct.toFixed(1)}%</span>
                        </dd>
                      </div>
                    )}
                    {maxPct != null && (
                      <div className="rounded-lg bg-gray-50 border border-gray-100 px-2.5 py-1 text-xs text-gray-600">
                        <dt className="sr-only">Highest</dt>
                        <dd>
                          High <span className="font-semibold text-gray-800">{maxPct.toFixed(1)}%</span>
                        </dd>
                      </div>
                    )}
                    {minPct != null && (
                      <div className="rounded-lg bg-gray-50 border border-gray-100 px-2.5 py-1 text-xs text-gray-600">
                        <dt className="sr-only">Lowest</dt>
                        <dd>
                          Low <span className="font-semibold text-gray-800">{minPct.toFixed(1)}%</span>
                        </dd>
                      </div>
                    )}
                  </dl>
                </>
              )}
            </div>
            {selectedCourse && (
              <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center w-full min-w-0">
                <input
                  type="text"
                  value={studentSearch}
                  onChange={(e) => setStudentSearch(e.target.value)}
                  placeholder="Search name or email"
                  className="w-full min-w-0 sm:flex-1 sm:min-w-[12rem] px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-gray-50 focus:bg-white"
                />
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => loadCourseStudents(selectedCourse, { refresh: true })}
                    disabled={loadingStudents}
                    className="px-3 py-2 text-xs font-semibold text-gray-600 hover:text-indigo-700 hover:bg-indigo-50 rounded-lg border border-gray-200 disabled:opacity-50 disabled:pointer-events-none whitespace-nowrap"
                    title="Refresh grades"
                  >
                    Refresh
                  </button>
                  {loadingStudents && <span className="text-xs text-gray-400 whitespace-nowrap">Loading…</span>}
                  {courseStudents.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        const courseName = selectedCourse.fullname || selectedCourse.shortname || `course-${selectedCourse.id}`;
                        const rows = courseStudents.map((s) => ({
                          Name: s.fullname ?? '',
                          Email: s.email ?? '',
                          'Course Total %': s.course_total_percentage != null ? s.course_total_percentage : '',
                        }));
                        downloadCsv(`course-${selectedCourse.id}-grades.csv`, rows);
                      }}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-indigo-600 hover:text-indigo-800 hover:bg-indigo-50 rounded-lg border border-indigo-200 whitespace-nowrap"
                    >
                      <Download size={14} className="shrink-0" />
                      Export CSV
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
          {!selectedCourse ? (
            <InlineStateMessage>{MSG.VALIDATION_SELECT_COURSE}</InlineStateMessage>
          ) : studentError ? (
            <InlineStateMessage type="error">{studentError}</InlineStateMessage>
          ) : loadingStudents ? (
            <InlineStateMessage>Loading students and grades. A large course can take about 10 seconds.</InlineStateMessage>
          ) : courseStudents.length === 0 ? (
            <InlineStateMessage>{MSG.EMPTY_NO_STUDENTS_COURSE}</InlineStateMessage>
          ) : (
            <div className="space-y-3 min-w-0">
              {incomplete && <InlineStateMessage type="warning">{MSG.GRADES_INCOMPLETE}</InlineStateMessage>}
              <div className="hidden sm:grid sm:grid-cols-[minmax(0,1fr)_auto] gap-2 items-center text-xs font-semibold text-gray-500 border-b pb-2 min-w-0">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-6 text-center shrink-0">#</span>
                  <span className="min-w-0 truncate">Student Name</span>
                </div>
                <div className="flex items-center gap-3 shrink-0 justify-end">
                  <button
                    type="button"
                    onClick={() => setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'))}
                    className="flex items-center gap-1 text-gray-500 hover:text-indigo-600 whitespace-nowrap"
                  >
                    <span>Course Total %</span>
                    <span>{sortDir === 'desc' ? '↓' : '↑'}</span>
                  </button>
                  <span className="text-right whitespace-nowrap">Action</span>
                </div>
              </div>
              <div className="space-y-1 max-h-[45vh] overflow-y-auto overflow-x-hidden pr-1 min-w-0">
                {pagedSortedStudents.map((s, idx) => (
                  <div
                    key={`${s.moodle_user_id}-${idx}`}
                    className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 py-2 border-b border-gray-100 last:border-0 hover:bg-gray-50 rounded-lg px-2"
                  >
                    <div className="flex-1 flex items-center gap-3 min-w-0">
                      <span className="w-6 text-center text-xs font-mono text-gray-400 shrink-0">
                        {(studentsPage - 1) * studentsPageSize + idx + 1}
                      </span>
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-semibold text-gray-900 truncate">
                          {s.fullname}
                        </div>
                        <div className="text-xs text-gray-500 truncate">
                          {s.email || MSG.STUDENT_ACCOUNT_FALLBACK}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0 self-end sm:self-center">
                      {compareMode && (
                        <input
                          type="checkbox"
                          checked={!!compareSelected[s.moodle_user_id]}
                          onChange={() => toggleStudentSelect(s.moodle_user_id)}
                          className="h-4 w-4 accent-indigo-600"
                          title="Select for comparison"
                        />
                      )}
                      <div className="text-sm font-bold text-gray-800 w-16 text-right">
                        {s.course_total_percentage != null ? `${s.course_total_percentage}%` : '—'}
                      </div>
                      <button
                        onClick={() => handleViewStudentGrades(s)}
                        className="text-xs font-semibold text-indigo-600 hover:text-indigo-800 whitespace-nowrap"
                        title="View detailed grades"
                      >
                        View grades
                      </button>
                    </div>
                  </div>
                ))}
              </div>
              {sortedStudents.length > studentsPageSize && (
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between pt-2 min-w-0">
                  <p className="text-xs text-gray-500 min-w-0">
                    Showing {(studentsPage - 1) * studentsPageSize + 1} - {Math.min(studentsPage * studentsPageSize, sortedStudents.length)} of {sortedStudents.length}
                  </p>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setStudentsPage((p) => Math.max(1, p - 1))}
                      disabled={studentsPage === 1}
                      className="px-3 py-1.5 text-xs font-semibold text-gray-600 border border-gray-200 rounded-lg disabled:opacity-50"
                    >
                      Prev
                    </button>
                    <span className="text-xs text-gray-500">Page {studentsPage} / {studentsTotalPages}</span>
                    <button
                      type="button"
                      onClick={() => setStudentsPage((p) => Math.min(studentsTotalPages, p + 1))}
                      disabled={studentsPage === studentsTotalPages}
                      className="px-3 py-1.5 text-xs font-semibold text-gray-600 border border-gray-200 rounded-lg disabled:opacity-50"
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
          <p className="mt-3 text-xs text-gray-400">
            This list shows students enrolled in this course.
            {studentsFetchedAt ? ` Last updated: ${new Date(studentsFetchedAt).toLocaleString()}.` : ''}
          </p>
        </div>
      </div>

      {selectedCourse && !loadingStudents && courseStudents.length > 0 && (
        <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
          <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 mb-6">
            <div className="bg-indigo-50 border border-indigo-100 rounded-2xl p-4">
              <p className="text-xs font-semibold text-indigo-500">Students</p>
              <p className="text-2xl font-bold text-indigo-900 mt-1">{studentCount}</p>
            </div>
            <div className="bg-blue-50 border border-blue-100 rounded-2xl p-4">
              <p className="text-xs font-semibold text-blue-500">Course average</p>
              <p className="text-2xl font-bold text-blue-900 mt-1">
                {avgPct != null ? `${avgPct.toFixed(1)}%` : '—'}
              </p>
            </div>
            <div className="bg-emerald-50 border border-emerald-100 rounded-2xl p-4">
              <p className="text-xs font-semibold text-emerald-500">Highest grade</p>
              <p className="text-2xl font-bold text-emerald-900 mt-1">
                {maxPct != null ? `${maxPct.toFixed(1)}%` : '—'}
              </p>
            </div>
            <div className="bg-rose-50 border border-rose-100 rounded-2xl p-4">
              <p className="text-xs font-semibold text-rose-500">Lowest grade</p>
              <p className="text-2xl font-bold text-rose-900 mt-1">
                {minPct != null ? `${minPct.toFixed(1)}%` : '—'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2">
              <h5 className="text-xs font-bold text-gray-500 mb-3">
                Grade distribution
              </h5>
              <div className="space-y-2">
                {bucketCounts.map((bucket) => {
                  const width =
                    (bucket.count / maxBucketCount) * 100;
                  return (
                    <div key={bucket.id} className="flex items-center gap-3 text-xs">
                      <div className="w-16 text-gray-500">{bucket.label}</div>
                      <div className="flex-1 h-3 rounded-full bg-gray-100 overflow-hidden">
                        <div
                          className="h-3 rounded-full bg-indigo-500"
                          style={{ width: `${width}%` }}
                        />
                      </div>
                      <div className="w-6 text-right text-gray-700 font-semibold">
                        {bucket.count}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="space-y-4">
              <div>
                <h5 className="text-xs font-bold text-gray-500 mb-2">
                  Top 3 students
                </h5>
                {top3.length === 0 ? (
                  <p className="text-xs text-gray-500">No graded students yet.</p>
                ) : (
                  <ul className="space-y-1">
                    {top3.map((s, idx) => (
                      <li
                        key={s.moodle_user_id || idx}
                        className="flex items-center justify-between text-xs bg-emerald-50 border border-emerald-100 rounded-xl px-3 py-2"
                      >
                        <span className="truncate mr-2">{s.fullname}</span>
                        <span className="font-bold text-emerald-700">
                          {s.course_total_percentage != null
                            ? `${s.course_total_percentage}%`
                            : '—'}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div>
                <h5 className="text-xs font-bold text-gray-500 mb-2">
                  Needs attention (lowest 3)
                </h5>
                {lowest3.length === 0 ? (
                  <p className="text-xs text-gray-500">No graded students yet.</p>
                ) : (
                  <ul className="space-y-1">
                    {lowest3.map((s, idx) => (
                      <li
                        key={s.moodle_user_id || idx}
                        className="flex items-center justify-between text-xs bg-rose-50 border border-rose-100 rounded-xl px-3 py-2"
                      >
                        <span className="truncate mr-2">{s.fullname}</span>
                        <span className="font-bold text-rose-700">
                          {s.course_total_percentage != null
                            ? `${s.course_total_percentage}%`
                            : '—'}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>

          {compareMode && (
            <div className="mt-8 border-t pt-6">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h4 className="text-sm font-bold text-gray-900">Comparison (selected only)</h4>
                  <p className="text-xs text-gray-500">
                    {selectedCourse.fullname || selectedCourse.shortname || `Course ${selectedCourse.id}`}{' '}
                    • selected {selectedForCompare.length}
                  </p>
                </div>
              </div>

              {selectedForCompare.length === 0 ? (
                <p className="text-sm text-gray-500">
                  Select some students using the checkboxes in the list above.
                </p>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <div>
                    <h5 className="text-xs font-bold text-gray-500 mb-3">
                      Leaderboard (by %)
                    </h5>
                    <div className="divide-y border rounded-2xl overflow-hidden">
                      {leaderboard.map((s, i) => (
                        <div
                          key={s.moodle_user_id}
                          className="flex items-center justify-between px-4 py-3 bg-white"
                        >
                          <div className="min-w-0 pr-4">
                            <div className="text-sm font-bold text-gray-900 truncate">
                              {i + 1}. {s.fullname}
                            </div>
                            <div className="text-xs text-gray-500 truncate">
                              {s.email || MSG.STUDENT_ACCOUNT_FALLBACK}
                            </div>
                          </div>
                          <div className="text-sm font-extrabold text-indigo-700">
                            {s.course_total_percentage != null
                              ? `${s.course_total_percentage}%`
                              : '—'}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div>
                    <h5 className="text-xs font-bold text-gray-500 mb-3">
                      Milestone Progress
                    </h5>
                    <div className="space-y-4">
                      {leaderboard.map((s) => {
                        const pct = s.course_total_percentage ?? 0;
                        const clamped = Math.max(0, Math.min(100, pct));
                        return (
                          <div key={s.moodle_user_id} className="border rounded-2xl p-4">
                            <div className="flex items-center justify-between mb-2">
                              <div className="text-sm font-bold text-gray-900 truncate pr-4">
                                {s.fullname}
                              </div>
                              <div className="text-sm font-extrabold text-gray-800">
                                {pct != null ? `${pct}%` : '—'}
                              </div>
                            </div>
                            <div className="relative h-4 rounded-full bg-gray-100 overflow-hidden">
                              <div
                                className="absolute left-0 top-0 h-4 bg-indigo-600/20"
                                style={{ width: `${clamped}%` }}
                              />
                              <div
                                className="absolute top-1/2 -translate-y-1/2"
                                style={{ left: `calc(${clamped}% - 10px)` }}
                                title="Progress"
                              >
                                <div className="w-5 h-3 rounded-sm bg-indigo-600 shadow" />
                              </div>
                            </div>
                            <div className="mt-2 flex justify-between text-[10px] text-gray-400 font-semibold">
                              <span>Start</span>
                              <span>Milestone</span>
                              <span>Finish</span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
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
