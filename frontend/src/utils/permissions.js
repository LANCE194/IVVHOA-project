// Central role-permission helpers. The secretary sees the same sidebar and
// pages as the admin, but is read-only everywhere except their core duties:
// scanning members in/out of live attendance and opening/closing events.

export function isAdmin(user) {
  return user?.role === 'admin';
}

// Alias for intent at call sites: whether this user may create, edit,
// delete, pay, archive, restore, import or export backups.
export const canWrite = isAdmin;

// Secretary can manage events (create, edit, delete) in addition to
// opening/closing them and scanning live attendance.
export function canManageSessions(user) {
  return user?.role === 'admin' || user?.role === 'secretary';
}

// Treasurer and admin can record and void payments.
export function canManagePayments(user) {
  return user?.role === 'admin' || user?.role === 'treasurer';
}
