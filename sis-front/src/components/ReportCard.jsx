import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { bandOf, formatPercent } from '../lib/grades';
import Logo from './Logo';

/** The printed page for one student. Nothing shows on screen: see "print-only" in index.css. */
export default function ReportCard({ name, account, site, rows, average, gradedCount, incomplete }) {
  useEffect(() => {
    const title = document.title;
    const before = () => { document.title = `Report card - ${name}`; }; // The suggested file name for "Save as PDF"
    const after = () => { document.title = title; };
    document.body.classList.add('has-report-card');
    window.addEventListener('beforeprint', before);
    window.addEventListener('afterprint', after);
    return () => {
      after();
      document.body.classList.remove('has-report-card');
      window.removeEventListener('beforeprint', before);
      window.removeEventListener('afterprint', after);
    };
  }, [name]);

  const today = new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
  return createPortal(
    <div className="print-only font-sans text-[11pt] text-black">
      <div className="flex items-center gap-4 border-b-2 border-black pb-4">
        <Logo size={56} />
        <div>
          <p className="text-[18pt] font-bold leading-tight">Dr. Nega Education Center</p>
          <p>Report card</p>
        </div>
      </div>
      <div className="mt-5 flex justify-between gap-8">
        <div>
          <p className="text-[15pt] font-bold">{name}</p>
          {account && <p>{account}</p>}
        </div>
        <div className="text-right">
          <p>{today}</p>
          <p>{site}</p>
        </div>
      </div>
      <table className="mt-6 w-full border-collapse text-left">
        <thead>
          <tr className="border-b border-black">
            <th className="py-2 pr-4">Course</th>
            <th className="py-2 pr-4 text-right">Course total</th>
            <th className="w-[34mm] py-2">Level</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={row.course_id ?? index} className="break-inside-avoid border-b border-neutral-300">
              <td className="py-2 pr-4">{row.name}</td>
              <td className="py-2 pr-4 text-right tabular-nums">{row.percent === null ? 'No grade yet' : formatPercent(row.percent)}</td>
              <td className="py-2">{row.percent === null ? '' : bandOf(row.percent).title}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {average !== null && (
        <p className="mt-5 text-[13pt]">
          Average: <strong>{formatPercent(average)}</strong> across {gradedCount === 1 ? '1 graded course' : `${gradedCount} graded courses`}
        </p>
      )}
      <p className="mt-3 text-[9pt] text-neutral-700">
        {incomplete && 'Some grades could not be read from the LMS, so this card may be missing some. '}
        Excelling is 70% and above, Progressing is 50% to 69%, and Needs attention is below 50%. Courses without a grade are not in the average.
      </p>
    </div>,
    document.body
  );
}
