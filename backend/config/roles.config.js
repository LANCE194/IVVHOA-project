// Central definition of what each role is allowed to do.
// Used by the roleCheck middleware to gate routes.

export const ROLES = {
  ADMIN: 'admin',         // President — full access
  SECRETARY: 'secretary', // Live attendance, sessions, member list
  TREASURER: 'treasurer', // Penalties, payments, financial reports
  MEMBER: 'member'        // Self-service portal only
};

export const ROLE_HIERARCHY = {
  [ROLES.ADMIN]: 4,
  [ROLES.SECRETARY]: 3,
  [ROLES.TREASURER]: 3,
  [ROLES.MEMBER]: 1
};

// route-level permission groups, mirrors the file-structure doc's badges
export const PERMISSIONS = {
  MANAGE_MEMBERS: [ROLES.ADMIN],
  MANAGE_SESSIONS_CREATE: [ROLES.ADMIN],
  MANAGE_SESSIONS_OPEN_CLOSE: [ROLES.ADMIN, ROLES.SECRETARY],
  VIEW_LIVE_ATTENDANCE: [ROLES.ADMIN, ROLES.SECRETARY],
  VIEW_MEMBERS_LIST: [ROLES.ADMIN, ROLES.SECRETARY, ROLES.TREASURER],
  MANAGE_PENALTIES: [ROLES.ADMIN, ROLES.TREASURER],
  MANAGE_PAYMENTS: [ROLES.ADMIN, ROLES.TREASURER],
  VIEW_FINANCIAL_REPORTS: [ROLES.ADMIN, ROLES.TREASURER],
  MANAGE_SETTINGS: [ROLES.ADMIN],
  SELF_SERVICE: [ROLES.MEMBER]
};
