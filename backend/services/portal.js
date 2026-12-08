// Who may sign in to this installation.
//   desktop app (officers' computer)  → officers  (admin, secretary, treasurer)
//   website (public internet)         → members   (member portal only)
// Override with PORTAL=members|officers|all (e.g. PORTAL=all for local testing).
// Both sides share one database through Turso cloud sync.
export const OFFICER_ROLES = ['admin', 'secretary', 'treasurer'];
const PRESETS = {
  members: ['member'],
  officers: OFFICER_ROLES,
  all: [...OFFICER_ROLES, 'member']
};

export function portal() {
  const explicit = String(process.env.PORTAL || '').trim().toLowerCase();
  if (PRESETS[explicit]) return explicit;
  return process.env.APP_MODE === 'desktop' ? 'officers' : 'members';
}

export const allowedRoles = () => PRESETS[portal()];
export const roleAllowedHere = (role) => allowedRoles().includes(role);
// The first admin is created where officers work, never on the public site.
export const setupAllowedHere = () => allowedRoles().includes('admin');

export function wrongPortalMessage(role) {
  return role === 'member'
    ? 'Members sign in on the member website, not on the officers’ desktop app.'
    : 'Officer accounts sign in with the AttendTrack desktop app. This website is for members.';
}
