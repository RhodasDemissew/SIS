/** Build and download a CSV file. rows: array of arrays (first = header) or array of objects. */
export function downloadCsv(filename, rows) {
  const escape = (v) => {
    const s = String(v ?? '');
    if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  };
  const lines = Array.isArray(rows[0]) && rows[0].length
    ? rows.map((row) => row.map(escape).join(','))
    : rows.length
      ? [Object.keys(rows[0]).map(escape).join(','), ...rows.map((row) => Object.values(row).map(escape).join(','))]
      : [];
  const csv = lines.join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
