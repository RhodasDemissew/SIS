import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';

const HEIGHT = 220;
const PAD = { top: 20, right: 20, bottom: 28, left: 48 };
const dayNumber = (day) => Date.parse(`${day}T00:00:00Z`) / 86400000;
const formatDay = (day, options = { day: 'numeric', month: 'short' }) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString(undefined, { ...options, timeZone: 'UTC' });

/** Round axis values that surround the data, such as 1,180 / 1,190 / 1,200. */
function niceTicks(low, high) {
  const span = Math.max(high - low, 4);
  const power = 10 ** Math.floor(Math.log10(span / 3));
  const step = Math.max(1, [1, 2, 5, 10].map((n) => n * power).find((s) => span / s <= 4));
  const first = Math.max(0, Math.floor(low / step) * step);
  const ticks = [first];
  while (ticks[ticks.length - 1] < high || ticks.length < 3) ticks.push(ticks[ticks.length - 1] + step);
  return ticks;
}

/** One number per day as a line. points: { day: 'YYYY-MM-DD', value } oldest first, at least two. */
export default function GrowthChart({ points, unit }) {
  const box = useRef(null);
  const [width, setWidth] = useState(600);
  const [active, setActive] = useState(null);

  useLayoutEffect(() => {
    const measure = () => setWidth(Math.max(260, box.current.clientWidth));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(box.current);
    return () => observer.disconnect();
  }, []);

  const { ticks, dots } = useMemo(() => {
    const values = points.map((p) => p.value);
    const marks = niceTicks(Math.min(...values), Math.max(...values));
    const from = dayNumber(points[0].day);
    const days = Math.max(1, dayNumber(points[points.length - 1].day) - from);
    const low = marks[0];
    const range = marks[marks.length - 1] - low;
    const y = (value) => PAD.top + (1 - (value - low) / range) * (HEIGHT - PAD.top - PAD.bottom);
    return {
      ticks: marks.map((value) => ({ value, y: y(value) })),
      dots: points.map((p) => ({ ...p, x: PAD.left + ((dayNumber(p.day) - from) / days) * (width - PAD.left - PAD.right), y: y(p.value) })),
    };
  }, [points, width]);

  const last = dots[dots.length - 1];
  const shown = active !== null ? dots[Math.min(active, dots.length - 1)] : null;
  const line = dots.map((d, i) => `${i ? 'L' : 'M'}${d.x.toFixed(1)} ${d.y.toFixed(1)}`).join('');
  const base = HEIGHT - PAD.bottom;

  const pick = (e) => {
    const x = e.clientX - box.current.getBoundingClientRect().left;
    setActive(dots.reduce((best, d, i) => (Math.abs(d.x - x) < Math.abs(dots[best].x - x) ? i : best), 0));
  };
  const onKeyDown = (e) => {
    const move = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!move) return;
    e.preventDefault();
    setActive((i) => Math.max(0, Math.min(dots.length - 1, (i ?? dots.length - 1) + move)));
  };

  return (
    <div ref={box} className="relative">
      <svg
        width={width} height={HEIGHT} tabIndex={0} role="img"
        aria-label={`From ${formatDay(points[0].day)} to ${formatDay(last.day)}: ${points[0].value.toLocaleString()} to ${last.value.toLocaleString()} ${unit}. Use the left and right arrow keys to read each day.`}
        className="block touch-pan-y rounded-md"
        onPointerMove={pick} onPointerDown={pick} onPointerLeave={() => setActive(null)}
        onFocus={() => setActive((i) => i ?? dots.length - 1)} onBlur={() => setActive(null)} onKeyDown={onKeyDown}
      >
        {ticks.map((t) => (
          <g key={t.value}>
            <line x1={PAD.left} x2={width - PAD.right} y1={t.y} y2={t.y} className="stroke-line" />
            <text x={PAD.left - 10} y={t.y} textAnchor="end" dominantBaseline="central" className="fill-muted text-xs tabular-nums">{t.value.toLocaleString()}</text>
          </g>
        ))}
        <text x={dots[0].x} y={HEIGHT - 8} className="fill-muted text-xs">{formatDay(points[0].day)}</text>
        <text x={last.x} y={HEIGHT - 8} textAnchor="end" className="fill-muted text-xs">{formatDay(last.day)}</text>
        <path d={line} fill="none" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" className="stroke-mark" />
        {shown && <line x1={shown.x} x2={shown.x} y1={PAD.top} y2={base} className="stroke-line-strong" />}
        <circle cx={(shown ?? last).x} cy={(shown ?? last).y} r="5" strokeWidth="2" className="fill-mark stroke-surface" />
      </svg>
      {shown && (
        <div
          role="status"
          className="pointer-events-none absolute top-0 z-10 rounded-lg border border-line bg-surface px-3 py-1.5 text-sm shadow-lg"
          style={shown.x > width / 2 ? { right: width - shown.x + 12 } : { left: shown.x + 12 }}
        >
          <p className="font-bold text-ink">{shown.value.toLocaleString()} {unit}</p>
          <p className="text-xs text-muted">{formatDay(shown.day, { day: 'numeric', month: 'long', year: 'numeric' })}</p>
        </div>
      )}
    </div>
  );
}
