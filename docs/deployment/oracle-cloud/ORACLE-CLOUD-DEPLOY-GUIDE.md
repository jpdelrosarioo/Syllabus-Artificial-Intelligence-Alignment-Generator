# Oracle Cloud Always Free (Ubuntu VM) + Cloudflare Pages Deployment Guide

Free-forever production deployment guide for **Syllabus Management System**:
- **Frontend (`dist/`)** → **Cloudflare Pages** (`https://app.<your-domain>`)
- **Backend API (`server/`) + MariaDB + Caddy HTTPS** → **Oracle Cloud Always Free Ubuntu 24.04 ARM VM** (`https://api.<your-domain>`)

> Use the **same root domain** (`app.<your-domain>` and `api.<your-domain>`) so `SESSION_COOKIE_SAMESITE=lax` works reliably across Safari, Chrome, and Edge without third-party cookie restrictions.

---

## Part 1 — Create Your Free Oracle Cloud VM

1. Sign in to **Oracle Cloud Console** → **Compute → Instances → Create Instance**.
2. Choose:
   - **Image:** Ubuntu **24.04 Minimal** or **24.04** (aarch64 / ARM).
   - **Shape:** `VM.Standard.A1.Flex` (Always Free) — allocate **2 OCPUs, 12 GB RAM** (Always Free allows up to 4 OCPUs and 24 GB RAM total).
   - **Boot Volume:** **50 GB – 100 GB** (Always Free includes 200 GB block storage total).
   - **Networking:** Assign a **Public IPv4 address**.
   - **SSH Keys:** Download or paste your SSH public key.
3. **Open HTTP/HTTPS ports in Oracle Cloud VCN:**
   - Open your instance → click its **Subnet** → click the **Default Security List** → **Add Ingress Rules**:
     - Source CIDR `0.0.0.0/0`, IP Protocol `TCP`, Destination Port `80`
     - Source CIDR `0.0.0.0/0`, IP Protocol `TCP`, Destination Port `443`
4. Note the VM's **Public IPv4 address** and SSH in:
   ```bash
   ssh -i <your-key.pem> ubuntu@<OCI_PUBLIC_IP>
   ```

---

## Part 2 — Install Node 22, MariaDB, Caddy, and Firewall on Ubuntu

Run on the Ubuntu VM:

```bash
sudo apt-get update && sudo apt-get upgrade -y
sudo apt-get install -y curl git ca-certificates gnupg debian-keyring debian-archive-keyring apt-transport-https mariadb-server ufw

# 1. Open Ubuntu firewall + OCI iptables for SSH, HTTP, HTTPS
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 80 -j ACCEPT
sudo iptables -I INPUT 6 -m state --state NEW -p tcp --dport 443 -j ACCEPT
sudo apt-get install -y iptables-persistent
sudo netfilter-persistent save

# 2. Install Node.js 22 LTS (glibc)
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt-get install -y nodejs
node -v   # confirm v22.x

# 3. Install Caddy (automatic Let's Encrypt HTTPS)
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | sudo gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | sudo tee /etc/apt/sources.list.d/caddy-stable.list
sudo apt-get update && sudo apt-get install -y caddy

# 4. Create unprivileged service user & persistent data directories
sudo useradd --system --home /opt/syllabus-app --shell /usr/sbin/nologin syllabus
sudo mkdir -p /opt/syllabus-app /etc/syllabus-api /var/lib/syllabus-api/uploads /var/lib/syllabus-api/private /var/log/caddy
sudo chown -R syllabus:syllabus /opt/syllabus-app /var/lib/syllabus-api
sudo chmod 750 /var/lib/syllabus-api /var/lib/syllabus-api/uploads /var/lib/syllabus-api/private
```

---

## Part 3 — Clone Code & Provision MariaDB

```bash
# 1. Clone repository
sudo -u syllabus git clone https://github.com/jpdelrosarioo/Syllabus-Artificial-Intelligence-Alignment-Generator.git /opt/syllabus-app
cd /opt/syllabus-app/server
sudo -u syllabus npm ci --omit=dev

# 2. Apply MariaDB 64 MB packet limit + utf8mb4 + InnoDB config
sudo cp /opt/syllabus-app/docs/deployment/oracle-cloud/mariadb-syllabus.cnf /etc/mysql/mariadb.conf.d/99-syllabus.cnf
sudo systemctl enable --now mariadb
sudo systemctl restart mariadb
```

Create the database and **two separate accounts** (the server enforces least-privilege grants at startup via `server/lib/dbConfig.js` and refuses `root` or DDL privileges on the runtime account):

```bash
# Generate two strong unique passwords (save them in your password manager)
openssl rand -base64 24   # use for <APP_DB_PASS>
openssl rand -base64 24   # use for <MIGRATOR_DB_PASS>

sudo mariadb <<'SQL'
CREATE DATABASE IF NOT EXISTS syllabus_cms_plus
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- 1. Runtime app account (row reads/writes ONLY — required by server/lib/dbConfig.js)
CREATE USER IF NOT EXISTS 'syllabus_app'@'127.0.0.1' IDENTIFIED BY '<APP_DB_PASS>';
GRANT SELECT, INSERT, UPDATE, DELETE ON syllabus_cms_plus.* TO 'syllabus_app'@'127.0.0.1';

-- 2. Migration account (used ONLY when running init.js / migrate-*.js / create-admin.js)
CREATE USER IF NOT EXISTS 'syllabus_migrator'@'127.0.0.1' IDENTIFIED BY '<MIGRATOR_DB_PASS>';
GRANT ALL PRIVILEGES ON syllabus_cms_plus.* TO 'syllabus_migrator'@'127.0.0.1';

FLUSH PRIVILEGES;
SELECT @@global.max_allowed_packet, @@character_set_server, @@default_storage_engine;
SQL
```

Bootstrap schema + all migrations + your first real admin (no demo accounts are inserted when `NODE_ENV=production`):

```bash
cd /opt/syllabus-app/server
DB_HOST=127.0.0.1 DB_PORT=3306 DB_NAME=syllabus_cms_plus \
DB_USER=syllabus_migrator DB_PASS='<MIGRATOR_DB_PASS>' \
NODE_ENV=production \
bash ../docs/deployment/oracle-cloud/bootstrap-db.sh

# Create your first administrator (forced password change on first login)
CREATE_ADMIN_EMAIL='admin@<your-domain>' CREATE_ADMIN_PASSWORD='<TEMP_STRONG_PASS>' \
DB_HOST=127.0.0.1 DB_PORT=3306 DB_NAME=syllabus_cms_plus \
DB_USER=syllabus_migrator DB_PASS='<MIGRATOR_DB_PASS>' \
NODE_ENV=production node db/create-admin.js
```

---

## Part 4 — Configure Production Environment, Caddy, and `systemd`

1. Generate a fresh 64-char `SESSION_SECRET`:
   ```bash
   openssl rand -hex 32
   ```
2. Create `/etc/syllabus-api/production.env` (never commit this file or copy your local dev `.env`):
   ```bash
   sudo nano /etc/syllabus-api/production.env
   ```
   Use this baseline (all optional controls are documented in `docs/deployment/production.env.template`):
   ```dotenv
   NODE_ENV=production
   PORT=3001
   APP_URL=https://app.<your-domain>

   DB_HOST=127.0.0.1
   DB_PORT=3306
   DB_NAME=syllabus_cms_plus
   DB_USER=syllabus_app
   DB_PASS=<APP_DB_PASS>
   DB_SSL=off

   SESSION_SECRET=<64-hex-chars-from-openssl>
   SESSION_STORE=mysql
   SESSION_COOKIE_SECURE=true
   SESSION_COOKIE_SAMESITE=lax
   CORS_ALLOWED_ORIGINS=https://app.<your-domain>
   TRUST_PROXY=1

   UPLOAD_DIR=/var/lib/syllabus-api/uploads
   PRIVATE_DIR=/var/lib/syllabus-api/private

   # Optional: Google Sign-In (must match VITE_GOOGLE_CLIENT_ID in Cloudflare Pages)
   GOOGLE_CLIENT_ID=
   ALLOWED_EMAIL_DOMAIN=email.lcup.edu.ph

   # Optional: Fresh production SMTP relay (leave SMTP_HOST blank to disable outbound email)
   SMTP_HOST=
   SMTP_PORT=587
   SMTP_SECURE=false
   SMTP_USER=
   SMTP_PASS=
   MAIL_FROM=

   # AI Checker starts OFF until approved; enable with your production Anthropic key + hard cost cap:
   SYLLABUS_CHECK_AI_PROVIDER=
   SYLLABUS_CHECK_GENERATE=off
   # SYLLABUS_CHECK_AI_PROVIDER=anthropic
   # SYLLABUS_CHECK_REPLAN=official
   # SYLLABUS_CHECK_REPLAN_MAX_COST_USD=2
   # SYLLABUS_CHECK_REPLAN_MAX_REQUESTS=120
   # ANTHROPIC_API_KEY=<fresh-prod-key>
   # ANTHROPIC_MODEL=claude-sonnet-5-5
   # SYLLABUS_CHECK_ANTHROPIC_APPROVED_MODEL=claude-sonnet-5-5
   # SYLLABUS_CHECK_AI_GATE=advisory
   ```
3. Lock down permissions and run the read-only preflight validator:
   ```bash
   sudo chown root:syllabus /etc/syllabus-api/production.env
   sudo chmod 640 /etc/syllabus-api/production.env
   sudo -u syllabus node /opt/syllabus-app/scripts/credential-readiness.cjs --env-file /etc/syllabus-api/production.env
   ```
   *(Must exit `0` before starting the API.)*

4. Install and start the API service:
   ```bash
   sudo cp /opt/syllabus-app/docs/deployment/oracle-cloud/syllabus-api.service /etc/systemd/system/syllabus-api.service
   sudo systemctl daemon-reload
   sudo systemctl enable --now syllabus-api
   sudo journalctl -u syllabus-api -n 30 --no-pager
   ```
   Confirm the log shows:
   `HOST: CORS allows 1 origin(s) (configured); cookies Secure=true SameSite=lax; trust proxy 1.`

---

## Part 5 — Cloudflare DNS + Cloudflare Pages (Frontend)

### A. Cloudflare DNS for the API (`api.<your-domain>`)
1. In **Cloudflare Dashboard → DNS → Records**, add an **A** record:
   - **Name:** `api`
   - **IPv4 address:** `<OCI_PUBLIC_IP>`
   - **Proxy status:** **DNS only (grey cloud)** — *important: Cloudflare's orange-cloud proxy has a fixed 100s timeout (`HTTP 524`), which cuts off long AI checks and scanned PDF imports.*
2. On the Ubuntu VM, install the Caddyfile with your real `api.<your-domain>`:
   ```bash
   sudo sed 's/api.example.com/api.<your-domain>/g' /opt/syllabus-app/docs/deployment/oracle-cloud/Caddyfile | sudo tee /etc/caddy/Caddyfile >/dev/null
   sudo caddy validate --config /etc/caddy/Caddyfile
   sudo systemctl enable --now caddy
   sudo systemctl reload caddy
   ```
3. Verify HTTPS health from anywhere:
   ```bash
   curl -i https://api.<your-domain>/api/health
   # Expect: HTTP/2 200  {"status":"ok","database":"ok"}
   ```

### B. Cloudflare Pages for the Frontend (`app.<your-domain>`)
1. In **Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git**.
2. Select repository **`jpdelrosarioo/Syllabus-Artificial-Intelligence-Alignment-Generator`**, branch **`main`**.
3. Configure build settings:
   - **Framework preset:** Vite (or None)
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
4. Add **Environment variables (Production)**:
   - `NODE_VERSION` = `22`
   - `VITE_API_URL` = `https://api.<your-domain>/api`
   - `VITE_GOOGLE_CLIENT_ID` = `<your-google-client-id>` *(only if using Google Sign-In; also add `https://app.<your-domain>` to Google Cloud Console Authorized JavaScript Origins)*
5. Click **Save and Deploy**.
6. Under **Custom domains** in your Cloudflare Pages project, add `app.<your-domain>` (Cloudflare automatically creates the CNAME and TLS certificate).

*(If you test on `https://<project>.pages.dev` before attaching a custom domain, temporarily set `CORS_ALLOWED_ORIGINS=https://<project>.pages.dev` and `SESSION_COOKIE_SAMESITE=none` in `/etc/syllabus-api/production.env`, then switch back to `lax` once both `app.<your-domain>` and `api.<your-domain>` are on the same domain.)*

---

## Part 6 — Post-Deploy Smoke Test, Backups & Updates

1. **Automated smoke test** (from your laptop or VM):
   ```bash
   node scripts/smoke-test.cjs --api https://api.<your-domain> --origin https://app.<your-domain>
   ```
2. **Daily automated backups** (DB + `uploads` + `private`):
   ```bash
   sudo install -m 700 /opt/syllabus-app/docs/deployment/oracle-cloud/backup-syllabus.sh /usr/local/sbin/backup-syllabus.sh
   # Create /root/.my.cnf (chmod 600) with a backup MySQL user (SELECT, LOCK TABLES, SHOW VIEW, TRIGGER, EVENT)
   # Test once:
   sudo /usr/local/sbin/backup-syllabus.sh
   # Schedule at 02:30 UTC daily:
   echo '30 2 * * * root /usr/local/sbin/backup-syllabus.sh' | sudo tee /etc/cron.d/syllabus-backup
   ```
3. **Future updates (zero-drama redeploy):**
   - Frontend redeploys automatically on every `git push origin main` via Cloudflare Pages.
   - Backend updates on the VM:
     ```bash
     sudo /usr/local/sbin/backup-syllabus.sh
     cd /opt/syllabus-app && sudo -u syllabus git pull origin main
     cd /opt/syllabus-app/server && sudo -u syllabus npm ci --omit=dev
     # Run any newly added migration named in CHANGELOG.md with syllabus_migrator
     sudo systemctl restart syllabus-api
     sudo journalctl -u syllabus-api -n 30 --no-pager
     ```
