import React from 'react';
import { Link } from 'react-router-dom';

/**
 * Horizontal bars, longest possible bar = max.
 * items: { key, label, value, text, bar?, to?, onClick? }. bar is a colour class.
 * stacked puts the whole label above its bar, for narrow places.
 */
export default function BarList({ items, max, labelWidth = 'w-2/5', stacked = false }) {
  const top = max ?? Math.max(1, ...items.map((i) => i.value));
  const shape = `group -mx-2 w-[calc(100%+1rem)] rounded-lg px-2 py-1.5 text-left text-sm ${stacked ? 'block' : 'flex items-center gap-3'}`;
  return (
    <ul className="space-y-1">
      {items.map((item) => {
        const number = <span className="min-w-[3.5rem] shrink-0 text-right font-semibold tabular-nums text-ink">{item.text ?? item.value.toLocaleString()}</span>;
        const bar = (
          <span className={stacked ? 'mt-1 block h-2.5' : 'h-3 min-w-0 flex-1'} aria-hidden="true">
            <span
              className={`block h-full rounded-r ${item.bar ?? 'bg-mark'} group-hover:opacity-80`}
              style={{ width: `${Math.max(0, Math.min(100, (item.value / top) * 100))}%`, minWidth: item.value > 0 ? 3 : 0 }}
            />
          </span>
        );
        const row = stacked ? (
          <>
            <span className="flex justify-between gap-3"><span className="min-w-0 break-words text-ink">{item.label}</span>{number}</span>
            {bar}
          </>
        ) : (
          <>
            <span className={`${labelWidth} shrink-0 break-words leading-snug text-ink`}>{item.label}</span>
            {bar}
            {number}
          </>
        );
        if (item.to) return <li key={item.key}><Link to={item.to} className={`${shape} hover:bg-sunken`}>{row}</Link></li>;
        if (item.onClick) return <li key={item.key}><button type="button" onClick={item.onClick} className={`${shape} hover:bg-sunken`}>{row}</button></li>;
        return <li key={item.key} className={shape}>{row}</li>;
      })}
    </ul>
  );
}
