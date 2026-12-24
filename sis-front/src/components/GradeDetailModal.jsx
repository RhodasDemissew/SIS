import React, { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { apiJson } from '../lib/api';
import { downloadCsv } from '../lib/csv';
import { MSG } from '../userMessages';
import InlineStateMessage from './InlineStateMessage';

/** Every grade item for one student in one course. course: { course_id, course_name, student_name } */
export default function GradeDetailModal({ studentId, course, onClose }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    setItems([]);
    setError(null);
    setLoading(true);
    apiJson(`/api/moodle/course-grades-direct/${studentId}/${course.course_id}`)
      .then((data) => !cancelled && setItems(data.items || []))
      .catch(() => !cancelled && setError(MSG.LOAD_DETAILED_GRADES))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [studentId, course.course_id]);

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Grades in ${course.course_name}`}
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
      className="fixed inset-0 !m-0 z-[200] flex items-center justify-center bg-black/40 p-4"
    >
      <div className="bg-white w-full max-w-2xl rounded-xl shadow-2xl overflow-hidden">
        <div className="p-4 border-b flex justify-between items-center bg-indigo-900 text-white">
          <div>
            <h4 className="font-bold">{course.course_name}</h4>
            {course.student_name && (
              <p className="text-indigo-200 text-xs mt-1">{course.student_name}</p>
            )}
          </div>
          <div className="flex items-center gap-2">
            {items.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  const studentName = course.student_name ?? '';
                  const rows = items.map((item) => ({
                    'Student': studentName,
                    'Grade item': item.item_name ?? '',
                    'Weight': item.weight ?? '',
                    'Grade': item.grade_text ?? '',
                    'Range': item.range ?? '',
                    'Percentage': item.percentage ?? '',
                    'Contribution': item.contribution_to_total ?? '',
                  }));
                  const courseSafe = (course.course_name || 'course').replace(/[^\w\s-]/g, '');
                  const studentSafe = studentName.replace(/[^\w\s-]/g, '') || 'student';
                  const date = new Date().toISOString().slice(0, 10);
                  downloadCsv(`${studentSafe}-grades-detail-${courseSafe}-${date}.csv`, rows);
                }}
                className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold"
              >
                <Download size={12} />
                Export CSV
              </button>
            )}
            <button
              type="button"
              autoFocus
              onClick={onClose}
              className="px-2 py-1 rounded-lg hover:bg-white/10 text-xs font-semibold"
            >
              Close
            </button>
          </div>
        </div>
        <div className="p-4 max-h-[60vh] overflow-y-auto">
          {loading ? (
            <InlineStateMessage>Loading detailed grades…</InlineStateMessage>
          ) : error ? (
            <InlineStateMessage type="error">{error}</InlineStateMessage>
          ) : items.length === 0 ? (
            <InlineStateMessage>No detailed items found for this course.</InlineStateMessage>
          ) : (
            <div className="text-xs md:text-sm">
              <div className="grid grid-cols-3 md:grid-cols-7 gap-2 px-2 py-2 border-b text-xs font-semibold text-gray-500">
                <div className="col-span-2 md:col-span-2">Grade item</div>
                <div className="hidden md:block">Weight</div>
                <div>Grade</div>
                <div className="hidden md:block">Range</div>
                <div className="hidden md:block">Percentage</div>
                <div className="hidden md:block text-right">Contribution</div>
              </div>
              <ul className="divide-y">
                {items.map((item, index) => (
                  <li
                    key={index}
                    className="py-2 px-2 grid grid-cols-3 md:grid-cols-7 gap-2 items-center"
                  >
                    <div className="col-span-2 md:col-span-2 font-medium text-gray-800">
                      {item.item_name}
                    </div>
                    <div className="hidden md:block text-gray-600">
                      {item.weight || '—'}
                    </div>
                    <div className="text-gray-800">
                      {item.grade_text || '—'}
                    </div>
                    <div className="hidden md:block text-gray-600">
                      {item.range || '—'}
                    </div>
                    <div className="hidden md:block text-gray-600">
                      {item.percentage || '—'}
                    </div>
                    <div className="hidden md:block text-right text-gray-800">
                      {item.contribution_to_total || '—'}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
