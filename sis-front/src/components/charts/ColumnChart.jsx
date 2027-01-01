import React from 'react';
import { Link } from 'react-router-dom';

/** Columns in a fixed order. items: { key, label, value, name, to? } */
export default function ColumnChart({ items, unit, height = 'h-44' }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <ol className="flex items-stretch">
      {items.map((item) => {
        const column = (
          <>
            <span className={`flex ${height} flex-col items-center justify-end px-0.5`}>
              <span className="shrink-0 text-xs font-semibold leading-5 tabular-nums text-ink sm:text-sm">{item.value.toLocaleString()}</span>
              <span
                className="mt-1 block w-full max-w-[24px] shrink-0 rounded-t bg-mark transition-opacity group-hover:opacity-80"
                style={{ height: `calc((100% - 1.5rem) * ${item.value / max})`, minHeight: item.value > 0 ? 2 : 0 }}
              />
            </span>
            <span className="block border-t border-line-strong pt-1.5 text-center text-xs text-muted group-hover:text-accent-text sm:text-sm">{item.label}</span>
          </>
        );
        const text = `${item.name}: ${item.value.toLocaleString()} ${unit}`;
        return (
          <li key={item.key} className="min-w-0 flex-1" title={text}>
            {item.to ? (
              <Link to={item.to} aria-label={text} className="group block rounded-md">{column}</Link>
            ) : (
              <span className="group block"><span className="sr-only">{text}</span><span aria-hidden="true">{column}</span></span>
            )}
          </li>
        );
      })}
    </ol>
  );
}
