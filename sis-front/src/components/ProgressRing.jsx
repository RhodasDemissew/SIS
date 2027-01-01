import React from 'react';
import { bandOf, formatPercent } from '../lib/grades';

const STROKE = { good: 'stroke-good', fair: 'stroke-fair', poor: 'stroke-poor' };
const TRACK = { good: 'stroke-good-soft', fair: 'stroke-fair-soft', poor: 'stroke-poor-soft' };

/** An average as a ring, with the number and its band in words. */
export default function ProgressRing({ percent, label, size = 112 }) {
  const band = bandOf(percent);
  const radius = 44;
  const length = 2 * Math.PI * radius;
  const filled = (Math.max(0, Math.min(100, percent)) / 100) * length;
  return (
    <div className="flex items-center gap-4">
      <svg viewBox="0 0 100 100" width={size} height={size} className="shrink-0" role="img" aria-label={`${label}: ${formatPercent(percent)}, ${band.title}`}>
        <circle cx="50" cy="50" r={radius} fill="none" strokeWidth="9" className={TRACK[band.id]} />
        {filled > 0 && (
          <circle
            cx="50" cy="50" r={radius} fill="none" strokeWidth="9" strokeLinecap="round"
            strokeDasharray={`${filled} ${length}`} transform="rotate(-90 50 50)" className={STROKE[band.id]}
          />
        )}
        <text x="50" y="50" textAnchor="middle" dominantBaseline="central" className="fill-ink text-[21px] font-bold">{formatPercent(percent)}</text>
      </svg>
      <div aria-hidden="true">
        <p className="text-sm text-muted">{label}</p>
        <p className="text-lg font-bold text-ink">{band.title}</p>
      </div>
    </div>
  );
}
