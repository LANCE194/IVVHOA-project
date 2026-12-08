# IVVHOA AttendTrack — Improvement Plan (2026-12-08)

## Goals
1. Fix the bugs and fragile spots found in the audit.
2. Run the **same codebase** as a **desktop app (Electron)** and as a **website**.
3. **Fuse better-sqlite3 + Turso**: local-first SQLite for speed/offline, Turso (libSQL cloud) as the shared hub.
4. **Real data only**: no faker seed, no hard-coded default accounts.
5. Separate **permanent** data (synced, kept forever) from **temporary** data (local, auto-expiring).

## Architecture

```
 ┌──────────── Desktop (Electron) ───────────┐      ┌──────────── Website (Node host) ───────────┐
 │ BrowserWindow → http://127.0.0.1:<port>   │      │ Browser → https://your-domain              │
 │ Express API + built React app (1 process) │      │ Express API + built React app (1 process)  │
 │ better-sqlite3 file in %APPDATA%          │      │ better-sqlite3 file on server disk          │
 └───────────────┬───────────────────────────┘      └───────────────┬────────────────────────────┘
                 │ push outbox / pull changes (HTTPS, @libsql/client/web)                │
                 └──────────────────────► Turso (libSQL cloud) ◄──────────────────────────┘
```

* **better-sqlite3** stays the synchronous engine every model uses, so every request is served locally and keeps working offline.
* **Turso sync engine** (`backend/database/sync/`):
  * SQLite triggers write every insert/update/delete on a permanent table into `_sync_outbox`.
  * **Push**: outbox rows are batched → upserted into mirror tables in Turso + appended to the Turso `_changes` log (atomic batch).
  * **Pull**: new `_changes` from *other* devices are fetched and applied locally (echo-suppressed).
  * Conflict rule: last write to reach Turso wins; local un-pushed edits are never overwritten by a pull.
  * First connect: full snapshot push (existing data) or bootstrap pull (new device / fresh web server).
  * Configured with `TURSO_DATABASE_URL` + `TURSO_AUTH_TOKEN` env vars, or from **Settings → Cloud Sync** (stored device-local, never synced).
  * Without credentials the app runs fully local, exactly like before.

## Data tiers

| Tier | Where | Synced to Turso | Examples |
|------|-------|-----------------|----------|
| Permanent | domain tables | ✅ | users, members, qr_codes, sessions, attendance, penalties, payments, guests, archives, settings, audit_log |
| Temporary | `temp_store` (TTL), `password_resets`, upload tmp dir, offline scan queue (browser) | ❌ | form drafts, reset tokens, uploaded import files, queued offline scans |
| Internal | `schema_migrations`, `_sync_outbox`, `_sync_meta` | ❌ | migration bookkeeping, device id, sync cursor |

A janitor runs every 10 min: purges expired temp entries, used/expired reset tokens, stale uploads, and keeps the newest 20 backups.

## Work items

### Phase 1 — Database foundation
- [x] Tracked migrations (`schema_migrations`); legacy DBs adopted safely (old files no longer re-run every boot — 013 used to rebuild `users` on **every start**).
- [x] Fold the "lazy" `ALTER TABLE`s scattered in models into a real migration.
- [x] `temp_store` + janitor; sync tables + triggers.
- [x] Turso sync engine + `/api/sync` (status, now, config).
- [x] Backups use SQLite online backup API (raw copy of a WAL database could be corrupt); internal tables excluded from export/import.
- [x] Storage dir configurable (`STORAGE_DIR`) — the packaged app tried to write backups into Program Files.

### Phase 2 — Real data, accounts, security
- [x] Delete faker seed, `reset-sessions.js`, `@faker-js/faker`.
- [x] First-run **Setup** screen creates the real admin (no more `admin@ivgva.local / ChangeMe123!`).
- [x] Legacy default-password accounts are forced to change password at next login.
- [x] **User management** (admin): create secretary/treasurer/member logins, link to member, reset password, deactivate.
- [x] Change-password endpoint + screen.
- [x] JWT secret: generated & persisted per install (desktop), required in production (web).
- [x] Settings secrets (SMTP password) hidden from non-admins; treasurer can read display settings.
- [x] CORS restricted in production, security headers, JSON body limits, input validation on login/payments.

### Phase 3 — Desktop + Web runtime
- [x] Express serves the built frontend (SPA fallback) → one process = website.
- [x] Electron loads `http://127.0.0.1:<free port>` from that server (no more `file://`, HashRouter or hard-coded port 4000).
- [x] Removed `freePort()` (it force-killed **any** program using port 4000).
- [x] Electron passes `DB_PATH`, `STORAGE_DIR`, `JWT_SECRET` to the backend; waits for `/api/health` before showing the window.
- [x] `write-app-file` IPC path-traversal fix.
- [x] Root scripts: `dev`, `dev:web`, `build`, `start:web`, `dist:win`.

### Phase 4 — Correctness fixes
- [x] Analytics dropped sessions on the 31st (string `BETWEEN … '-31'`).
- [x] Reports `to` date excluded the whole last day.
- [x] Absentee charging wrapped in a transaction.
- [x] Offline `/sync` scans now use real late/on-time logic.
- [x] Member login landed on an admin route.
- [x] Expired token → automatic logout instead of silent failures.
- [x] Duplicated `nowPH()` helpers consolidated.
- [x] Backend test runner fixed (vitest pointed at a missing local path).

### Phase 5 — Frontend
- [x] Setup, Change Password, Users pages; Cloud Sync & Storage cards in Settings.
- [x] Route-level code splitting (2.8 MB single bundle → lazy chunks).
- [x] Offline QR scan queue on Live Attendance; restorable drafts on the New Event form.
- [x] Fixed New Event form doing a native page submit (missing preventDefault).

### Phase 6 — Second pass ("improve everything")
- [x] Page reloads on nested routes (`/sessions/:id/live`, `/members/:id/profile`, …) loaded a blank page:
      relative asset base (`./`) → absolute (`/`); missing assets now return 404 instead of HTML.
- [x] Communication through the built-in Messenger only (2.0: the Email settings, Send via Email and email password reset were removed; SMS was replaced in 1.3).
      Password-reset links now actually get emailed; QR passes are emailed with the image attached.
- [x] Member import from Excel/CSV with preview, duplicate detection and automatic QR passes.
- [x] "Email QR Passes" bulk action.
- [x] Idle sign-out for shared computers (uses the existing `session_timeout_minutes` setting).
- [x] Member portal: invisible stat numbers (dark-on-dark colour) and member name shown as the email prefix.
- [x] Settings page "Save" no longer overwrites email values; numeric settings validated.
- [x] Dependencies: SheetJS 0.20.3 (prototype pollution fix), nodemailer 10, react-router 7 (open redirect),
      express 4.22, vitest 3; `uuid` replaced by `crypto.randomUUID`. Backend `npm audit`: 0 vulnerabilities.
- [x] Removed dead files (MemberCard, Navbar, membermanage, session-timeout config).

### Phase 7 — Member logins and previous-version data
- [x] Usernames (members have no email); login accepts username or email.
- [x] Bulk "Create member logins" with printable sign-in slips / CSV; single member accounts get a generated username.
- [x] Migration 019 rebuilds `users`: optional email, `username`, and the `member` role restored (the previous desktop
      release had removed it).
- [x] Databases from the previous desktop release (own `schema_migrations(filename)` layout) are set aside untouched and
      imported at startup; manual import in Settings and `npm run import-database`.
- [x] Cloud sync adds new columns to Turso on every connect (not only on first connect).
- [x] The 133 real members were imported into `backend/database/ivgva.db` (website/dev).

### Phase 8 — Website for members, desktop for officers
- [x] `PORTAL` (members | officers | all): desktop defaults to officers, website to members. Enforced at sign-in,
      on every request (old tokens included) and for first-time setup — the public site can't be taken over by
      someone running "setup" before the data arrives.
- [x] Login page shows Member Portal / Officer Portal; clear message when someone uses the wrong one.
- [x] Password-reset links point back to the installation that issued them.
- [x] Cloud sync accepts `file:` hub URLs for local testing; verified two servers (officers + members) end to end:
      QR scan on desktop → "Present" on the member website; member password change → back on desktop.
- [x] Windows installer 1.2.0 built and run on a copy of the real data (old database upgraded automatically).
- [x] `render.yaml` blueprint + Dockerfile defaulting to the member portal.

### Verification (2026-12-08)
- Backend: 46 tests (+ import, email via a local SMTP server, settings validation); was 35 (API flows, sync push/pull/conflict/bootstrap against a local libSQL stand-in for Turso).
- Frontend: 78 tests; production build (first-load bundle 2.86 MB → 211 kB).
- Driven end-to-end: website (setup → dashboard → settings → create officer → forced password change) and
  Electron dev app (backend spawn, setup, settings, preload bridge, clean shutdown).
- Legacy database copy migrated successfully (default-password accounts flagged).
- Not yet run: the packaged Windows installer (`npm run dist:win`) and a sync against a real Turso database.

### Later (not in this pass)
- Auto-update channel for the desktop installer.
- Push notifications / mobile app.


## 1.3.0 (2026-12-09)
- [x] Built-in Messenger replaces SMS: Everyone channel, direct chats, groups; reply, react, edit, copy, forward,
      pin, unsend, remove (moderators), delete for me, clear chat, mute, search, pinned/files tabs, read receipts,
      up to 10 files × 10 MB per message; works across the desktop app and the website through Turso sync.
- [x] QR passes delivered via Messenger; QR images generated locally (no outside QR service).
- [x] Gaps closed: member Home page routed, officer member-profile for secretary/treasurer (sections a role
      can't read are hidden), admin-only buttons hidden from other roles, "President" shown in the header,
      waiving a penalty requires a reason and refuses paid penalties. Merged with main's officer features
      (contributions, treasurer dashboard, penalty payments, archive file vault).
- [x] Security: CSP/COOP/CORP/HSTS, no-store API, global API rate limit, settings allow-list for non-admins,
      sandboxed downloads, blocked dangerous uploads, devtools/console blocked in production, Electron DevTools and
      menu disabled, webviews blocked, permission handler, no source maps or console logs in the build.
- [x] Tests: role matrix (130 checks), messenger API, two-installation end-to-end run (`npm run e2e`).
- [x] Data safety: synchronous=FULL; website confirms saves only after Turso has them; drafts (chat, member,
      event forms) kept locally + on the server through refresh/logout/crash; desktop backend auto-restart, page
      crash reload, stable local port; offline scans flushed from any page; crash tests in `npm run e2e` (42 checks).
- [x] Default officer accounts kept on purpose: created on new officer installs, no forced change,
      `npm run reset-default-officers`; offline second PCs merge with the cloud's accounts.
- [x] 1.4: default accounts are now `president` / `secretary` / `treasurer` with permanent passwords stored only as
      bcrypt hashes; created only on an empty installation.
- [x] 1.4: face recognition after the QR scan (member or enrolled proxy), blink liveness, duplicate-face check,
      president-only override with reason, offline scans carry the face; e2e 53 checks.
