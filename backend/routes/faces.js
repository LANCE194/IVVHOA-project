import { Router } from 'express';
import { Member } from '../database/models/Member.js';
import { AuditLog } from '../database/models/AuditLog.js';
import { authGuard } from '../middleware/authGuard.js';
import { roleCheck } from '../middleware/roleCheck.js';
import {
  FaceProfile, FaceError, faceSettings, publicProfile, validateEnrolment, MIN_SAMPLES, MAX_SAMPLES
} from '../services/faceService.js';

// Face enrolment for members and their proxies. Biometric data: only the
// president and the secretary (who runs check-in) can see or change it, and
// the descriptors themselves never leave the server.
const router = Router();
router.use(authGuard);
router.use(roleCheck(['admin', 'secretary']));

const PERSONS = ['member', 'proxy'];
const PHOTO_RE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;

router.get('/settings', (req, res) => {
  res.json({ ...faceSettings(), minSamples: MIN_SAMPLES, maxSamples: MAX_SAMPLES, enrolled: FaceProfile.counts() });
});

router.get('/member/:memberId', (req, res) => {
  const member = Member.findById(req.params.memberId);
  if (!member) return res.status(404).json({ error: 'Member not found.' });
  res.json({
    member: { id: member.id, fullName: member.full_name, proxyName: member.proxy_name || null },
    profiles: FaceProfile.forMember(member.id).map(publicProfile)
  });
});

router.put('/member/:memberId/:person', (req, res) => {
  const { memberId, person } = req.params;
  if (!PERSONS.includes(person)) return res.status(400).json({ error: 'person must be member or proxy.' });
  const member = Member.findById(memberId);
  if (!member) return res.status(404).json({ error: 'Member not found.' });

  const { descriptors, photo } = req.body || {};
  let personName = member.full_name;
  if (person === 'proxy') {
    personName = typeof req.body?.name === 'string' && req.body.name.trim() ? req.body.name.trim().slice(0, 120) : member.proxy_name;
    if (!personName) return res.status(400).json({ error: 'Enter the proxy’s full name.' });
  }
  if (photo !== undefined && photo !== null && (typeof photo !== 'string' || photo.length > 200_000 || !PHOTO_RE.test(photo))) {
    return res.status(400).json({ error: 'Invalid photo.' });
  }
  try {
    validateEnrolment({ memberId, person, descriptors });
  } catch (err) {
    if (err instanceof FaceError) return res.status(err.status).json({ error: err.message, code: err.code });
    throw err;
  }
  if (person === 'proxy' && personName !== member.proxy_name) Member.update(memberId, { proxy_name: personName });
  const profile = FaceProfile.save({ memberId, person, personName, descriptors, photo, enrolledBy: req.user.id });
  AuditLog.record({
    userId: req.user.id, action: 'face_enrol', targetType: 'member', targetId: memberId,
    details: { person, name: personName, samples: descriptors.length }
  });
  res.json({ profile: publicProfile(profile) });
});

router.delete('/member/:memberId/:person', (req, res) => {
  const { memberId, person } = req.params;
  if (!PERSONS.includes(person)) return res.status(400).json({ error: 'person must be member or proxy.' });
  const removed = FaceProfile.remove(memberId, person);
  if (!removed) return res.status(404).json({ error: 'No face enrolled.' });
  AuditLog.record({ userId: req.user.id, action: 'face_remove', targetType: 'member', targetId: memberId, details: { person } });
  res.json({ removed: true });
});

export default router;
