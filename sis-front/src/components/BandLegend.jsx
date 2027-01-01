import React from 'react';
import { BANDS } from '../lib/grades';

export default function BandLegend() {
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted">
      {BANDS.map((band) => (
        <li key={band.id} className="flex items-center gap-2">
          <span className={`h-3 w-3 rounded-sm ${band.bar}`} aria-hidden="true" />
          {band.title}, {band.range}
        </li>
      ))}
    </ul>
  );
}
