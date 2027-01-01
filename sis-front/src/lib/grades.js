/** Shared rules for reading and grouping course totals. */

export const PASS_MARK = 50;

/** Status colours always come with the band's name, never alone. */
export const BANDS = [
  { id: 'good', title: 'Excelling', range: '70% and above', none: 'No courses at 70% or above.', has: (p) => p >= 70, bar: 'bg-good' },
  { id: 'fair', title: 'Progressing', range: '50% to 69%', none: 'No courses between 50% and 69%.', has: (p) => p >= PASS_MARK && p < 70, bar: 'bg-fair' },
  { id: 'poor', title: 'Needs attention', range: 'below 50%', none: 'No courses below 50%.', has: (p) => p < PASS_MARK, bar: 'bg-poor' },
];
export const bandOf = (percent) => BANDS.find((band) => band.has(percent));

/** The course total in percent, or null when there is no grade yet. */
export function percentOf(grade) {
  if (grade.course_total_percentage != null) return Number(grade.course_total_percentage);
  if (grade.grade != null && Number(grade.max_grade) > 0) return (Number(grade.grade) / Number(grade.max_grade)) * 100;
  return null;
}

/** One decimal, except just under a limit: 49.96 must not read as 50% while it counts as below 50%. */
export function formatPercent(p) {
  const rounded = Number(p.toFixed(1));
  return `${bandOf(rounded) === bandOf(p) ? rounded : Math.floor(p * 100) / 100}%`;
}

/** Whole percent of students who passed. 100% only when everyone did. */
export const passRate = (passed, total) => (passed === total ? 100 : Math.min(99, Math.round((passed / total) * 100)));

/** Courses as the pages show them, with the average of those that have a grade. */
export function summarize(grades) {
  const rows = grades.map((g) => ({ ...g, name: g.course_name || `Course ${g.course_id ?? ''}`.trim(), percent: percentOf(g) }));
  const graded = rows.filter((r) => r.percent !== null).sort((a, b) => b.percent - a.percent);
  return { rows, graded, average: average(graded.map((r) => r.percent)) };
}

export function average(numbers) {
  return numbers.length ? numbers.reduce((sum, n) => sum + n, 0) / numbers.length : null;
}

const RANGES = [[0, 50], [50, 60], [60, 70], [70, 80], [80, 90], [90, 100]];

/** How many grades fall in each range, lowest range first. 100% and above count in the last one. */
export function spread(percents) {
  return RANGES.map(([min, max]) => ({
    label: min === 0 ? 'Below 50%' : `${min} to ${max === 100 ? 100 : max - 1}%`,
    min,
    count: percents.filter((p) => (min === 0 || p >= min) && (max === 100 || p < max)).length,
  }));
}
