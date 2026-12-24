/**
 * Moodle keeps school grades (PRE-KG, KG, GRADE 1 to 12) and other programmes in one flat list.
 * schoolYear() tells them apart and gives the order pupils move through them.
 */
export function schoolYear(name) {
  const text = String(name || '').trim();
  if (/^pre[\s-]?kg$/i.test(text)) return { order: -1, label: 'Pre-KG' };
  if (/^kg$/i.test(text)) return { order: 0, label: 'KG' };
  const kg = text.match(/^kg\s*(\d)$/i);
  if (kg) return { order: Number(kg[1]) / 10, label: `KG${kg[1]}` };
  const grade = text.match(/^grade\s*(\d{1,2})$/i);
  if (grade) return { order: Number(grade[1]), label: grade[1] };
  return null;
}

/** School grades first, in order, then everything else by name. */
export function sortGradeLevels(categories) {
  return [...categories].sort((a, b) => {
    const yearA = schoolYear(a.name);
    const yearB = schoolYear(b.name);
    if (yearA && yearB) return yearA.order - yearB.order;
    if (yearA || yearB) return yearA ? -1 : 1;
    return String(a.name).trim().localeCompare(String(b.name).trim(), undefined, { numeric: true, sensitivity: 'base' });
  });
}
