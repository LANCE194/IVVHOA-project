import { Router } from 'express';
import { User, ROLES } from '../database/models/User.js';
import { Member } from '../database/models/Member.js';
import { AuditLog } from '../database/models/AuditLog.js';
import { authGuard } from '../middleware/authGuard.js';
import { roleCheck } from '../middleware/roleCheck.js';
import { db } from '../database/db.js';
import {
  validatePassword, normalizeEmail, isValidEmail, hashPassword, hashPasswordAsync,
  normalizeUsername, isValidUsername, uniqueUsername, usernameBase, generateTempPassword
} from '../services/authService.js';

// Admin-only management of login accounts (officers and member portal users).
const router = Router();
router.use(authGuard);
router.use(roleCheck(['admin']));

function validateMemberLink(role, memberId, userId = null) {
  if (role !== 'member') return null;
  if (!memberId) return 'Member accounts must be linked to a member record.';
  if (!Member.findById(memberId)) return 'Selected member record does not exist.';
  const linked = User.findByMemberId(memberId);
  if (linked && linked.id !== userId) return `That member already has a login (${linked.username || linked.email}).`;
  return null;
}

// Accounts sign in with an email, a username, or either. Returns
// { email, username } (normalized) or { error, status }.
function validateIdentity({ email, username }, userId = null) {
  const cleanEmail = email ? normalizeEmail(email) : null;
  const cleanUsername = username ? normalizeUsername(username) : null;
  if (!cleanEmail && !cleanUsername) return { error: 'Enter a username or an email address.', status: 400 };
  if (cleanEmail && !isValidEmail(cleanEmail)) return { error: 'Enter a valid email address.', status: 400 };
  if (cleanUsername && !isValidUsername(cleanUsername)) {
    return { error: 'Usernames are 3–32 characters: letters, numbers, dots, dashes or underscores.', status: 400 };
  }
  const byEmail = cleanEmail && User.findByEmail(cleanEmail);
  if (byEmail && byEmail.id !== userId) return { error: 'Another account already uses this email.', status: 409 };
  const byUsername = cleanUsername && User.findByUsername(cleanUsername);
  if (byUsername && byUsername.id !== userId) return { error: 'That username is taken.', status: 409 };
  return { email: cleanEmail, username: cleanUsername };
}

router.get('/', (req, res) => {
  res.json({ users: User.listPublic() });
});

router.post('/', (req, res) => {
  const { email, username, password, role, memberId, fullName } = req.body || {};
  if (!ROLES.includes(role)) return res.status(400).json({ error: 'Invalid role.' });
  let requestedUsername = username;
  if (role === 'member' && !email && !username) {
    // Members rarely have email: suggest a username from their name.
    const member = memberId && Member.findById(memberId);
    if (member) requestedUsername = uniqueUsername(member.full_name, new Set(User.usernamesStartingWith(usernameBase(member.full_name))));
  }
  const identity = validateIdentity({ email, username: requestedUsername });
  if (identity.error) return res.status(identity.status).json({ error: identity.error });
  const pwProblem = validatePassword(password);
  if (pwProblem) return res.status(400).json({ error: pwProblem });
  const linkProblem = validateMemberLink(role, memberId);
  if (linkProblem) return res.status(400).json({ error: linkProblem });

  const user = User.create({
    email: identity.email,
    username: identity.username,
    passwordHash: hashPassword(password),
    role,
    memberId: role === 'member' ? memberId : null,
    fullName: typeof fullName === 'string' && fullName.trim() ? fullName.trim() : null,
    // The person chooses their own password on first login.
    mustChangePassword: true
  });
  AuditLog.record({ userId: req.user.id, action: 'user_create', targetType: 'user', targetId: user.id, details: { role } });
  res.status(201).json({ user: User.findPublicById(user.id) });
});

router.put('/:id', (req, res) => {
  const existing = User.findById(req.params.id);
  if (!existing) return res.status(404).json({ error: 'User not found.' });

  const { email, username, role, memberId, fullName, isActive } = req.body || {};
  const nextRole = role ?? existing.role;
  const nextActive = isActive ?? !!existing.is_active;
  if (!ROLES.includes(nextRole)) return res.status(400).json({ error: 'Invalid role.' });

  const removingAdmin = existing.role === 'admin' && existing.is_active && (nextRole !== 'admin' || !nextActive);
  if (removingAdmin && existing.id === req.user.id) {
    return res.status(400).json({ error: 'You cannot remove your own admin access.' });
  }
  if (removingAdmin && User.countActiveAdmins() <= 1) {
    return res.status(400).json({ error: 'At least one active admin is required.' });
  }

  const fields = { role: nextRole, isActive: nextActive };
  if (email !== undefined || username !== undefined) {
    const identity = validateIdentity({
      email: email !== undefined ? email : existing.email,
      username: username !== undefined ? username : existing.username
    }, existing.id);
    if (identity.error) return res.status(identity.status).json({ error: identity.error });
    fields.email = identity.email;
    fields.username = identity.username;
  }
  if (fullName !== undefined) fields.fullName = fullName ? String(fullName).trim() : null;
  const nextMemberId = nextRole === 'member' ? (memberId ?? existing.member_id) : null;
  const linkProblem = validateMemberLink(nextRole, nextMemberId, existing.id);
  if (linkProblem) return res.status(400).json({ error: linkProblem });
  fields.memberId = nextMemberId;

  User.update(existing.id, fields);
  AuditLog.record({ userId: req.user.id, action: 'user_update', targetType: 'user', targetId: existing.id, details: { role: nextRole, isActive: nextActive } });
  res.json({ user: User.findPublicById(existing.id) });
});

// Creates member-portal logins in bulk: one per active member without a
// login (or only the given memberIds). Usernames come from the member's name
// and each gets a temporary password, returned once so the admin can print
// or share the sign-in slips. Members choose their own password at first login.
router.post('/member-logins', async (req, res) => {
  const { memberIds } = req.body || {};
  if (memberIds !== undefined && memberIds !== 'all' && !Array.isArray(memberIds)) {
    return res.status(400).json({ error: 'memberIds must be an array or "all".' });
  }
  let members = db.prepare(`
    SELECT m.id, m.full_name, m.address FROM members m
    WHERE m.status = 'active' AND NOT EXISTS (SELECT 1 FROM users u WHERE u.member_id = m.id)
    ORDER BY m.full_name COLLATE NOCASE
  `).all();
  if (Array.isArray(memberIds)) {
    const wanted = new Set(memberIds);
    members = members.filter((m) => wanted.has(m.id));
  }
  if (!members.length) return res.json({ created: [], message: 'Every active member already has a login.' });

  // Hash first (async, so the server stays responsive), then insert in one transaction.
  const prepared = [];
  for (const m of members) {
    const password = generateTempPassword();
    prepared.push({ member: m, password, hash: await hashPasswordAsync(password) });
  }
  const created = db.transaction(() => {
    const out = [];
    for (const { member, password, hash } of prepared) {
      if (User.findByMemberId(member.id)) continue; // created meanwhile
      const fullName = member.full_name.trim();
      // Candidates are base, base2, base3…; rows inserted earlier in this
      // transaction are already visible to the lookup.
      const username = uniqueUsername(fullName, new Set(User.usernamesStartingWith(usernameBase(fullName))));
      const user = User.create({ username, passwordHash: hash, role: 'member', memberId: member.id, mustChangePassword: true });
      out.push({ userId: user.id, memberId: member.id, name: fullName, address: member.address || '', username, password });
    }
    return out;
  })();

  AuditLog.record({ userId: req.user.id, action: 'member_logins_create', targetType: 'user', targetId: 'bulk', details: { count: created.length } });
  res.status(201).json({ created });
});

router.post('/:id/reset-password', (req, res) => {
  const existing = User.findById(req.params.id);
  if (!existing) return res.status(404).json({ error: 'User not found.' });
  const { newPassword } = req.body || {};
  const problem = validatePassword(newPassword);
  if (problem) return res.status(400).json({ error: problem });

  User.updatePassword(existing.id, hashPassword(newPassword), { mustChange: existing.id !== req.user.id });
  User.resetFailedAttempts(existing.id);
  AuditLog.record({ userId: req.user.id, action: 'user_password_reset', targetType: 'user', targetId: existing.id });
  res.json({ user: User.findPublicById(existing.id) });
});

router.post('/:id/unlock', (req, res) => {
  const existing = User.findById(req.params.id);
  if (!existing) return res.status(404).json({ error: 'User not found.' });
  User.resetFailedAttempts(existing.id);
  AuditLog.record({ userId: req.user.id, action: 'user_unlock', targetType: 'user', targetId: existing.id });
  res.json({ user: User.findPublicById(existing.id) });
});

export default router;
