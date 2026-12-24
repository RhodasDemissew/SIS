/** Students whose name, username or email contains every word typed. */
export function findStudents(students, text) {
  const words = text.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return students;
  return students.filter((s) => {
    const haystack = `${s.fullname} ${s.username} ${s.email}`.toLowerCase();
    return words.every((word) => haystack.includes(word));
  });
}
