import { db } from './db.js';
import { Member } from './models/Member.js';
import { qrService } from '../services/qrService.js';
import bcrypt from 'bcryptjs';
import { v4 as uuid } from 'uuid';

const defaultAccounts = [
  { role: 'admin', email: 'admin@ivgva.local', password: 'ChangeMe123!' },
  { role: 'treasurer', email: 'treasurer@ivgva.local', password: 'Treasurer123!' },
  { role: 'secretary', email: 'secretary@ivgva.local', password: 'Secretary123!' }
];

// Idempotent: only inserts an account if no user with that role exists yet,
// so it is safe to call on every startup.
export function seedDefaultAccounts() {
  for (const account of defaultAccounts) {
    const existing = db.prepare('SELECT id FROM users WHERE role = ?').get(account.role);
    if (existing) continue;

    const id = uuid();  
    const passwordHash = bcrypt.hashSync(account.password, 10);
    db.prepare(`
      INSERT INTO users (id, email, password_hash, role, is_active)
      VALUES (?, ?, ?, ?, 1)
    `).run(id, account.email, passwordHash, account.role);

    console.log(`✓ Seeded default ${account.role}:`);
    console.log(`   email:    ${account.email}`);
    console.log(`   password: ${account.password}`);
    console.log('   (change this immediately after first login)');
  }
}

// Members transcribed from Attendance_Monthly_2023.docx.
// Idempotent: skips any full_name already in the members table, so it is
// safe to call on every startup alongside seedDefaultAccounts().
// Deleting this seed list afterwards has no effect on the database — rows
// stay until removed via Member.remove / Member.deleteAll
// (DELETE /members/:id and DELETE /members).
const MEMBER_SEED_ADDRESS = 'Zone 4-A, Isla Verde Village, Abuno, Iligan City';

// Transcribed as "Last, First Middle Suffix" exactly as written on the
// attendance sheet (spelling/diacritics preserved: ñ, é, hyphens, etc.).
const MEMBERS = [
  'Abistano, Elsie',
  'Alayacyac, Arnel L.',
  'Aleonar, Tissel T.',
  'Alivio, Armando',
  'Alivio, Gemma',
  'Alivio, Joseph',
  'Amorin, Jean',
  'Amorin, Lydia S.',
  'Ardiente, Miguel M. Jr.',
  'Ardiente, Ranillo M.',
  'Atil, Edgar',
  'Atillo, Crisanta',
  'Atis, Alexander',
  'Atwil, Arnulfo M.',
  'Bacuaha, Arlyn B.',
  'Baguioso, Elvie',
  'Balaba, Alma A.',
  'Balague, Mary',
  'Bariñan, Riosan C.',
  'Barulan, Evelyn',
  'Basal, Charlita',
  'Batuto, Gomercida',
  'Bayta, Marilyn',
  'Beja, Cherry E.',
  'Braga, Ruthy M.',
  'Cabaluna, Janet M.',
  'Cabañero, Arlene',
  'Cagol, Josefino',
  'Capalac, Alfie M.',
  'Capalac, Archie',
  'Capalac, Carlito',
  'Capalac, Carlos Q.',
  'Capalac, Dioscoro Q.',
  'Capalac, Franklin',
  'Capalac, Marlou',
  'Capangpangan, Prisela A.',
  'Cooper, Nacensina',
  'Cuyos, Lily C.',
  'Cuyos, Rowena',
  'Dago-oc, Michael',
  'Dela Peña, Juan Jr. D.',
  'Dela Peña, Juan M. Sr.',
  'Dela Peña, Rec. D.',
  'Dela Peña, Rey H.',
  'Deloyola, Cerdel R.',
  'Diaz, Buenafe',
  'Duallo, Kenneth',
  'Duga-duga, Almira',
  'Dumapias, Arnie',
  // Row 50 "Ejara, " — first name missing on the sheet, skipped. Add manually.
  'Empasis, Jocelyn H.',
  'Ermac, Sarah Mae A.',
  // Row 53 "Española, " — first name missing on the sheet, skipped. Add manually.
  'Famador, Gina',
  'Gadot, Ryan A.',
  'Gales, Jovita S.',
  'Gerenia, Jerome G.',
  'Gerenia, Joel',
  // Row 59 "Gerenia, " — first name missing on the sheet, skipped. Add manually.
  'Gerez, Ely Bai A.',
  'Gerez, Erlwin A.',
  'Hayag, Marlita',
  'Herandoy, Susan P.',
  // Row 64 "Icalina Marcia V." — no comma on the sheet; assumed "Icalina, Marcia V." Verify.
  'Icalina, Marcia V.',
  'Javier, Timoteo M.',
  'Jopia, Maricel',
  'Labador, Gracildo T.',
  'Lagsa, Rommel S.',
  'Largo, Joseph',
  'Lato, Venerando',
  'Librado, Richard',
  'Liguan, Edaliza D.',
  'Lumokso, Marilyn',
  'Mabalato, Arlyn',
  'Macapas, Elmer',
  'Macapas, Lucilla',
  'Macua, Nimfa B.',
  'Maghinay, Lucena',
  'Maglasang, Corazon',
  'Manginsay, Lorena',
  'Manquiquis, Danilo B.',
  'Manquiquis, Reden B.',
  'Matanog, Brenda F.',
  'Medel, Genelyn',
  'Minguito, Perlita',
  'Montecalvo, Francio',
  'Nerza, Emma',
  'Nillas, Emma',
  'Noval, Jessie',
  'Pañares, Raul',
  'Panggal, Araceli',
  'Patindol, Alima',
  'Perocho, Maxima C.',
  'Pesalver, Dawn Monico',
  'Petigulao, Tetchie',
  'Prandas, Angelita',
  'Quinio, Eleuterio',
  'Quinio, Mary Jane',
  'Quinio, Melenia',
  'Quinio, Narciso',
  'Rafe, Mercidita',
  'Ranao, Roberto',
  'Sabas, Elizabeth',
  'Sabasaje, Rex A.',
  'Salaan, Margarita',
  'Salahid, Marlyn',
  'Sayson, Ritchel',
  'Sellar, Rolando',
  'Sistoso, Pedro',
  'Socias, Helen',
  'Struble, Regie',
  'Taguran, Eda M.',
  'Taguran, Elpedio D.',
  'Terio, Ledoben Y.',
  'Ternura, Crisven',
  'Tingcang, Marites A.',
  'Villa, Amie',
  'Villamor, Amiel A.',
  'Villamor, Mary Grace',
  'Zalsos, Julieta',
  'Abistano, Marfa',
  'Ardinez, Isidro',
  'Canoy, Jonalyn',
  'Canoy, Jonathan',
  'Cañeda, Remedios',
  'Demonteverde, Ma. Fe',
  'Diaz, Ronald',
  'Esponga, Oliver',
  'Maghanoy, Remegio',
  'Patiño, Aileen',
  'Salaan, Edgar',
  'Salaan, Ric',
  'Terado, Consisa',
  'Tomarong, Vanessa',
  'Capalac, Fely', // Row 135 on the sheet was mistyped "Capalac. Fely" — corrected.
  // Rows 136 and 137 on the sheet have numbers but no names — nothing to seed.
];

export function seedMembers() {
  let created = 0;
  let skipped = 0;
  let qrGenerated = 0;
  let qrFailed = 0;

  const findByNameStmt = db.prepare('SELECT id FROM members WHERE full_name = ?');
  const findActiveQrStmt = db.prepare(
    'SELECT 1 FROM qr_codes WHERE member_id = ? AND is_active = 1'
  );

  function ensureQr(memberId, fullName) {
    if (findActiveQrStmt.get(memberId)) return;
    try {
      qrService.generateForMember(memberId);
      qrGenerated++;
    } catch (err) {
      qrFailed++;
      console.error(`Failed to generate QR for "${fullName}" (${memberId}):`, err?.message ?? err);
    }
  }

  for (const fullName of MEMBERS) {
    const existing = findByNameStmt.get(fullName);
    if (existing) {
      skipped++;
      // Backfill members seeded before QR generation was added,
      // or created without a QR.
      ensureQr(existing.id, fullName);
      continue;
    }
    const createdMember = Member.create({ fullName, address: MEMBER_SEED_ADDRESS });
    created++;
    ensureQr(createdMember.id, fullName);
  }

  console.log(`Seed complete: ${created} member(s) created, ${skipped} already existed and were skipped.`);
  console.log(`QR codes generated: ${qrGenerated}${qrFailed ? `, failed: ${qrFailed}` : ''}.`);
  console.log(`Total in list: ${MEMBERS.length}. Incomplete rows skipped from the source sheet: Ejara, Española, Gerenia (row 59) — add these manually once you have their first names.`);
  return { created, skipped, qrGenerated, qrFailed, total: MEMBERS.length };
}
