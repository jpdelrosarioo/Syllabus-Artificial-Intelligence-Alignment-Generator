# Railway (Backend + Volume) + TiDB Cloud Starter (MySQL) + Cloudflare Pages Deployment Guide

Free, **no-credit-card** deployment guide that works smoothly from the Philippines:
- **Frontend (`dist/`)** → **Cloudflare Pages** (free forever)
- **Backend API (`server/` + `/data` persistent Volume)** → **Railway** (\$5 30-day trial → \$1/month ongoing free credit; auto-builds from root `Dockerfile` + `railway.json`)
- **Database (MySQL)** → **TiDB Cloud Starter** (25 GiB free forever, Singapore region, public TLS CA so `DB_SSL=required` works with zero certificate errors, and saves your Railway credits)

---

## Step 1 — Create Free MySQL Database on TiDB Cloud Starter

1. Sign up free (no credit card) at **https://tidbcloud.com**.
2. Click **Create Cluster** → choose **Starter (Free)** → Region: **Singapore (`ap-southeast-1`)** → **Create**.
3. Click **Connect** → click **Generate Password** and copy:
   - **Host** (e.g. `gateway01.ap-southeast-1.prod.aws.tidbcloud.com`)
   - **Port** (`4000`)
   - **Admin Username** (e.g. `2abc123.root`)
   - **Admin Password**
4. Open **SQL Editor** inside your TiDB Cloud cluster and run this (replace `<PREFIX>` with your cluster username prefix before `.root`, e.g. `2abc123`, and pick a strong `<APP_DB_PASS>`):
   ```sql
   CREATE DATABASE IF NOT EXISTS syllabus_cms_plus
     CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

   -- Least-privilege runtime account (required by server/lib/dbConfig.js in production)
   CREATE USER IF NOT EXISTS '<PREFIX>.syllabus_app'@'%' IDENTIFIED BY '<APP_DB_PASS>';
   GRANT SELECT, INSERT, UPDATE, DELETE ON syllabus_cms_plus.* TO '<PREFIX>.syllabus_app'@'%';
   FLUSH PRIVILEGES;
   ```
   *(Your TiDB admin account `<PREFIX>.root` will only be used once in Step 2 to create tables & migrations — Railway will run with `<PREFIX>.syllabus_app`.)*

---

## Step 2 — Bootstrap Tables & First Admin (From Your Windows PC)

Open **PowerShell** in your project folder and run (paste your TiDB **admin** credentials from Step 1):

```powershell
$env:NODE_ENV = "production"
$env:DB_HOST = "<your-tidb-host>"
$env:DB_PORT = "4000"
$env:DB_NAME = "syllabus_cms_plus"
$env:DB_USER = "<PREFIX>.root"
$env:DB_PASS = "<your-tidb-admin-password>"
$env:DB_SSL  = "required"

# 1. Create all tables and run all migrations (no demo accounts inserted)
node scripts/bootstrap-remote-db.cjs

# 2. Create your first real administrator account (forces password change on first sign-in)
$env:CREATE_ADMIN_EMAIL = "your.admin@email.lcup.edu.ph"
$env:CREATE_ADMIN_PASSWORD = "<choose-temp-password-min-12-chars>"
node server/db/create-admin.js
```

Generate a fresh 64-character `SESSION_SECRET` right now (save it for Step 3):
```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

---

## Step 3 — Deploy Backend on Railway

1. Sign up free with GitHub at **https://railway.com** (no credit card required).
2. Click **New Project → Deploy from GitHub Repo** → select **`jpdelrosarioo/Syllabus-Artificial-Intelligence-Alignment-Generator`**.
   - Railway automatically detects [Dockerfile](../../../Dockerfile) and [railway.json](../../../railway.json).
3. **Add Persistent Storage (Volume)** so uploaded syllabus PDFs, avatars, e-signatures, and custom templates survive redeploys:
   - Open your Railway service → **Volumes** (or press `Ctrl+K` → *Add Volume*) → set **Mount Path** to **`/data`**.
4. **Generate a Public HTTPS URL:**
   - Open **Settings → Networking → Public Networking → Generate Domain**.
   - Copy the domain, e.g. `https://syllabus-api-production.up.railway.app`.
5. **Add Environment Variables** (open **Variables → RAW Editor** and paste, replacing `<...>` values):
   ```dotenv
   NODE_ENV=production
   PORT=3001
   APP_URL=https://<your-cloudflare-pages-url>

   DB_HOST=<your-tidb-host>
   DB_PORT=4000
   DB_NAME=syllabus_cms_plus
   DB_USER=<PREFIX>.syllabus_app
   DB_PASS=<APP_DB_PASS>
   DB_SSL=required

   SESSION_SECRET=<64-hex-chars-from-step-2>
   SESSION_STORE=mysql
   SESSION_COOKIE_SECURE=true
   SESSION_COOKIE_SAMESITE=none
   CORS_ALLOWED_ORIGINS=https://<your-cloudflare-pages-url>
   TRUST_PROXY=1

   UPLOAD_DIR=/data/uploads
   PRIVATE_DIR=/data/private

   ALLOWED_EMAIL_DOMAIN=email.lcup.edu.ph
   SYLLABUS_CHECK_AI_PROVIDER=
   SYLLABUS_CHECK_GENERATE=off
   ```
   > **Note on Time Usage & Deadline Notifications:** Leave `USAGE_TRACKING` and `DEADLINE_NOTICES` unset (do **not** set them to `off`). Time Usage flushes on demand only when users are active, so it never prevents Railway from sleeping when idle.
   > **Tip on `SESSION_COOKIE_SAMESITE`:** Use `none` when frontend is `*.pages.dev` and backend is `*.up.railway.app` (different domains). If you attach a custom domain on Cloudflare (e.g., `app.yourdomain.com` + `api.yourdomain.com`), change `SESSION_COOKIE_SAMESITE` to `lax`!
6. Railway will redeploy automatically. Open **Deploy Logs** and confirm:
   - `HOST: CORS allows 1 origin(s) (configured); cookies Secure=true SameSite=none; trust proxy 1.`
   - Test `https://<your-railway-domain>/api/health` in your browser → should return `{"status":"ok","database":"ok"}`.

---

## Step 4 — Deploy Frontend on Cloudflare Pages

1. Go to **Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git**.
2. Select **`jpdelrosarioo/Syllabus-Artificial-Intelligence-Alignment-Generator`**, branch **`main`**.
3. Configure:
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
4. Add **Environment variables (Production)**:
   - `NODE_VERSION` = `22`
   - `VITE_API_URL` = `https://<your-railway-domain>/api`
   - *(Optional)* `VITE_GOOGLE_CLIENT_ID` = `<your-google-client-id>`
5. Click **Save and Deploy**.
6. Copy your live Cloudflare Pages URL (e.g. `https://syllabus-cms.pages.dev`).
7. Go back to **Railway → Variables**, set both `APP_URL` and `CORS_ALLOWED_ORIGINS` to that exact Cloudflare Pages URL (no trailing slash!), and let Railway restart.

---

## Step 5 — Verify Live Deployment (Smoke Test)

Run from your Windows PowerShell in the project folder:
```powershell
node scripts/smoke-test.cjs --api https://<your-railway-domain> --origin https://<your-cloudflare-pages-url>
```
Then open `https://<your-cloudflare-pages-url>` and log in with the admin email and temporary password you created in Step 2!

---

### Optional Later Upgrades
- **Custom Domain (recommended for production):** Point `app.yourdomain.com` to Cloudflare Pages and `api.yourdomain.com` (**DNS-only / grey cloud** CNAME) to Railway's custom domain, then set `SESSION_COOKIE_SAMESITE=lax`.
- **Enable AI Checker:** Add `SYLLABUS_CHECK_AI_PROVIDER=anthropic`, `SYLLABUS_CHECK_REPLAN=official`, `SYLLABUS_CHECK_REPLAN_MAX_COST_USD=2`, `SYLLABUS_CHECK_REPLAN_MAX_REQUESTS=120`, `ANTHROPIC_API_KEY=<fresh-prod-key>`, `ANTHROPIC_MODEL=claude-sonnet-5-5`, `SYLLABUS_CHECK_ANTHROPIC_APPROVED_MODEL=claude-sonnet-5-5`, `SYLLABUS_CHECK_AI_GATE=advisory` in Railway Variables.
- **Enable Email (SMTP):** Add `SMTP_HOST`, `SMTP_PORT=587`, `SMTP_SECURE=false`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` in Railway Variables.
