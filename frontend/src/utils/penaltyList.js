export function filterPenaltiesByQuery(penalties, query) {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) return penalties;
  return penalties.filter((p) => (p.fullName || '').toLowerCase().includes(trimmed));
}