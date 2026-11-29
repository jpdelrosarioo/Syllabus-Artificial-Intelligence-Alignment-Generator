#!/usr/bin/env bash
# Bootstraps a fresh production/staging MariaDB database from the repository (no demo accounts).
# Run inside /opt/syllabus-app/server with the migration account in the environment:
#   DB_HOST=127.0.0.1 DB_PORT=3306 DB_NAME=syllabus_cms_plus \
#   DB_USER=syllabus_migrator DB_PASS='<migrator-pass>' \
#   NODE_ENV=production bash ../docs/deployment/oracle-cloud/bootstrap-db.sh

set -euo pipefail

: "${DB_HOST:?Set DB_HOST (e.g. 127.0.0.1)}"
: "${DB_NAME:?Set DB_NAME (e.g. syllabus_cms_plus)}"
: "${DB_USER:?Set DB_USER (e.g. syllabus_migrator)}"
: "${DB_PASS:?Set DB_PASS}"
export NODE_ENV="${NODE_ENV:-production}"

if [[ ! -f "package.json" || ! -f "db/init.js" ]]; then
  echo "Run this script from the server/ directory (e.g. cd /opt/syllabus-app/server)." >&2
  exit 1
fi

echo "==> Running db/init.js (NODE_ENV=${NODE_ENV}; demo seed accounts are skipped)"
node db/init.js

echo "==> Running all migrate-* scripts in server/package.json order"
SCRIPTS="$(node -e "const p = require('./package.json'); console.log(Object.keys(p.scripts).filter(k => k.startsWith('migrate-')).join('\n'));")"

while IFS= read -r script; do
  [[ -z "${script}" ]] && continue
  echo "  -> npm run ${script}"
  if [[ "${script}" == "migrate-program-outcome-sources" ]]; then
    # Expected to exit 1 with "program not found" on a brand-new empty database.
    npm run "${script}" || echo "     (note: expected on an empty database)"
  else
    npm run "${script}"
  fi
done <<< "${SCRIPTS}"

echo "==> Database bootstrap complete."
echo "Next: create your first administrator account:"
echo "  CREATE_ADMIN_EMAIL='admin@your-domain' CREATE_ADMIN_PASSWORD='<temp-password>' \\"
echo "  DB_HOST='${DB_HOST}' DB_NAME='${DB_NAME}' DB_USER='${DB_USER}' DB_PASS='<migrator-pass>' \\"
echo "  node db/create-admin.js"
