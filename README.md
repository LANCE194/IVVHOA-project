# IVVHOA AttendTrack

Attendance, penalties and payments for the **Isla Verde Village Homeowners Association**.
One codebase, two front doors:

* **Officers** (president/admin, secretary, treasurer) use the **Windows desktop app** — events, QR check-in,
  members, penalties, payments, reports, settings. Works offline.
* **Members** use the **website** (any phone) — their attendance, penalties, payments and QR pass.

Each side only accepts its own accounts, so officer screens are never exposed on the internet. Both share one set
of data through **Turso**:

```
 Officers' PC                                              Member website (Render/Railway/Fly/VPS)
 Desktop app ─ better-sqlite3 ─┐                       ┌─ better-sqlite3 ─ https://members.your-hoa
   (PORTAL=officers)           └─► Turso (cloud) ◄─────┘    (PORTAL=members)
 attendance, payments, logins ──►               ──► members see them within ~20 s
                              ◄── member password changes, last sign-in
```

| Layer | Tech |
|-------|------|
| Desktop shell | Electron 31 (`main.js`, `preload.js`), electron-builder installer |
| API + web server | Node.js 22, Express (`backend/`) |
| Local database | **better-sqlite3** — every request is served locally, works offline |
| Cloud database | **Turso** (libSQL) — replication hub between the desktop app and the website |
| Frontend | React 18 + Vite (`frontend/`), Recharts, html5-qrcode |

## Setting it up (officers on desktop, members on the website)

1. **Turso database** (free tier is plenty) — at turso.tech or with the CLI:
   `turso db create ivvhoa`, then `turso db show ivvhoa --url` and `turso db tokens create ivvhoa`.
2. **Desktop app on the officers' PC** — run `dist\IVVHOA AttendTrack Setup 2.3.0.exe`. An existing installation
   is upgraded in place and its members are carried over. Sign in, then:
   * **Settings → Cloud Sync → Connect to Turso** (URL + token). The desktop uploads all data.
   * **Settings → Cloud Sync → Member website address** (the URL from step 3) — printed on sign-in slips.
   * **Settings → User Accounts → Create member logins** → **Print sign-in slips** and hand them out.
3. **Member website** — deploy this repo's `Dockerfile` (on Render: *New → Blueprint*, it reads `render.yaml`) with:
   `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, `JWT_SECRET` (any long random string) and `APP_BASE_URL`
   (the site's own address). Start it with an **empty** database — it downloads everything from Turso.
   Never copy a local `ivgva.db` to the server.
4. Members open the website, sign in with the username and temporary password on their slip, and choose a password.

Good to know:
* Desktop changes reach the website within ~20 seconds (`SYNC_INTERVAL_SECONDS`); the desktop works offline and catches up.
* Free hosting plans sleep when idle: the first visit after a quiet period can take up to a minute.
* Members without email who forget their password: an officer clicks *Reset password* under User Accounts.
* Need officer screens in a browser for testing? Run locally with `PORTAL=all` — don't deploy that.

## Quick start

```bash
npm run setup          # installs root, backend and frontend dependencies
```

### Desktop app
```bash
npm run dev            # Vite + Electron; Electron starts the backend on :4000
npm run dist:win       # builds the Windows installer into dist/
```
Installed app data lives in `%APPDATA%\ivvhoa-attendtrack-desktop\` (`data\ivgva.db`, `storage\backups`,
`logs\backend.log`). Settings → Data & Storage → *Open data folder* opens it.

### Website (member portal)
```bash
npm run dev:web        # API on :4000 + Vite on :5173 (hot reload); set PORTAL=all in backend/.env to test officer screens
npm run start:web      # production: builds the frontend, then serves app + API on :4000
```
Or with Docker: `docker build -t attendtrack . && docker run -p 4000:4000 -v attendtrack-data:/data --env-file backend/.env attendtrack`

Deploy on any host that runs a long-lived Node process (Render, Railway, Fly.io, a VPS…).
Serverless platforms (Vercel functions, Netlify functions) are **not** suitable: better-sqlite3 needs a disk.
With Turso configured, even a host with an ephemeral disk is fine — a fresh server downloads all data on boot.

### First run
There are **no default accounts**. The first person to open a new **desktop** installation sees **First-time setup**
(the website never offers it — a fresh website just waits for data from Turso)
and creates the president/admin account. Officers and members then get logins from **Settings → User Accounts**
(new accounts must choose their own password at first sign-in).

Adding your real member list: **Members → Import from Excel/CSV**. Only a name column is required
(“Full Name”, “Name”, “Homeowner”, or First/Last Name); address, phone, email, household, proxy and status
are picked up when present. You see a preview first, existing members are skipped, and each new member
gets a QR pass. **Email QR Passes** then sends every member with an email address their pass.

### Member logins (website and desktop)
Members sign in with a **username** (most have no email) on the same login page as officers, on any phone or computer.
1. **Settings → User Accounts → Create member logins** makes one login for every active member without one:
   the username comes from their name (`Santos, Ramon M.` → `ramon.santos`) plus a temporary password.
2. **Print sign-in slips** (two per row on A4) or download the list as CSV — the passwords are shown only once.
3. At first sign-in the member chooses their own password, then sees their attendance, penalties, payments and QR pass.
Forgot password without email: an admin uses *Reset password* on User Accounts. Officers can sign in with an email or a username.

### Data from the previous desktop version
The earlier desktop release used a different database layout. When the new desktop app starts on it, it keeps the old file
(renamed `ivgva.previous-version-<date>.db`, never modified) and imports members, QR passes, accounts and settings
into a new database — printed QR passes keep working. To do the same for the website or another computer:
**Settings → Data & Storage → Import database file…**, or `npm run import-database --prefix backend -- "C:\path\to\old\ivgva.db"`.
The old version's *contributions* feature has no equivalent here; those records stay in the kept file.

### Default officer accounts
A new officers' desktop starts with three accounts (no setup screen):

| Role | Sign in with | (or) |
|---|---|---|
| President | `admin@ivgva.local` | `president` |
| Secretary | `secretary@ivgva.local` | `secretary` |
| Treasurer | `treasurer@ivgva.local` | `treasurer` |

* Their passwords are **permanent** (no forced change) and are given to the officers; the code only keeps bcrypt
  hashes (`backend/services/defaultAccounts.js`). Spaces copied before/after a password are ignored at sign-in.
* They are created only on a brand-new (empty) installation. A password changed later (Change my password, or
  Settings → User Accounts) is kept, and an account deleted later is not recreated.
* Forgot a password? Close the app and run `npm run reset-default-officers --prefix backend -- "%APPDATA%\ivvhoa-attendtrack-desktop\data\ivgva.db"`
  to put all three back to the default passwords (also unlocks and re-activates them; the change syncs to other PCs).
* A second PC installed before it is connected to Turso uses the cloud's officer accounts once connected
  (no duplicates). The member website never accepts officer logins.
* Member logins are different: the president hands out a **temporary** password and the member must create their
  own on first sign-in.
* `DEFAULT_OFFICER_PASSWORD_PRESIDENT` / `_SECRETARY` / `_TREASURER` override the passwords (another HOA, tests);
  `DEFAULT_OFFICER_ACCOUNTS=false` brings back the first-run setup screen instead.

### Face recognition at check-in
QR scanning stays; face recognition is a second step so nobody can attend with someone else's QR pass.

1. **Enrol** — on a member's profile (**Face ID for check-in**), enrol the member's face and, if someone attends
   for them, the **proxy's** face (name + face). The camera takes 5 samples automatically. One person can only be
   enrolled once (the same face can't be registered for two members). Can also be done on the spot at check-in.
2. **Check in** — scan the QR as before. The camera then confirms the person is the member *or* their proxy
   (blink check against printed/phone photos). The live list shows **PROXY** + the proxy's name and **FACE ✓**.
   After 3 failed tries attendance is not recorded; failed matches go to the Audit Log. Only the president can
   record without a face match, with a reason (logged).
3. **Settings → Face recognition**: Required (default) / Optional / Off, strictness, blink check.

How it works: `@vladmandic/face-api` runs in the app, offline (SSD-MobileNet detector, 68-point landmarks,
ResNet-34 face descriptor — 99.38% on the LFW benchmark). Only 128-number face descriptors and a small photo are
stored (`face_profiles`, president/secretary only, synced like other data); the match is decided by the server
(euclidean distance: normal 0.50, strict 0.45 — default, very strict 0.40). A face closer to another enrolled
person than to the scanned member is rejected too. Offline scans keep the captured face and are checked when they
upload.

## Phone app (Android APK) and iPhone

The phone app opens the website (https://ivvhoa.onrender.com), so phones, the website and the desktop app all
see the same data through Turso.

* **Android:** phones tap **Download for Android** under *Get the app* on the website's sign-in page, or install
  `dist\IVVHOA-AttendTrack.apk` directly (allow "Install unknown apps"). The build script also copies it to
  `frontend/public/downloads/` for the website's button: commit that copy and push to update the download. It has the camera (QR / face
  check-in), file uploads, saving reports to *Downloads/IVVHOA*, and printing / *Save as PDF*.
  Build it with `powershell -ExecutionPolicy Bypass -File mobile\android\build-apk.ps1` (tools in
  `K:\android-build-tools`; `-WebsiteUrl https://…` if the website moves). The first build makes the signing key
  `mobile\android\ivvhoa-release.jks` + `keystore.properties` (not in git). **Back them up**: every update must be
  signed with the same key. Raise `versionCode` in `mobile/android/app/build.gradle` for each new APK.
* **iPhone / iPad app (`mobile/ios`):** the same app for iOS 14 or newer (iPhone 6s and every later model, and
  iPads). It has the camera (QR / face check-in), uploads, saving files (Files app → *On My iPhone → IVVHOA*, plus
  the share sheet) and printing / Save as PDF. Apple only builds iPhone apps on a Mac, so GitHub builds it:
  on GitHub open **Actions → iOS app → Run workflow** (it also runs when `mobile/ios` changes on main). When it
  finishes, download **IVVHOA-AttendTrack-iOS** from the run's *Artifacts* and unzip it to get
  `IVVHOA-AttendTrack.ipa`. Then install it with one of these:
  * **Free:** [Sideloadly](https://sideloadly.io) or [AltStore](https://altstore.io) on a Windows PC. Plug in the
    iPhone, drop in the `.ipa` and sign in with any Apple ID. On the iPhone, trust it under *Settings → General →
    VPN & Device Management* (and turn on *Developer Mode* on iOS 16+). A free Apple ID's signature lasts
    **7 days** (re-sign with Sideloadly/AltStore, which keeps the data) and allows 3 apps per iPhone.
  * **Every iPhone, no expiry:** a paid Apple Developer account ($99/year) lets you send it to anyone with
    **TestFlight** or the App Store (bundle id `com.ivvhoa.attendtrack`).
  * **Nothing to install:** open the website in Safari → Share → **Add to Home Screen**.
  The website it opens is `WEBSITE_URL` in `mobile/ios/project.yml` (or the *Run workflow* box). On a Mac:
  `brew install xcodegen && cd mobile/ios && xcodegen generate && open IVVHOA.xcodeproj`.
* **Officers on the phone:** the website has `OFFICERS_ONLINE=true`, so officers sign in there too. An officer
  account that still has its factory password is refused online; change it on the desktop app first. Linking
  the cloud database, restoring backups and deleting all members/events stay desktop-only.

## Visitor demo website (for visitors and buyers)
A separate sample website where anyone can try every role. It is started with `node backend/demo-server.mjs` and
is **not** the real system: it has its own throw-away database with sample data (fresh on every start) and never
connects to Turso, so the desktop app, the member website and their data are not affected.

| Account (shown on the demo's login screen) | Role |
|---|---|
| `visitor.president` | President (admin) |
| `visitor.secretary` | Secretary |
| `visitor.treasurer` | Treasurer |
| `visitor.member` | Member |

Password for all: `Visitor123!`. These accounts exist only on the demo website. Visitors can try everything except
changing passwords, managing accounts, cloud sync, restoring backups and deleting all data (so one visitor can't lock
out the others). The page shows a "VISITOR DEMO" strip.

**Deploy on Render:** New + → Web Service → this repository → Language **Docker**, Instance Type **Free** →
Advanced → **Docker Command**: `node backend/demo-server.mjs`, **Health Check Path**: `/api/health` → add
`JWT_SECRET` (Generate) → Deploy. Do **not** add the Turso variables to the demo. (Also in `render.yaml` as `ivvhoa-demo`.)

## Database: better-sqlite3 + Turso

* `backend/database/db.js` — the local better-sqlite3 connection used by every model.
* `backend/database/migrations/` — tracked migrations (`schema_migrations`), each runs exactly once.
* `backend/database/sync/` — the replication engine:
  * SQLite triggers record each insert/update/delete on a permanent table in `_sync_outbox`;
  * **push** uploads them to Turso (mirror tables + a `_changes` log) in one atomic batch;
  * **pull** applies changes made by other devices; local edits not yet uploaded are never overwritten;
  * first connection uploads existing data, or downloads it on a new/empty device.

Turn it on either way:
1. **Settings → Cloud Sync → Connect to Turso** (stored on that device only), or
2. environment variables `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN` (recommended for the website).

```bash
turso db create ivvhoa
turso db show ivvhoa --url          # libsql://ivvhoa-<org>.turso.io
turso db tokens create ivvhoa
```
Use the **same** Turso database on every desktop and on the website. Without it, the app runs local-only.

## Messenger (replaces SMS)
Built-in chat for every account, on the desktop app and the website alike (it travels through the same Turso sync,
no SMS provider or load needed). Officers open **Messages**, members open **Chat**.
* **IVVHOA Everyone** — one channel that reaches every account. Officers can pin; the president and secretary
  can remove posts; the president can switch it to *only officers can post* (announcements).
* **Direct chats and groups** — anyone can start a chat or create a group; the group owner/admins add and remove
  people, rename, make admins and can limit posting to admins.
* **Per message** — reply, react, edit (marked "edited"), copy, forward, pin (up to 50 per chat), *Unsend* (removes it for
  everyone, including its files), *Remove* (moderators) and *Delete for me*. Chats can be muted, cleared for
  yourself, searched, and have Pinned / Files tabs. "Seen" shows under your latest read message in direct chats.
* **Files** — up to 10 files per message, 10 MB each (photos, video, audio, PDF, Office, ZIP, …). Programs,
  scripts, HTML and SVG are refused. Paste or drag files into the message box.
* **QR passes** — *Send via Messenger* on a member, or *Send QR Passes via Messenger* for everyone with a login.
* Privacy: nobody, the president included, can open a direct chat or group they are not in.

## No email needed
All communication goes through the built-in Messenger (above): everyone can chat with everyone, and QR passes are
sent as a chat message. Forgotten passwords: the login screen tells the user to ask the president, who resets it
under **Settings → Accounts → Manage user accounts**.

Officer sessions sign out after 30 minutes of inactivity (Settings → Security; 0 turns it off). The Live Attendance
scanning screen never signs out.

### Data safety (logout, refresh, crash)
* **Saved data** is written to disk before the app answers (SQLite WAL, `synchronous=FULL`), so a crash or power cut
  right after saving loses nothing. Changes waiting to upload sit in the database and go to Turso after a restart.
* **Website:** a save is confirmed only after it reached Turso (`SYNC_WAIT_FOR_PUSH`, on by default off the desktop),
  so a crash or restart of the website server (Render has no permanent disk) can't lose it.
* **Unsaved typing** (chat messages, add/edit member, create/edit event) is kept on the device instantly and on the
  server a moment later, and comes back after a refresh, logout, crash, or on another device ("Restored your unsaved
  changes · Discard"). Drafts expire after 7 days. Attachments and passwords are never stored in drafts.
* **Desktop app:** if its background service stops it restarts automatically and the window reloads; a crashed or
  frozen page reloads. The app keeps the same local address, so sign-in, drafts and offline QR scans survive restarts.
* QR scans taken while offline are uploaded from any officer page as soon as the server is reachable.
* Daily automatic backups (newest 20) plus a backup before upgrades, imports and deletions.

### Security
* Passwords are bcrypt-hashed; logins lock after repeated failures; tokens are signed per installation.
* Every API route checks the role (president = `admin`, secretary, treasurer, member); the desktop only accepts
  officers and the website only members. Non-admins never receive settings secrets.
* Strict Content-Security-Policy (no outside scripts), no-store API responses, HSTS, rate limits on the API,
  sign-in and messaging; downloads are served sandboxed with `nosniff`.
* The production build has no source maps or console logs. Opening the browser developer tools / console
  (F12, Ctrl+Shift+I/J/C, Ctrl+U, right-click → Inspect) is blocked and blanks the page; the desktop app has
  DevTools and the menu disabled. Set `VITE_ALLOW_DEVTOOLS=true` at build time to allow them for debugging.
  (No website can fully stop a determined person from reading the code their own browser downloads; the real
  protection is that the server checks every request.)

### Testing
* `npm test` in `backend/` and `frontend/` — unit and API tests (roles matrix, messenger, sync, …).
* `npm run e2e` in `backend/` — starts the desktop and the website as two real servers sharing a local stand-in for
  Turso and checks sign-in, messaging with files across both, pin/unsend, the Everyone channel, QR check-in and
  restrictions, plus hard kills of both servers (nothing saved may be lost). `TURSO_TEST_URL` / `TURSO_TEST_TOKEN` run it against a real (empty, test) Turso database.

### Permanent vs temporary data

| | Stored in | Synced | Lifetime |
|---|---|---|---|
| **Permanent** — members, QR codes, events, attendance, guests, penalties, payments, archives, accounts, settings, audit log, messenger chats and files | local DB (+ Turso) | ✅ | forever; daily automatic local backup, newest 20 kept |
| **Temporary** — form drafts, password-reset links, uploaded import files | `temp_store` / `password_resets` / `storage/tmp-uploads` | ❌ | expire automatically (janitor every 10 min) |
| **Temporary (browser)** — QR scans taken while the server is unreachable | browser storage | ❌ | uploaded automatically when the connection returns |

## Configuration (`backend/.env`)
See `backend/.env.example`. Main variables:

| Variable | Default | Purpose |
|---|---|---|
| `PORT` / `HOST` | `4000` / `0.0.0.0` | Listen address (desktop uses `127.0.0.1` + a free port) |
| `JWT_SECRET` | generated per install | Token signing key — set it explicitly on the website |
| `DB_PATH` | `./database/ivgva.db` | Local database file |
| `STORAGE_DIR` | `./storage` | Backups, temporary uploads, generated secret |
| `TURSO_DATABASE_URL` / `TURSO_AUTH_TOKEN` | — | Cloud sync |
| `SYNC_INTERVAL_SECONDS` | `20` | Background pull interval (pushes happen ~1.5 s after each change) |
| `BACKUP_KEEP` / `AUTO_BACKUP_HOURS` | `20` / `24` | Local backup retention / frequency |
| `CORS_ORIGINS` | — | Only if the frontend is hosted on another domain |

## Tests
```bash
npm test               # backend (API, sync engine with a local libSQL stand-in) + frontend
```

## Project layout
```
main.js / preload.js        Electron shell
backend/
  app.js / server.js        Express app (API + static frontend) / boot sequence
  config/                   env-driven config (paths, db/sync, jwt, …)
  database/                 db.js, migrator.js, migrations/, models/, sync/
  middleware/ routes/ services/ utils/
  scripts/                  migrate.js, sync-now.js
  tests/
frontend/src/               React app (pages/, components/, hooks/, api/client.js)
docs/                       user guides, schema, IMPROVEMENT_PLAN.md
```
