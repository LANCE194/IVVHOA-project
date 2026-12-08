import { db } from '../database/db.js';
import { Settings } from '../database/models/Settings.js';

// Face matching for check-in. The browser turns a camera frame into a
// "descriptor" (128 numbers from the face-recognition network, 99.38% on the
// LFW benchmark); here it is compared with the descriptors enrolled for the
// member and for the member's proxy. The decision is made on the server, so
// the scanning screen can't simply claim a match.

export const DESCRIPTOR_LENGTH = 128;
export const MIN_SAMPLES = 3;
export const MAX_SAMPLES = 10;

// Euclidean distance between descriptors: the same person on the same camera
// is usually 0.2–0.4 apart, different people 0.5–0.9 (look-alikes can come
// close to 0.5). Lower threshold = stricter.
export const STRICTNESS = {
  normal: 0.5,
  strict: 0.45,
  very_strict: 0.4
};
export const VERIFICATION_MODES = ['off', 'optional', 'required'];

export class FaceError extends Error {
  constructor(message, status = 400, code = undefined, extra = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
}

export function faceSettings() {
  const mode = Settings.get('face_verification');
  const strictness = Settings.get('face_strictness');
  return {
    mode: VERIFICATION_MODES.includes(mode) ? mode : 'required',
    strictness: STRICTNESS[strictness] ? strictness : 'strict',
    threshold: STRICTNESS[strictness] || STRICTNESS.strict,
    liveness: Settings.get('face_liveness') !== 'false'
  };
}

export function isDescriptor(d) {
  return Array.isArray(d) && d.length === DESCRIPTOR_LENGTH && d.every((x) => typeof x === 'number' && Number.isFinite(x) && Math.abs(x) < 10);
}

export function distance(a, b) {
  let sum = 0;
  for (let i = 0; i < DESCRIPTOR_LENGTH; i++) {
    const diff = a[i] - b[i];
    sum += diff * diff;
  }
  return Math.sqrt(sum);
}

function parseProfile(row) {
  if (!row) return null;
  let descriptors = [];
  try { descriptors = JSON.parse(row.descriptors).filter(isDescriptor); } catch { descriptors = []; }
  return { ...row, descriptors };
}

export const FaceProfile = {
  forMember(memberId) {
    return db.prepare('SELECT * FROM face_profiles WHERE member_id = ? ORDER BY person').all(memberId).map(parseProfile);
  },
  all() {
    return db.prepare('SELECT * FROM face_profiles').all().map(parseProfile);
  },
  get(memberId, person) {
    return parseProfile(db.prepare('SELECT * FROM face_profiles WHERE id = ?').get(`${memberId}:${person}`));
  },
  save({ memberId, person, personName, descriptors, photo, enrolledBy }) {
    const id = `${memberId}:${person}`;
    db.prepare(`
      INSERT INTO face_profiles (id, member_id, person, person_name, descriptors, photo, enrolled_by)
      VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET person_name = excluded.person_name, descriptors = excluded.descriptors,
        photo = excluded.photo, enrolled_by = excluded.enrolled_by, updated_at = datetime('now')
    `).run(id, memberId, person, personName, JSON.stringify(descriptors), photo || null, enrolledBy || null);
    return this.get(memberId, person);
  },
  remove(memberId, person) {
    return db.prepare('DELETE FROM face_profiles WHERE id = ?').run(`${memberId}:${person}`).changes > 0;
  },
  counts() {
    return db.prepare(`
      SELECT COUNT(DISTINCT member_id) AS members,
             SUM(CASE WHEN person = 'member' THEN 1 ELSE 0 END) AS memberFaces,
             SUM(CASE WHEN person = 'proxy' THEN 1 ELSE 0 END) AS proxyFaces
      FROM face_profiles
    `).get();
  }
};

// Best (smallest) distance between a live descriptor and a profile's samples.
export function bestDistance(profile, descriptor) {
  let best = Infinity;
  for (const d of profile.descriptors) best = Math.min(best, distance(d, descriptor));
  return best;
}

// What officers see about a profile (never the descriptors themselves).
export function publicProfile(p) {
  return {
    person: p.person,
    name: p.person_name,
    photo: p.photo,
    samples: p.descriptors.length,
    updatedAt: p.updated_at
  };
}

// Enrolment checks: enough good samples, consistent with each other, and not
// the face of somebody already enrolled for another member (or the member's
// own proxy) — one person can't be registered as two people.
export function validateEnrolment({ memberId, person, descriptors }) {
  if (!Array.isArray(descriptors) || descriptors.length < MIN_SAMPLES || descriptors.length > MAX_SAMPLES || !descriptors.every(isDescriptor)) {
    throw new FaceError(`Capture between ${MIN_SAMPLES} and ${MAX_SAMPLES} clear face samples.`);
  }
  const { threshold } = faceSettings();
  for (let i = 0; i < descriptors.length; i++) {
    for (let j = i + 1; j < descriptors.length; j++) {
      if (distance(descriptors[i], descriptors[j]) > threshold + 0.1) {
        throw new FaceError('The samples don’t look like the same person. Make sure only one face is in view and try again.');
      }
    }
  }
  for (const other of FaceProfile.all()) {
    if (other.member_id === memberId && other.person === person) continue;
    const closest = Math.min(...descriptors.map((d) => bestDistance(other, d)));
    if (closest < threshold) {
      const member = db.prepare('SELECT full_name FROM members WHERE id = ?').get(other.member_id);
      const who = other.person === 'proxy'
        ? `${other.person_name} (proxy of ${member?.full_name || 'another member'})`
        : `${other.person_name}${other.member_id === memberId ? '' : ' (another member)'}`;
      throw new FaceError(`This face is already enrolled as ${who}. One person can only be enrolled once.`, 409, 'FACE_DUPLICATE');
    }
  }
}

// Decides whether a check-in may be recorded and who attended.
// Returns { attendeeType, attendeeName, verifiedBy, faceDistance } or throws.
export function verifyCheckIn(member, face, { allowOverride = false } = {}) {
  const settings = faceSettings();
  const qrOnly = { attendeeType: 'member', attendeeName: member.full_name, verifiedBy: 'qr', faceDistance: null };
  if (settings.mode === 'off') return qrOnly;

  const profiles = FaceProfile.forMember(member.id).filter((p) => p.descriptors.length);
  const memberInfo = {
    member: { id: member.id, fullName: member.full_name, proxyName: member.proxy_name || null },
    profiles: profiles.map(publicProfile),
    liveness: settings.liveness
  };

  if (face?.override) {
    if (!allowOverride) throw new FaceError('Only the president can record attendance without a face match.', 403, 'FACE_OVERRIDE_FORBIDDEN');
    const reason = typeof face.reason === 'string' ? face.reason.trim().slice(0, 300) : '';
    if (!reason) throw new FaceError('Give a reason for recording without a face match.', 400);
    return { attendeeType: 'member', attendeeName: member.full_name, verifiedBy: 'override', faceDistance: null, overrideReason: reason };
  }

  if (!profiles.length) {
    if (settings.mode === 'optional') return qrOnly;
    throw new FaceError(`${member.full_name} has no face enrolled yet. Enrol the member (or their proxy) first.`, 409, 'FACE_NOT_ENROLLED', memberInfo);
  }
  if (!face?.descriptor) {
    throw new FaceError('Look at the camera to confirm who is attending.', 428, 'FACE_REQUIRED', memberInfo);
  }
  if (!isDescriptor(face.descriptor)) throw new FaceError('Invalid face data.', 400);

  let best = null;
  for (const p of profiles) {
    const d = bestDistance(p, face.descriptor);
    if (!best || d < best.distance) best = { profile: p, distance: d };
  }
  // A substitute who is themself an enrolled member (or proxy) is rejected
  // when their face is closer to their own enrolment than to this member's.
  const ownIds = new Set(profiles.map((p) => p.id));
  let closerElsewhere = null;
  if (best && best.distance < settings.threshold) {
    for (const other of FaceProfile.all()) {
      if (ownIds.has(other.id) || !other.descriptors.length) continue;
      const d = bestDistance(other, face.descriptor);
      if (d < best.distance) { closerElsewhere = { profile: other, distance: d }; break; }
    }
  }
  if (!best || best.distance >= settings.threshold || closerElsewhere) {
    const names = profiles.map((p) => (p.person === 'proxy' ? `${p.person_name} (proxy)` : p.person_name)).join(' or ');
    throw new FaceError(`Face does not match ${names}. Attendance not recorded.`, 403, 'FACE_MISMATCH', {
      ...memberInfo, distance: Number(best?.distance.toFixed(3))
    });
  }
  return {
    attendeeType: best.profile.person,
    attendeeName: best.profile.person_name,
    verifiedBy: 'face',
    faceDistance: Number(best.distance.toFixed(4))
  };
}
