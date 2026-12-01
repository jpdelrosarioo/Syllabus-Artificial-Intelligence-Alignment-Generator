// Adds TOTP two-factor authentication columns to users (TiDB & MySQL compatible).
// Safe to run repeatedly. Use --dry-run to only report.
require('dotenv').config();
const mysql = require('mysql2/promise');

const DRY = process.argv.includes('--dry-run');

const COLUMNS = [
  ['totp_secret', 'ALTER TABLE users ADD COLUMN totp_secret VARCHAR(255) NULL'],
  ['totp_enabled_at', 'ALTER TABLE users ADD COLUMN totp_enabled_at TIMESTAMP NULL'],
  ['totp_backup_codes', 'ALTER TABLE users ADD COLUMN totp_backup_codes TEXT NULL'],
];

async function migrate() {
  const conn = await mysql.createConnection(require('../lib/dbConfig').resolveConnectionConfig());
  const db = process.env.DB_NAME;
  const say = (m) => console.log((DRY ? '[dry run] ' : '') + m);

  for (const [name, ddl] of COLUMNS) {
    const [[col]] = await conn.query(
      "SELECT 1 AS ok FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'users' AND COLUMN_NAME = ?",
      [db, name]
    );
    if (col) {
      say(`users.${name}: already exists`);
    } else {
      if (!DRY) await conn.query(ddl);
      say(`users.${name}: added`);
    }
  }

  await conn.end();
  console.log(DRY ? 'Dry run complete. Nothing was changed.' : 'Migration complete.');
}

migrate().catch((err) => {
  console.error('Migration failed:', err.message);
  process.exit(1);
});
