#!/usr/bin/env bash
# Daily backup of MariaDB + persistent UPLOAD_DIR and PRIVATE_DIR (7-day local retention).
# Install:
#   sudo install -m 700 backup-syllabus.sh /usr/local/sbin/backup-syllabus.sh
#   (Optional cron at 02:30 daily): 30 2 * * * root /usr/local/sbin/backup-syllabus.sh
# Requires /root/.my.cnf with [client] user/password for a read-only backup account (chmod 600).

set -euo pipefail

BACKUP_ROOT="/var/backups/syllabus-api"
DATA_ROOT="/var/lib/syllabus-api"
DB_NAME="${DB_NAME:-syllabus_cms_plus}"
STAMP="$(date -u +%Y%m%d-%H%M%SZ)"
DEST="${BACKUP_ROOT}/${STAMP}"

umask 077
mkdir -p "${DEST}"

# 1. Consistent InnoDB database dump
mysqldump --single-transaction --routines --triggers --quick "${DB_NAME}" | gzip -9 > "${DEST}/${DB_NAME}.sql.gz"

# 2. Persistent uploads (syllabus PDFs) and private files (avatars, COR photos, e-signatures, custom templates)
tar -czf "${DEST}/files.tar.gz" -C "${DATA_ROOT}" uploads private

# 3. Verify archives are non-empty and readable
gzip -t "${DEST}/${DB_NAME}.sql.gz"
tar -tzf "${DEST}/files.tar.gz" >/dev/null

# 4. Prune backups older than 7 days
find "${BACKUP_ROOT}" -mindepth 1 -maxdepth 1 -type d -mtime +7 -exec rm -rf {} +

echo "[backup-syllabus] OK: ${DEST}"
