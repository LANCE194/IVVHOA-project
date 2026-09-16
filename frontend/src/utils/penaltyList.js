export function filterPenaltiesByQuery(penalties, query) {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) return penalties;
  return penalties.filter((p) => (p.fullName || '').toLowerCase().includes(trimmed));
}

export function buildPenaltyGroups(items) {
  const groups = [];
  const memberMap = new Map();
  for (const p of items) {
    let g = memberMap.get(p.member_id);
    if (!g) {
      g = { memberId: p.member_id, fullName: p.fullName, sessions: [], totalAmount: 0, totalPaid: 0 };
      memberMap.set(p.member_id, g);
      groups.push(g);
    }
    g.totalAmount += p.amount;
    g.totalPaid += (p.amount_paid || 0);

    const sessionKey = p.session_id || "__no_session__";
    let session = g.sessions.find((s) => s.sessionKey === sessionKey);
    if (!session) {
      session = {
        sessionKey,
        sessionId: p.session_id || null,
        sessionName: p.session_name || "(No Session)",
        totalAmount: 0,
        totalPaid: 0,
        items: [],
      };
      g.sessions.push(session);
    }
    session.totalAmount += p.amount;
    session.totalPaid += (p.amount_paid || 0);
    session.items.push(p);
  }
  return groups;
}

export function getMemberStatus(totalPaid, totalAmount) {
  if (totalPaid === 0 && totalAmount === 0) return 'clear';
  if (totalAmount === 0 || totalPaid >= totalAmount) return 'paid';
  if (totalPaid > 0) return 'partial';
  return 'unpaid';
}