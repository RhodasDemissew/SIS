import React from 'react';
import { BookStack, ReportPaper } from './LoginScene';

/** The top of both dashboards: the report card and books of the login page. */
export default function WelcomeBanner({ title, children, action }) {
  return (
    <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-night to-[#3730A3] text-white">
      <svg viewBox="0 0 360 160" preserveAspectRatio="xMaxYMax slice" aria-hidden="true" className="absolute inset-y-0 right-0 hidden h-full w-[360px] sm:block">
        <g transform="translate(236 18) rotate(5) scale(0.36)"><ReportPaper /></g>
        <g transform="translate(96 82) scale(0.44)"><BookStack /></g>
      </svg>
      <div className="relative flex min-h-[9rem] flex-col items-start justify-center gap-4 p-5 sm:max-w-[calc(100%-15rem)] sm:p-7">
        <div>
          <h2 className="text-2xl font-bold sm:text-3xl">{title}</h2>
          <div className="mt-1 text-indigo-100">{children}</div>
        </div>
        {action}
      </div>
    </div>
  );
}
