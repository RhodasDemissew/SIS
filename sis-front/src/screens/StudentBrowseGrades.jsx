import React, { useState } from 'react';
import { Download } from 'lucide-react';
import InlineStateMessage from '../components/InlineStateMessage';
import { apiFetch } from '../lib/api';
import { downloadCsv } from '../lib/csv';
import { sortGradeLevels } from '../lib/gradeLevels';
import { SIS_NAV } from '../lib/nav';
import { MSG, messageForHttpStatus } from '../userMessages';

const StudentBrowseGrades = ({ moodleUserId, studentName }) => {
  const [loadingInit, setLoadingInit] = useState(false);
  const [error, setError] = useState(null);
  const [categories, setCategories] = useState([]);
  const [grades, setGrades] = useState([]);
  const [selectedCategoryId, setSelectedCategoryId] = useState('');
  const [courses, setCourses] = useState([]);
  const [loadingCourses, setLoadingCourses] = useState(false);
  const [selectedCourse, setSelectedCourse] = useState(null);
  const [detailItems, setDetailItems] = useState([]);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState(null);
  const latestRequest = React.useRef(0);

  const enrolledCourseIds = React.useMemo(() => {
    const ids = new Set();
    for (const g of grades) {
      if (g?.course_id != null) ids.add(Number(g.course_id));
    }
    return ids;
  }, [grades]);

  React.useEffect(() => {
    if (!moodleUserId) return;
    let cancelled = false;
    setLoadingInit(true);
    setError(null);
    // Load categories first so the Grade/Level selector renders quickly.
    apiFetch('/api/moodle/categories')
      .then((res) => (res.ok ? res.json() : Promise.reject(res)))
      .then((categoriesData) => {
        if (cancelled) return;
        const nextCategories = Array.isArray(categoriesData?.categories) ? categoriesData.categories : [];
        setCategories(sortGradeLevels(nextCategories));
      })
      .catch((res) => {
        if (cancelled) return;
        setError(res?.status ? messageForHttpStatus(res.status) : MSG.LOAD_CATEGORIES);
      })
      .finally(() => {
        if (!cancelled) setLoadingInit(false);
      });

    // Fetch grades in the background; this should not block category rendering.
    apiFetch(`/api/moodle/site-students/${moodleUserId}/grades`)
      .then((res) => (res.ok ? res.json() : Promise.reject(res)))
      .then((gradesData) => {
        if (cancelled) return;
        const nextGrades = Array.isArray(gradesData?.grades) ? gradesData.grades : [];
        setGrades(nextGrades);
      })
      .catch(() => {
        if (cancelled) return;
        // Keep the selector usable even if grades are temporarily unavailable.
        setError((prev) => prev || MSG.LOAD_MY_GRADES_PARTIAL);
      });

    return () => {
      cancelled = true;
    };
  }, [moodleUserId]);

  React.useEffect(() => {
    if (!selectedCategoryId) {
      setCourses([]);
      setSelectedCourse(null);
      return;
    }

    let cancelled = false;
    setLoadingCourses(true);
    latestRequest.current += 1;
    setDetailLoading(false);
    setSelectedCourse(null);
    setDetailItems([]);
    setDetailError(null);

    apiFetch(`/api/moodle/courses/${selectedCategoryId}`)
      .then((res) => (res.ok ? res.json() : Promise.reject(res)))
      .then((data) => {
        if (cancelled) return;
        const list = Array.isArray(data?.courses) ? data.courses : [];
        const filtered = list.filter((c) => enrolledCourseIds.has(Number(c.id)));
        setCourses(filtered);
      })
      .catch((res) => {
        if (cancelled) return;
        setError(res?.status ? messageForHttpStatus(res.status) : MSG.LOAD_COURSES_CATEGORY);
      })
      .finally(() => {
        if (!cancelled) setLoadingCourses(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedCategoryId, enrolledCourseIds]);

  const selectedCourseGrade = React.useMemo(() => {
    if (!selectedCourse?.id) return null;
    return grades.find((g) => Number(g.course_id) === Number(selectedCourse.id)) || null;
  }, [grades, selectedCourse]);

  const openCourseDetails = (course) => {
    if (!moodleUserId || !course?.id) return;
    const request = ++latestRequest.current;
    const isLatest = () => request === latestRequest.current;
    setSelectedCourse(course);
    setDetailItems([]);
    setDetailError(null);
    setDetailLoading(true);

    apiFetch(`/api/moodle/course-grades-direct/${moodleUserId}/${course.id}`)
      .then((res) => res.json().then((data) => ({ ok: res.ok, data })))
      .then(({ ok, data }) => {
        if (!isLatest()) return; // another course was picked meanwhile
        if (ok) {
          setDetailItems(Array.isArray(data?.items) ? data.items : []);
        } else {
          setDetailError(MSG.LOAD_DETAILED_GRADES);
        }
      })
      .catch(() => isLatest() && setDetailError(MSG.LOAD_DETAILED_GRADES))
      .finally(() => isLatest() && setDetailLoading(false));
  };

  const visibleDetailItems = React.useMemo(() => {
    const selectedName = String(selectedCourse?.fullname || selectedCourse?.shortname || '').trim().toLowerCase();
    return detailItems.filter((item) => {
      const itemName = String(item?.item_name || '').trim();
      const itemNameLower = itemName.toLowerCase();
      // Hide only total/summary rows; keep regular items even when grade is empty.
      if (itemNameLower === 'course total') return false;
      if (selectedName && itemNameLower === selectedName) return false;
      return true;
    });
  }, [detailItems, selectedCourse]);

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-ink">{SIS_NAV.curriculum.label}</h2>
        <p className="text-muted mt-1">Choose a grade level, then a course, to see each grade.</p>
      </div>
      {error && <p className="rounded-xl bg-poor-soft p-3 text-sm text-poor-text">{error}</p>}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="card p-5">
          <h3 className="mb-3 font-bold text-ink">1. Choose a grade level</h3>
          {loadingInit ? (
            <p className="text-sm text-muted">Loading categories…</p>
          ) : (
            <select
              aria-label="Grade level"
              value={selectedCategoryId}
              onChange={(e) => setSelectedCategoryId(e.target.value)}
              className="field !py-3"
            >
              <option value="">Select a grade level</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="card p-5">
          <h3 className="mb-3 font-bold text-ink">2. Choose a course</h3>
          {!selectedCategoryId ? (
            <p className="text-sm text-muted">Pick a grade level first.</p>
          ) : loadingCourses ? (
            <p className="text-sm text-muted">Loading your courses…</p>
          ) : courses.length === 0 ? (
            <p className="text-sm text-muted">No enrolled courses found under this grade level.</p>
          ) : (
            <div className="space-y-2 max-h-[52vh] overflow-y-auto pr-1">
              {courses.map((c) => (
                <button
                  key={c.id}
                  onClick={() => openCourseDetails(c)}
                  className={`w-full text-left px-4 py-3 rounded-xl border transition-all ${
                    Number(selectedCourse?.id) === Number(c.id)
                      ? 'border-accent/30 bg-accent-soft'
                      : 'border-line hover:border-line-strong hover:bg-sunken'
                  }`}
                >
                  <div className="text-sm font-bold text-ink">{c.fullname || c.shortname || `Course ${c.id}`}</div>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="card p-5">
          <h3 className="mb-3 font-bold text-ink">3. Course grades</h3>
          {!selectedCourse ? (
            <p className="text-sm text-muted">Select a course to view your grades.</p>
          ) : (
            <div className="space-y-3">
              <div className="bg-accent-soft border border-accent/30 rounded-xl p-3">
                <p className="text-xs text-accent-text font-bold">Selected course</p>
                <p className="text-sm font-bold text-accent-text mt-1">
                  {selectedCourse.fullname || selectedCourse.shortname || `Course ${selectedCourse.id}`}
                </p>
                <p className="text-xs text-accent-text mt-1">
                  Final grade:{' '}
                  <span className="font-semibold">
                    {selectedCourseGrade?.grade ?? '—'}
                    {selectedCourseGrade?.course_total_percentage != null
                      ? ` (${selectedCourseGrade.course_total_percentage}%)`
                      : ''}
                  </span>
                </p>
              </div>

              {visibleDetailItems.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    const courseLabel = (
                      selectedCourse?.fullname ||
                      selectedCourse?.shortname ||
                      `course-${selectedCourse?.id || 'unknown'}`
                    )
                      .replace(/[^\w\s-]/g, '')
                      .trim()
                      .replace(/\s+/g, '-')
                      .toLowerCase();
                    const studentLabel = (studentName || 'student')
                      .replace(/[^\w\s-]/g, '')
                      .trim()
                      .replace(/\s+/g, '-')
                      .toLowerCase();
                    const date = new Date().toISOString().slice(0, 10);
                    const rows = visibleDetailItems.map((item) => ({
                      'Item Name': item.item_name || '',
                      Grade: item.grade_text || '',
                      Percentage: item.percentage || '',
                      Weight: item.weight || '',
                      Range: item.range || '',
                    }));
                    downloadCsv(`${studentLabel}-grades-detail-${courseLabel}-${date}.csv`, rows);
                  }}
                  className="inline-flex items-center gap-2 px-3 py-2 text-xs font-semibold text-accent-text border border-accent/30 rounded-lg hover:bg-sunken"
                >
                  <Download size={14} />
                  Export CSV
                </button>
              )}

              {detailError && <InlineStateMessage type="error">{detailError}</InlineStateMessage>}
              {detailLoading ? (
                <InlineStateMessage>Loading detailed grade items…</InlineStateMessage>
              ) : visibleDetailItems.length === 0 ? (
                <InlineStateMessage>No detailed grade items available for this course.</InlineStateMessage>
              ) : (
                <div className="space-y-2 max-h-[45vh] overflow-y-auto pr-1">
                  {visibleDetailItems.map((item, index) => (
                    <div
                      key={index}
                      className="border border-line rounded-xl p-3 bg-sunken"
                    >
                      <p className="text-sm font-semibold text-ink">{item.item_name}</p>
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <span className="text-xs text-muted font-semibold">Grade</span>
                        <span className="inline-flex items-center rounded-md bg-accent-soft px-2 py-1 text-sm font-extrabold text-accent-text">
                          {item.grade_text || '—'}
                        </span>
                        {item.percentage && (
                          <>
                            <span className="text-xs text-muted font-semibold">Percentage</span>
                            <span className="inline-flex items-center rounded-md bg-good-soft px-2 py-1 text-sm font-extrabold text-good-text">
                              {item.percentage}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default StudentBrowseGrades;
