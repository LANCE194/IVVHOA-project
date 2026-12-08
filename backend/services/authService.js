import { db } from '../database/db.js';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { jwtConfig } from '../config/jwt.config.js';

export const PASSWORD_MIN_LENGTH = 8;

export function issueToken(user) {
  return jwt.sign(
    { id: user.id, email: user.email, role: user.role, memberId: user.member_id || null },
    jwtConfig.secret,
    { expiresIn: jwtConfig.expiresIn }
  );
}

// The shape the frontend sees. Member logins without their own display name
// show the linked member's name.
export function publicUser(user) {
  let fullName = user.full_name || user.member_name || null;
  if (!fullName && user.member_id) {
    fullName = db.prepare('SELECT full_name FROM members WHERE id = ?').get(user.member_id)?.full_name || null;
  }
  return {
    id: user.id,
    email: user.email || null,
    username: user.username || null,
    role: user.role,
    memberId: user.member_id || null,
    fullName,
    mustChangePassword: !!user.must_change_password
  };
}

export function validatePassword(password) {
  if (typeof password !== 'string' || password.length < PASSWORD_MIN_LENGTH) {
    return `Password must be at least ${PASSWORD_MIN_LENGTH} characters.`;
  }
  if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
    return 'Password must contain at least one letter and one number.';
  }
  return null;
}

export function normalizeEmail(email) {
  return typeof email === 'string' ? email.trim().toLowerCase() : '';
}

export function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export const hashPassword = (pw) => bcrypt.hashSync(pw, 10);
export const checkPassword = (pw, hash) => bcrypt.compareSync(pw, hash);

export const hashPasswordAsync = (pw) => bcrypt.hash(pw, 10);

// ── Usernames (member logins; most members have no email) ───────────────────
export function normalizeUsername(username) {
  return typeof username === 'string' ? username.trim().toLowerCase() : '';
}

export function isValidUsername(username) {
  return /^[a-z0-9][a-z0-9._-]{2,31}$/.test(username);
}

const PARTICLES = new Set(['de', 'del', 'dela', 'delos', 'las', 'los', 'la', 'san', 'santa', 'sta', 'sto', 'santo', 'van', 'von', 'di', 'da']);
const SUFFIXES = new Set(['jr', 'sr', 'ii', 'iii', 'iv', 'v']);

const ascii = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
// Each word keeps a flag for abbreviations ("M.", "Ma.") so real names win.
const tokens = (s) => ascii(s).split(/\s+/)
  .map((w) => ({ w: w.replace(/[^a-z0-9]/g, ''), abbr: w.endsWith('.') }))
  .filter((t) => t.w);
const words = (s) => tokens(s).map((t) => t.w);

// "Santos, Ramon M. Jr." → "ramon.santos"; "Juan Dela Cruz" → "juan.delacruz".
export function usernameBase(fullName) {
  const name = String(fullName || '').trim();
  let given;
  let family;
  if (name.includes(',')) {
    const [last, ...rest] = name.split(',');
    family = words(last);
    given = tokens(rest.join(' '));
  } else {
    const w = words(name);
    if (w.length === 1) return w[0].length >= 3 ? w[0].slice(0, 28) : `${w[0]}.member`;
    given = tokens(name).slice(0, 1);
    let i = w.length - 1;
    while (i > 0 && SUFFIXES.has(w[i])) i -= 1;
    let start = i;
    while (start - 1 > 0 && PARTICLES.has(w[start - 1])) start -= 1;
    family = w.slice(start, i + 1);
  }
  // First given name that isn't an initial or a suffix.
  const usable = given.filter((g) => !SUFFIXES.has(g.w));
  const first = (usable.find((g) => !g.abbr && g.w.length > 1) || usable[0] || given[0] || { w: '' }).w;
  const last = family.filter((f) => !SUFFIXES.has(f)).join('');
  const base = [first, last].filter(Boolean).join('.').slice(0, 28) || 'member';
  return base.length >= 3 ? base : `${base}.member`;
}

// Unique username, adding 2, 3, … when taken. `taken` holds lower-case names
// already used (including ones picked earlier in the same batch).
export function uniqueUsername(fullName, taken) {
  const base = usernameBase(fullName);
  let candidate = base;
  for (let n = 2; taken.has(candidate); n += 1) candidate = `${base}${n}`;
  taken.add(candidate);
  return candidate;
}

// Readable temporary password (no 0/O/1/l) that passes validatePassword.
export function generateTempPassword() {
  const letters = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ';
  const digits = '23456789';
  const bytes = crypto.randomBytes(10);
  let out = '';
  for (let i = 0; i < 6; i += 1) out += letters[bytes[i] % letters.length];
  for (let i = 6; i < 10; i += 1) out += digits[bytes[i] % digits.length];
  return out;
}
