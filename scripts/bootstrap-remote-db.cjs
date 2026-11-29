'use strict';
// Cross-platform production/staging database bootstrapper (Windows, macOS, Linux).
// Runs server/db/init.js (NODE_ENV=production -> skips demo accounts) followed by every
// migrate-* script in server/package.json order, using DB_* variables from the environment.
//
// Usage (PowerShell):
//   $env:NODE_ENV='production'; $env:DB_HOST='<host>'; $env:DB_PORT='4000'; $env:DB_NAME='syllabus_cms_plus'
//   $env:DB_USER='<admin-user>'; $env:DB_PASS='<admin-pass>'; $env:DB_SSL='required'
//   node scripts/bootstrap-remote-db.cjs

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const SERVER = path.join(ROOT, 'server');
const EXPECTED_NONZERO = new Set(['migrate-program-outcome-sources']);

const required = ['DB_HOST', 'DB_NAME', 'DB_USER', 'DB_PASS'];
const missing = required.filter((k) => !String(process.env[k] || '').trim());
if (missing.length) {
  console.error('Missing required environment variable(s): ' + missing.join(', '));
  process.exit(1);
}

const nodeEnv = String(process.env.NODE_ENV || 'production').trim();
if (!['staging', 'production'].includes(nodeEnv)) {
  console.error('Refusing to run with NODE_ENV=' + nodeEnv + '. Set NODE_ENV=production or NODE_ENV=staging.');
  process.exit(1);
}

const env = { ...process.env, NODE_ENV: nodeEnv };
const runScript = (relFile) => spawnSync(process.execPath, [path.join(SERVER, 'db', relFile)], {
  cwd: SERVER,
  env,
  stdio: 'inherit',
});

console.log(`==> Bootstrapping ${env.DB_NAME} on ${env.DB_HOST}:${env.DB_PORT || 3306} (NODE_ENV=${nodeEnv}, DB_SSL=${env.DB_SSL || 'off'})`);
console.log('==> Running server/db/init.js (demo seed accounts skipped)');
const initRes = runScript('init.js');
if (initRes.status !== 0) {
  console.error('init.js failed with exit code ' + initRes.status);
  process.exit(initRes.status || 1);
}

const pkg = JSON.parse(fs.readFileSync(path.join(SERVER, 'package.json'), 'utf8'));
const migrations = Object.keys(pkg.scripts).filter((k) => k.startsWith('migrate-'));
console.log(`==> Running ${migrations.length} migrations in server/package.json order`);

for (const name of migrations) {
  console.log(`  -> ${name}`);
  const r = runScript(`${name}.js`);
  if (r.status !== 0) {
    if (EXPECTED_NONZERO.has(name)) {
      console.log(`     (expected on a brand-new empty database; continuing)`);
    } else {
      console.error(`${name} failed with exit code ${r.status}`);
      process.exit(r.status || 1);
    }
  }
}

console.log('==> Database bootstrap finished cleanly.');
console.log('Next: create your first administrator account:');
console.log('  $env:CREATE_ADMIN_EMAIL="admin@email.lcup.edu.ph"; $env:CREATE_ADMIN_PASSWORD="<temp-password>"; node server/db/create-admin.js');
