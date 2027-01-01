import React, { useId } from 'react';

export default function ChartCard({ title, note, children, className = '' }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className={`card min-w-0 p-4 sm:p-6 ${className}`}>
      <h3 id={id} className="text-lg font-bold text-ink">{title}</h3>
      {note && <p className="text-sm text-muted">{note}</p>}
      <div className="mt-5">{children}</div>
    </section>
  );
}
