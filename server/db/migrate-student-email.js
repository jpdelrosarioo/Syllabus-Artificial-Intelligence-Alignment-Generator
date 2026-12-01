// Adds recovery_email (institutional @email.lcup.edu.ph) to student_profiles so students can
// verify email ownership at registration, sign in with either their student ID or email, and
// reset forgotten passwords via email while remaining strictly in the 'student' role.
// Safe to run repeatedly. Use --dry-run to only report.
require('dotenv').config();
const mysql = require('mysql2/promise');

const DRY = process.argv.includes('--dry-run');

async function migrate() {
  const conn = await mysql.createConnection(require('../lib/dbConfig').resolveConnectionConfig());
  const db = process.env.DB_NAME;
  const say = (m) => console.log((DRY ? '[dry run] ' : '') + m);

  const [[table]] = await conn.query(
    "SELECT 1 AS ok FROM information_schema.TABLES WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'student_profiles'",
    [db]
  );
  if (!table) throw new Error('table student_profiles is missing. Run migrate-students first.');

  const [[col]] = await conn.query(
    "SELECT 1 AS ok FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'student_profiles' AND COLUMN_NAME = 'recovery_email'",
    [db]
  );
  if (col) {
    say('student_profiles.recovery_email: already exists');
  } else {
    if (!DRY) {
      await conn.query('ALTER TABLE student_profiles ADD COLUMN recovery_email VARCHAR(255) NULL AFTER student_id');
      await conn.query('ALTER TABLE student_profiles ADD UNIQUE INDEX uq_student_profiles_recovery_email (recovery_email)');
    }
    say('student_profiles.recovery_email: added (NULL UNIQUE)');
  }

  await conn.end();
  console.log(DRY ? 'Dry run complete. Nothing was changed.' : 'Migration complete.');
}

migrate().catch((err) => {
  console.error('Migration failed:', err.message);
  process.exit(1);
});
