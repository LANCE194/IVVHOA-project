import { faker } from '@faker-js/faker';
import bcrypt from 'bcryptjs';
import { db, runMigrations } from '../database/db.js';
import { User } from '../database/models/User.js';
import { qrService } from '../services/qrService.js';
import { penaltyConfig } from '../config/penalty.config.js';

const MEMBER_COUNT = 100;

runMigrations();

function formatDateTime(date) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

function pastTimestamp(daysAgoMax) {
  const date = new Date(Date.now() - faker.number.int({ min: 0, max: daysAgoMax }) * 86400000);
  return formatDateTime(date);
}

function dateOffset(days) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date;
}

// Filipino/barangay-flavored data. The installed @faker-js/faker has no
// 'fil' locale, so member names, addresses, and phone numbers are
// generated locally to match a Philippine homeowners association roster.
const FILIPINO_FIRST_NAMES = [
  'Juan', 'Jose', 'Pedro', 'Miguel', 'Antonio', 'Ramon', 'Carlos', 'Eduardo',
  'Ricardo', 'Roberto', 'Fernando', 'Andres', 'Rafael', 'Danilo', 'Rodrigo',
  'Ernesto', 'Alfredo', 'Cesar', 'Marco', 'Paolo', 'Maria', 'Ana', 'Josefa',
  'Carmen', 'Rosa', 'Luz', 'Gloria', 'Teresita', 'Lourdes', 'Corazon',
  'Elena', 'Cristina', 'Marites', 'Jocelyn', 'Rowena', 'Grace', 'Karen',
  'Michelle', 'Jennifer', 'Angelica', 'Kathleen', 'Trisha',
];

const FILIPINO_LAST_NAMES = [
  'Dela Cruz', 'Santos', 'Reyes', 'Cruz', 'Bautista', 'Ocampo', 'Garcia',
  'Mendoza', 'Torres', 'Tomas', 'Castillo', 'Flores', 'Villanueva', 'Ramos',
  'Rivera', 'Aquino', 'Navarro', 'Salazar', 'Mercado', 'Aguilar', 'Castro',
  'Del Rosario', 'Gonzales', 'Fernandez', 'Lopez', 'Perez', 'Ramirez',
  'Santiago', 'Diaz', 'Pascual', 'Dizon', 'Manalo', 'Velasco', 'Soriano',
  'De Guzman', 'Lim', 'Tan', 'Uy', 'Chua', 'Villamor', 'Bacani', 'Domingo',
];

const BARANGAY_STREETS = [
  'Rizal St.', 'Mabini St.', 'Bonifacio St.', 'Luna St.', 'Magsaysay St.',
  'Quezon St.', 'Sampaguita St.', 'Gumamela St.', 'Ilang-Ilang St.',
  'Narra St.', 'Acacia St.', 'Molave St.', 'Santol St.', 'Mango St.',
  'Jacaranda St.', 'Kamagong St.',
];

// Real Globe/Smart/DITO/TNT mobile prefixes (without the leading 0).
const PH_MOBILE_PREFIXES = [
  '917', '918', '919', '920', '921', '922', '923', '925', '926', '927',
  '928', '939', '945', '947', '948', '949', '950', '956', '966', '975',
  '977', '985', '995', '997', '998', '999',
];

const EMAIL_DOMAINS = ['gmail.com', 'yahoo.com', 'hotmail.com', 'outlook.com'];

function filipinoFullName() {
  return `${faker.helpers.arrayElement(FILIPINO_FIRST_NAMES)} ${faker.helpers.arrayElement(FILIPINO_LAST_NAMES)}`;
}

function barangayAddress() {
  const street = faker.helpers.arrayElement(BARANGAY_STREETS);
  const purok = faker.number.int({ min: 1, max: 7 });
  if (faker.number.float() < 0.5) {
    return `Blk ${faker.number.int({ min: 1, max: 12 })} Lot ${faker.number.int({ min: 1, max: 24 })}, ${street}, Purok ${purok}`;
  }
  return `${faker.number.int({ min: 1, max: 250 })} ${street}, Purok ${purok}`;
}

function phMobileNumber() {
  const prefix = faker.helpers.arrayElement(PH_MOBILE_PREFIXES);
  const line = String(faker.number.int({ min: 0, max: 9999999 })).padStart(7, '0');
  return `09${prefix} ${line.slice(0, 3)} ${line.slice(3)}`;
}

function filipinoEmail(fullName) {
  const slug = fullName.toLowerCase().replace(/[^a-z]/g, '');
  return `${slug}${faker.number.int({ min: 1, max: 99 })}@${faker.helpers.arrayElement(EMAIL_DOMAINS)}`;
}

db.prepare('PRAGMA foreign_keys = OFF').run();

db.prepare('DELETE FROM penalties').run();
db.prepare('DELETE FROM attendance').run();
db.prepare('DELETE FROM sessions').run();
db.prepare('DELETE FROM archives').run();
db.prepare('DELETE FROM password_resets').run();
db.prepare('DELETE FROM audit_log').run();
db.prepare('DELETE FROM qr_codes').run();
db.prepare('DELETE FROM contributions').run();
db.prepare('DELETE FROM contribution_purposes').run();
db.prepare('DELETE FROM members').run();
db.prepare('DELETE FROM users').run();
db.prepare('PRAGMA foreign_keys = ON').run();
console.log('Cleared existing seed data');

const adminUser = User.create({
  email: 'admin@ivgva.local',
  passwordHash: bcrypt.hashSync('ChangeMe123!', 10),
  role: 'admin',
});

const secretaryUser = User.create({
  email: 'secretary@ivgva.local',
  passwordHash: bcrypt.hashSync('Secretary123!', 10),
  role: 'secretary',
});

const treasurerUser = User.create({
  email: 'treasurer@ivgva.local',
  passwordHash: bcrypt.hashSync('Treasurer123!', 10),
  role: 'treasurer',
});

const seedUsers = [adminUser, secretaryUser, treasurerUser];
console.log(`Seeded ${seedUsers.length} users`);

const insertMember = db.prepare(`
  INSERT INTO members (id, full_name, address, phone, email, household_id, status)
  VALUES (?, ?, ?, ?, ?, ?, ?)
`);

const created = [];
for (let i = 0; i < MEMBER_COUNT; i += 1) {
  const id = faker.string.uuid();
  const fullName = filipinoFullName();
  const address = barangayAddress();
  const phone = phMobileNumber();
  const email = filipinoEmail(fullName);
  const householdId = faker.string.uuid();
  const status = faker.helpers.arrayElement(['active', 'active', 'active', 'inactive']);

  insertMember.run(id, fullName, address, phone, email, householdId, status);
  qrService.generateForMember(id);
  created.push({ id, fullName, status });
}

console.log(`Seeded ${created.length} members with QR codes`);
console.log('Sample:');
for (const member of created.slice(0, 5)) {
  console.log(`   ${member.fullName} (${member.status})`);
}

const activeMembers = created.filter((m) => m.status === 'active');

const SESSION_TITLES = [
  'Barangay Assembly',
  'Monthly Clean-up Drive',
  'Barangay Federation Meeting',
  'Purok Leaders Summit',
  'Senior Citizens Gathering',
  'General Homeowners Assembly',
];

const SESSION_LOCATIONS = [
  'Barangay Hall',
  'Covered Court',
  'Community Chapel',
  'Multipurpose Center',
  'Open Grounds',
];

const LATE_AMOUNTS = [penaltyConfig.lateAmount, 25, 30, 50, 75];
const ABSENT_AMOUNTS = [penaltyConfig.absentAmount, 100, 150, 200, 300];

const insertSession = db.prepare(`
  INSERT INTO sessions (
    id, name, description, scheduled_start, time_in_start, time_in_end, time_out_start, time_out_end,
    status, opened_at, closed_at, created_by, late_penalty_amount, absent_penalty_amount, location
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`);

const sessions = [];
const closedSessions = [];
const upcomingSessions = [];

for (let i = 0; i < SESSION_TITLES.length; i += 1) {
  const title = SESSION_TITLES[i];
  const isUpcoming = i >= 7;
  const startDate = isUpcoming
    ? dateOffset(faker.number.int({ min: 1, max: 21 }))
    : dateOffset(-faker.number.int({ min: 1, max: 56 }));
  const endDate = new Date(startDate.getTime() + 2 * 60 * 60 * 1000);
  const formattedStart = formatDateTime(startDate);
  const formattedEnd = formatDateTime(endDate);
  const openedAt = formatDateTime(new Date(startDate.getTime() - 15 * 60 * 1000));
  const closedAt = isUpcoming ? null : formatDateTime(new Date(endDate.getTime() + 30 * 60 * 1000));
  const sessionStatus = isUpcoming ? 'pending' : 'closed';
  const lateAmount = faker.helpers.arrayElement(LATE_AMOUNTS);
  const absentAmount = faker.helpers.arrayElement(ABSENT_AMOUNTS);

  const id = faker.string.uuid();
  insertSession.run(
    id, title, `Weekly ${title.toLowerCase()} session`,
    formattedStart, '08:00', '09:00', '12:00', '13:00',
    sessionStatus, openedAt, closedAt,
    adminUser.id, lateAmount, absentAmount,
    faker.helpers.arrayElement(SESSION_LOCATIONS)
  );
  const session = { id, title, startDate, endDate, status: sessionStatus, lateAmount, absentAmount };
  sessions.push(session);
  if (isUpcoming) {
    upcomingSessions.push(session);
  } else {
    closedSessions.push(session);
  }
}

console.log(`Seeded ${sessions.length} sessions (${closedSessions.length} closed, ${upcomingSessions.length} upcoming)`);

const insertAttendance = db.prepare(`
  INSERT INTO attendance (id, session_id, member_id, check_in_at, check_out_at, status, recorded_by)
  VALUES (?, ?, ?, ?, ?, ?, ?)
`);

const attendanceRecords = [];

for (const session of closedSessions) {
  const attendeeCount = Math.floor(activeMembers.length * faker.number.float({ min: 0.55, max: 0.75 }));
  const attendees = faker.helpers.arrayElements(activeMembers, attendeeCount);
  for (const member of attendees) {
    const status = faker.helpers.arrayElement(['present', 'present', 'present', 'present', 'late', 'late', 'absent']);
    let checkInAt = null;
    let checkOutAt = null;
    if (status !== 'absent') {
      const checkInTime = new Date(session.startDate.getTime() + faker.number.int({ min: 0, max: 20 }) * 60 * 1000);
      checkInAt = formatDateTime(checkInTime);
      checkOutAt = formatDateTime(new Date(checkInTime.getTime() + faker.number.int({ min: 30, max: 120 }) * 60 * 1000));
    }
    const recordedBy = faker.helpers.arrayElement(seedUsers).id;
    const id = faker.string.uuid();
    insertAttendance.run(id, session.id, member.id, checkInAt, checkOutAt, status, recordedBy);
    attendanceRecords.push({ id, sessionId: session.id, memberId: member.id, status });
  }
}

console.log(`Seeded ${attendanceRecords.length} attendance records`);

const insertPenalty = db.prepare(`
  INSERT INTO penalties (
    id, member_id, session_id, attendance_id, reason, amount, expected_amount, method,
    waived_by, waived_reason, archived, created_at, updated_at
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`);

const PAYMENT_METHODS = ['cash', 'gcash', 'bank_transfer', 'check', 'other'];
const closedSessionIds = closedSessions.map((s) => s.id);
const penalties = [];

for (const member of created) {
  const memberLateAbsent = attendanceRecords.filter(
    (a) => a.memberId === member.id && (a.status === 'late' || a.status === 'absent')
  );
  const count = faker.number.int({ min: 0, max: 3 });
  for (let i = 0; i < count; i += 1) {
    const createdAt = pastTimestamp(60);
    const archived = faker.helpers.arrayElement([0, 0, 0, 0, 0, 0, 0, 0, 0, 1]);
    let attendanceId = null;
    let sessionId = null;
    let reason;
    let amount;

    if (memberLateAbsent.length > 0 && faker.number.float() < 0.6) {
      const record = faker.helpers.arrayElement(memberLateAbsent);
      attendanceId = record.id;
      sessionId = record.sessionId;
      reason = record.status;
      const session = sessions.find((s) => s.id === sessionId);
      amount = record.status === 'late'
        ? (session ? session.lateAmount : penaltyConfig.lateAmount)
        : (session ? session.absentAmount : penaltyConfig.absentAmount);
    } else {
      reason = 'manual';
      amount = faker.number.int({ min: 25, max: 300 });
      sessionId = faker.helpers.arrayElement([null, null, null, faker.helpers.arrayElement(closedSessionIds)]);
    }

    const expectedAmount = amount;
    const method = faker.helpers.arrayElement(PAYMENT_METHODS);

    let waivedBy = null;
    let waivedReason = null;
    if (faker.number.float() > 0.9) {
      waivedBy = faker.helpers.arrayElement(seedUsers).id;
      waivedReason = faker.lorem.sentence();
    }

    const id = faker.string.uuid();
    insertPenalty.run(
      id, member.id, sessionId, attendanceId, reason, amount, expectedAmount, method,
      waivedBy, waivedReason, archived, createdAt, createdAt
    );
    penalties.push({ id, memberId: member.id, amount });
  }
}

console.log(`Seeded ${penalties.length} penalties`);

// --- Contribution purposes + member contributions ---
const CONTRIBUTION_PURPOSES = [
  { name: 'General Fund', amount: 100, description: 'General homeowners association operating fund' },
  { name: 'Security Guard Fund', amount: 50, description: 'Monthly share for the subdivision security guard' },
  { name: 'Chapel Renovation', amount: 500, description: 'Community chapel repair and renovation project' },
  { name: 'Christmas Party', amount: 200, description: 'Annual community Christmas party fund' },
  { name: 'Sports Fest', amount: 150, description: 'Yearly inter-purok sports fest fund' },
  { name: 'Street Lighting Project', amount: 250, description: 'Solar street light installation project' },
  { name: 'Clean-up Drive Supplies', amount: 75, description: 'Supplies for the monthly clean-up drive' },
  { name: 'Youth Development Fund', amount: 100, description: 'Youth programs and activities fund' },
  { name: 'Disaster Relief Fund', amount: 300, description: 'Emergency and disaster relief reserve' },
  { name: 'Fiesta Celebration', amount: 250, description: 'Annual barangay fiesta celebration fund' },
];

const insertPurpose = db.prepare(`
  INSERT INTO contribution_purposes (id, name, amount, description, created_by, archived)
  VALUES (?, ?, ?, ?, ?, 0)
`);

const purposes = CONTRIBUTION_PURPOSES.map((purpose) => {
  const id = faker.string.uuid();
  insertPurpose.run(id, purpose.name, purpose.amount, purpose.description, adminUser.id);
  return { id, ...purpose };
});

console.log(`Seeded ${purposes.length} contribution purposes`);

const insertContribution = db.prepare(`
  INSERT INTO contributions (
    id, member_id, amount, expected_amount, method, reference_no, purpose, notes, recorded_by,
    created_at, voided, void_reason, voided_by, voided_at
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`);

let contributionCount = 0;
for (const member of created) {
  const contributes = faker.number.float() < 0.68;
  const count = contributes ? faker.number.int({ min: 1, max: 4 }) : 0;
  for (let i = 0; i < count; i += 1) {
    const purpose = faker.helpers.arrayElement(purposes);
    const roll = faker.number.float();
    let amount;
    if (roll < 0.75) {
      amount = purpose.amount;
    } else if (roll < 0.9) {
      amount = purpose.amount * faker.number.int({ min: 2, max: 4 });
    } else {
      amount = Math.max(1, Math.round(purpose.amount * faker.number.float({ min: 0.2, max: 0.8 })));
    }
    const method = faker.helpers.arrayElement(PAYMENT_METHODS);
    const referenceNo = method === 'cash'
      ? null
      : faker.string.alphanumeric({ length: 10 }).toUpperCase();
    const voided = faker.number.float() < 0.05;

    insertContribution.run(
      faker.string.uuid(),
      member.id,
      amount,
      purpose.amount,
      method,
      referenceNo,
      purpose.name,
      faker.number.float() < 0.15 ? faker.lorem.sentence() : null,
      faker.helpers.arrayElement(seedUsers).id,
      pastTimestamp(90),
      voided ? 1 : 0,
      voided ? faker.lorem.sentence() : null,
      voided ? faker.helpers.arrayElement(seedUsers).id : null,
      voided ? pastTimestamp(30) : null
    );
    contributionCount += 1;
  }
}

console.log(`Seeded ${contributionCount} contributions`);

console.log('\n=== Seed Summary ===');
console.log(`  Users:        ${seedUsers.length}`);
console.log(`  Members:      ${created.length}`);
console.log(`  Sessions:     ${sessions.length}`);
console.log(`  Attendance:   ${attendanceRecords.length}`);
console.log(`  Penalties:    ${penalties.length}`);
console.log(`  Purposes:     ${purposes.length}`);
console.log(`  Contributions: ${
  
}`);
