// Who may sign in to this installation.
//   desktop app (officers' computer)  → officers  (admin, secretary, treasurer)
//   website (public internet)         → members   (member portal only)
//   website with OFFICERS_ONLINE=true → members AND officers (the website and the
//                                       phone app are then a second front door
//                                       for officers; see websiteGuard.js)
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

// Officers may also sign in on the member website (and its phone app).
export const officersOnline = () =>
  portal() === 'members' && String(process.env.OFFICERS_ONLINE || '').trim().toLowerCase() === 'true';

export const allowedRoles = () => (officersOnline() ? PRESETS.all : PRESETS[portal()]);
export const roleAllowedHere = (role) => allowedRoles().includes(role);
// The officers' home installation: first-run setup, default officer accounts
// and the scheduler. Never the public website, even when officers can sign in
// there (OFFICERS_ONLINE), so the desktop app stays the one place that does it.
export const setupAllowedHere = () => PRESETS[portal()].includes('admin');

export function wrongPortalMessage(role) {
  return role === 'member'
    ? 'Members sign in on the member website, not on the officers’ desktop app.'
    : 'Officer accounts sign in with the AttendTrack desktop app. This website is for members.';
}
