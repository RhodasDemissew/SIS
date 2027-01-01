import React from 'react';

export default function InlineStateMessage({ type = 'info', children }) {
  const tone =
    type === 'error'
      ? 'bg-poor-soft text-poor-text'
      : type === 'warning'
      ? 'bg-fair-soft text-fair-text'
      : 'bg-accent-soft text-accent-text';
  return <div className={`rounded-xl px-4 py-3 text-sm ${tone}`}>{children}</div>;
}
