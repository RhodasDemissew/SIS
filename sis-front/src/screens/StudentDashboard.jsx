import React, { useEffect, useState } from 'react';
import InlineStateMessage from '../components/InlineStateMessage';
import { apiFetch } from '../lib/api';
import { MSG } from '../userMessages';

const StudentDashboard = ({ moodleUserId, studentName }) => {
  const [grades, setGrades] = useState([]);
  const [incomplete, setIncomplete] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!moodleUserId) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    apiFetch(`/api/moodle/site-students/${moodleUserId}/grades`)
      .then((res) => (res.ok ? res.json() : Promise.reject(res)))
      .then((data) => {
        if (cancelled) return;
        setGrades(data.grades || []);
        setIncomplete(data.incomplete === true);
      })
      .catch(() => {
        if (!cancelled) setError(MSG.LOAD_GRADE_OVERVIEW);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [moodleUserId]);

  // Courses without a grade yet are left out, not counted as 0%.
  const graded = grades.filter((g) => g.course_total_percentage != null);
  const percentages = graded.map((g) => Number(g.course_total_percentage));
  const avg = percentages.length ? percentages.reduce((a, b) => a + b, 0) / percentages.length : null;
  const best = percentages.length ? Math.max(...percentages) : null;
  const lowest = percentages.length ? Math.min(...percentages) : null;
  const coursesWithPct = graded
    .map((g) => {
      const pct = Number(g.course_total_percentage);
      return {
        course: g.course_name || `Course ${g.course_id || ''}`,
        pct: Math.max(0, Math.min(100, pct)),
      };
    })
    .sort((a, b) => b.pct - a.pct);
  const topCourses = coursesWithPct.slice(0, 6);
  const bandBuckets = [
    { label: '90-100', min: 90, max: 100, inclusiveMax: true, color: 'bg-emerald-500' },
    { label: '80-89', min: 80, max: 90, color: 'bg-green-500' },
    { label: '70-79', min: 70, max: 80, color: 'bg-blue-500' },
    { label: '60-69', min: 60, max: 70, color: 'bg-amber-500' },
    { label: '0-59', min: 0, max: 60, color: 'bg-rose-500' },
  ].map((b) => ({
    ...b,
    count: percentages.filter((p) => p >= b.min && (b.inclusiveMax ? p <= b.max : p < b.max)).length,
  }));
  const maxBand = Math.max(1, ...bandBuckets.map((b) => b.count));

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-gray-900">Hello, {studentName || 'student'}</h2>
        <p className="text-gray-600 mt-1">{loading ? 'Loading your latest grades…' : 'Your grades across all your courses.'}</p>
      </div>
      {error && <p className="text-red-600 bg-red-50 p-3 rounded-xl border border-red-100 text-sm">{error}</p>}
      {incomplete && <InlineStateMessage type="warning">{MSG.GRADES_INCOMPLETE}</InlineStateMessage>}
      <>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm">
            <p className="text-xs text-gray-500 font-semibold">My courses</p>
            <p className="mt-2 text-2xl font-black text-gray-900">{grades.length}</p>
          </div>
          <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm">
            <p className="text-xs text-gray-500 font-semibold">My average</p>
            <p className="mt-2 text-2xl font-black text-emerald-600">{avg == null ? '—' : `${avg.toFixed(1)}%`}</p>
          </div>
          <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm">
            <p className="text-xs text-gray-500 font-semibold">Best course</p>
            <p className="mt-2 text-2xl font-black text-indigo-600">{best == null ? '—' : `${best.toFixed(1)}%`}</p>
          </div>
          <div className="bg-white p-5 rounded-2xl border border-gray-100 shadow-sm">
            <p className="text-xs text-gray-500 font-semibold">Lowest course</p>
            <p className="mt-2 text-2xl font-black text-amber-600">{lowest == null ? '—' : `${lowest.toFixed(1)}%`}</p>
          </div>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm">
            <h4 className="text-sm font-bold text-gray-900 mb-4">Top course performance</h4>
            {topCourses.length === 0 ? (
              <p className="text-sm text-gray-500">No grade percentages available yet.</p>
            ) : (
              <div className="space-y-3">
                {topCourses.map((item) => (
                  <div key={item.course} className="flex items-center gap-3 text-xs">
                    <div className="w-36 truncate text-gray-700 font-medium">{item.course}</div>
                    <div className="flex-1 h-3 rounded-full bg-indigo-50 overflow-hidden">
                      <div
                        className="h-3 rounded-full bg-indigo-500 transition-all duration-500"
                        style={{ width: `${item.pct}%` }}
                      />
                    </div>
                    <div className="w-10 text-right font-semibold text-indigo-700">{item.pct.toFixed(0)}%</div>
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm">
            <h4 className="text-sm font-bold text-gray-900 mb-4">Grade distribution</h4>
            {percentages.length === 0 ? (
              <p className="text-sm text-gray-500">No graded courses available yet.</p>
            ) : (
              <div className="space-y-3">
                {bandBuckets.map((b) => (
                  <div key={b.label} className="flex items-center gap-3 text-xs">
                    <div className="w-14 text-gray-600 font-semibold">{b.label}</div>
                    <div className="flex-1 h-3 rounded-full bg-gray-100 overflow-hidden">
                      <div
                        className={`h-3 rounded-full ${b.color} transition-all duration-500`}
                        style={{ width: `${(b.count / maxBand) * 100}%` }}
                      />
                    </div>
                    <div className="w-6 text-right font-semibold text-gray-700">{b.count}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </>
    </div>
  );
};

export default StudentDashboard;
