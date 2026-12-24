import React from 'react';

export default function InlineStateMessage({ type = 'info', children }) {
  const tone =
    type === 'error'
      ? 'bg-red-50 border-red-100 text-red-700'
      : type === 'warning'
      ? 'bg-amber-50 border-amber-100 text-amber-700'
      : 'bg-indigo-50 border-indigo-100 text-indigo-700';
  return <div className={`rounded-2xl border px-4 py-3 text-sm ${tone}`}>{children}</div>;
}
