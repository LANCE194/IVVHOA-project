// Visitor demo — a separate sample website for people who want to try the
// system (visitors, buyers). Started only by `node backend/demo-server.mjs`
// (DEMO_MODE=true). It has its own throw-away database with sample visitor
// accounts and sample data; it never connects to the real cloud database,
// so the real desktop app and member website are not affected.
// Nothing in this file runs unless DEMO_MODE=true.
import { db } from '../database/db.js';
import { User } from '../database/models/User.js';
import { Member } from '../database/models/Member.js';
import { Session } from '../database/models/Session.js';
import { Attendance } from '../database/models/Attendance.js';
import { Penalty } from '../database/models/Penalty.js';
import { Contribution } from '../database/models/Contribution.js';
import { ContributionPurpose } from '../database/models/ContributionPurpose.js';
import { Settings } from '../database/models/Settings.js';
import { qrService } from './qrService.js';
import { penaltyEngine } from './penaltyEngine.js';
import { hashPassword } from './authService.js';
import { sendMessage, sendDirect } from './messengerService.js';

export const isDemo = () => process.env.DEMO_MODE === 'true';

// Shown on the demo's login screen. Visitor accounts exist only in the demo.
export const DEMO_PASSWORD = 'Visitor123!';
export const DEMO_ACCOUNTS = [
  { username: 'visitor.president', role: 'admin', fullName: 'Visitor President', label: 'President (admin)' },
  { username: 'visitor.secretary', role: 'secretary', fullName: 'Visitor Secretary', label: 'Secretary' },
  { username: 'visitor.treasurer', role: 'treasurer', fullName: 'Visitor Treasurer', label: 'Treasurer' },
  { username: 'visitor.member', role: 'member', fullName: 'Visitor Member', label: 'Member' }
];

const SAMPLE_MEMBERS = [
  ['Visitor Member', 'Phase 1 Blk 1 Lot 1', 'Visitor Proxy'],
  ['Maria Santos', 'Phase 1 Blk 2 Lot 3', 'Juan Santos'],
  ['Pedro Reyes', 'Phase 1 Blk 4 Lot 7', null],
  ['Ana Cruz', 'Phase 2 Blk 1 Lot 5', null],
  ['Jose Garcia', 'Phase 2 Blk 3 Lot 2', 'Carmen Garcia'],
  ['Liza Mendoza', 'Phase 2 Blk 6 Lot 9', null],
  ['Carlo Bautista', 'Phase 3 Blk 2 Lot 4', null],
  ['Rosa Villanueva', 'Phase 3 Blk 5 Lot 1', null]
];

const ymd = (d) => d.toISOString().slice(0, 10);
const daysFromNow = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d; };

// Fills an empty demo database with the visitor accounts and sample data.
export function seedDemo() {
  if (User.count() > 0) return { seeded: false };
  const hash = hashPassword(DEMO_PASSWORD);
  const t = db.transaction(() => {
    // Sample settings: face check optional, so visitors can scan QR codes
    // without enrolling faces (they can still try face enrolment).
    Settings.setMany({ face_verification: 'optional' }, null);

    const members = SAMPLE_MEMBERS.map(([fullName, address, proxyName]) => {
      const m = Member.create({ fullName, address, proxyName, phone: '0917 000 0000' });
      qrService.generateForMember(m.id);
      return m;
    });

    const users = {};
    for (const a of DEMO_ACCOUNTS) {
      users[a.role] = User.create({
        username: a.username,
        passwordHash: hash,
        role: a.role,
        fullName: a.fullName,
        memberId: a.role === 'member' ? members[0].id : null,
        mustChangePassword: false
      });
    }

    // A past assembly (closed: attendance, late and absent penalties, one
    // proxy attendance), and an upcoming one.
    const past = Session.create({
      name: 'General Assembly (sample)', description: 'Sample past event', location: 'Clubhouse',
      scheduledStart: `${ymd(daysFromNow(-14))}T09:00`, timeInStart: '08:00', timeInEnd: '09:15',
      latePenaltyAmount: 50, absentPenaltyAmount: 150, createdBy: users.admin.id
    });
    Session.open(past.id);
    const arrivals = [
      [0, 'present', 'member'], [1, 'present', 'proxy'], [2, 'late', 'member'], [3, 'present', 'member'], [5, 'late', 'member']
    ];
    for (const [i, status, who] of arrivals) {
      const m = members[i];
      const record = Attendance.checkIn({
        sessionId: past.id, memberId: m.id, status, recordedBy: users.secretary.id,
        verification: { attendeeType: who, attendeeName: who === 'proxy' ? m.proxy_name : m.full_name, verifiedBy: 'qr' }
      });
      db.prepare('UPDATE attendance SET check_in_at = ? WHERE id = ?')
        .run(`${ymd(daysFromNow(-14))} ${status === 'late' ? '09:32' : '08:4' + i}:00`, record.id);
      penaltyEngine.chargeForAttendance(Attendance.findOne(past.id, m.id));
    }
    Session.close(past.id);
    penaltyEngine.chargeAbsenteesForSession(past.id);

    Session.create({
      name: 'Monthly Meeting (sample)', description: 'Sample upcoming event', location: 'Clubhouse',
      scheduledStart: `${ymd(daysFromNow(7))}T18:00`, timeInStart: '17:30', timeInEnd: '18:15',
      latePenaltyAmount: 50, absentPenaltyAmount: 150, createdBy: users.secretary.id
    });

    // One paid penalty, contributions.
    const late = db.prepare("SELECT id, amount FROM penalties WHERE reason = 'late' ORDER BY created_at LIMIT 1").get();
    if (late) Penalty.recordPayment(late.id, { amount: late.amount, method: 'gcash', referenceNo: 'SAMPLE-001', paidBy: users.treasurer.id });
    ContributionPurpose.create({ name: 'Monthly Dues (sample)', amount: 200, createdBy: users.treasurer.id });
    for (const m of members.slice(0, 4)) {
      Contribution.create({ memberId: m.id, amount: 200, expectedAmount: 200, method: 'cash', purpose: 'Monthly Dues (sample)', recordedBy: users.treasurer.id });
    }
  });
  t();

  // Sample chats (outside the transaction: the messenger manages its own).
  const me = (role) => User.findByUsername(DEMO_ACCOUNTS.find((a) => a.role === role).username);
  try {
    sendMessage('everyone', me('secretary'), { body: 'Welcome to the IVVHOA AttendTrack demo! 👋 This is sample data — feel free to explore. Everything resets automatically.' });
    sendMessage('everyone', me('member'), { body: 'Hello everyone! Testing the chat.' });
    sendDirect(me('treasurer'), me('member').id, { body: 'Hi! Your sample monthly dues are recorded. Thank you!' });
  } catch (err) {
    console.warn('[demo] sample chats skipped:', err.message);
  }
  return { seeded: true };
}

// Keeps the shared demo usable for every visitor: nobody can change the
// visitor passwords, manage accounts, connect a cloud database, restore
// backups or wipe all data. Everything else can be tried freely.
const BLOCKED = [
  [/^\/auth\/change-password$/, 'POST'],
  [/^\/users(\/|$)/, '*'],
  [/^\/sync(\/|$)/, '*'],
  [/^\/backup\/(import|import-database|run|restore)/, '*'],
  [/^\/members\/?$/, 'DELETE'],
  [/^\/sessions\/?$/, 'DELETE'],
  [/^\/password(\/|$)/, '*']
];

export function demoGuard(req, res, next) {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return next();
  const blocked = BLOCKED.some(([re, method]) => re.test(req.path) && (method === '*' || method === req.method));
  if (blocked) return res.status(403).json({ error: 'This is disabled in the visitor demo.', code: 'DEMO_DISABLED' });
  next();
}
