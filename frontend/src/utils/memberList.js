export function filterMembersByQuery(members, query) {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) return members;
  return members.filter((m) => {
    const fullName = (m.full_name || '').toLowerCase();
    const phone = (m.phone || '').toLowerCase();
    const email = (m.email || '').toLowerCase();
    const address = (m.address || '').toLowerCase();
    return (
      fullName.includes(trimmed) ||
      phone.includes(trimmed) ||
      email.includes(trimmed) ||
      address.includes(trimmed)
    );
  });
}