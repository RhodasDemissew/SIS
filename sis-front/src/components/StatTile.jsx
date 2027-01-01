import React from 'react';

/** One number with its name. Use inside a <dl>. */
export default function StatTile({ icon: Icon, label, value, note }) {
  return (
    <div className="card flex min-w-0 flex-col p-4 sm:p-5">
      <dt className="flex items-center gap-2 text-sm text-muted">
        {Icon && <Icon size={18} className="shrink-0 text-accent-text" aria-hidden="true" />}
        {label}
      </dt>
      <dd className="mt-2 text-3xl font-bold text-ink">{typeof value === 'number' ? value.toLocaleString() : value}</dd>
      {note && <dd className="mt-0.5 text-sm text-muted">{note}</dd>}
    </div>
  );
}
