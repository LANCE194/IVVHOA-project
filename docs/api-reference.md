# IVGVA AttendTrack — API Reference

All endpoints are prefixed with `/api`. JWT token required as `Authorization: Bearer <token>` unless noted.
Role badges: **A** = Admin only · **AS** = Admin + Secretary · **M** = Member self-service · **Public** = no auth needed.

---

## Auth
| Method | Path | Role | Description |
|--------|------|------|-------------|
| POST | /auth/login | Public | Login. Returns `{ token, user }` |
| GET | /auth/me | Any | Returns current user from token |
| POST | /auth/logout | Any | Logs out (audit record only; discard token client-side) |
| POST | /password/forgot | Public | Request password reset email |
| POST | /password/reset | Public | Set new password using reset token |

## Sessions
| Method | Path | Role | Description |
|--------|------|------|-------------|
| GET | /sessions | AS | List all sessions |
| GET | /sessions/:id | AS | Get one session |
| POST | /sessions | A | Create session `{ name, scheduledStart, checkinWindowMin? }` |
| PUT | /sessions/:id | A | Update session details & fees |
| DELETE | /sessions/:id | A | Delete a session and its dependent data |
| POST | /sessions/:id/open | AS | Open session for scanning |
| POST | /sessions/:id/close | AS | Close session; auto-charges absentees |

## Attendance
| Method | Path | Role | Description |
|--------|------|------|-------------|
| GET | /attendance/session/:id | AS | Live attendance feed for a session |
| GET | /attendance/member/:id | A | Attendance history for a member |
| POST | /attendance/check-in | AS | `{ sessionId, qrValue }` — scans QR, records status, charges penalty if late |
| POST | /attendance/check-out | AS | `{ sessionId, qrValue }` |

## Members
| Method | Path | Role | Description |
|--------|------|------|-------------|
| GET | /members | AS | List all members |
| GET | /members/:id | AS | Get one member |
| POST | /members | A | Create member |
| PUT | /members/:id | A | Update member |
| DELETE | /members/:id | A | Delete member |

## QR Codes
| Method | Path | Role | Description |
|--------|------|------|-------------|
| GET | /qrcodes/member/:id | A | Get active QR code for a member |
| POST | /qrcodes/member/:id/generate | A | Generate first QR code |
| POST | /qrcodes/member/:id/renew | A | Deactivate old QR; issue new one |
| POST | /qr-delivery/member/:id | A | Send QR via `{ channel: 'email'|'messenger' }` |

## Payments & Penalties
| Method | Path | Role | Description |
|--------|------|------|-------------|
| GET | /payments/penalties | A | List all penalties (filter by `?status=`) |
| GET | /payments/penalties/member/:id | A,M | Penalties for a member |
| POST | /payments/penalties | A | Manually create penalty |
| POST | /payments/penalties/:id/waive | A | Waive penalty |
| POST | /payments | A | Record payment `{ penaltyId, amount, method }` |

## Calendar
| Method | Path | Role | Description |
|--------|------|------|-------------|
| GET | /calendar | Any | All events |
| GET | /calendar/upcoming | Any | Future events only |
| POST | /calendar | A | Create event `{ title, startsAt }` |
| PUT | /calendar/:id | A | Update event |
| DELETE | /calendar/:id | A | Delete event |

## Analytics
| Method | Path | Role | Description |
|--------|------|------|-------------|
| GET | /analytics/monthly?year=&month= | A | Per-session counts for a month |
| GET | /analytics/yearly?year= | A | Month-by-month attendance rates |
| GET | /analytics/member/:id | A | Attendance rate for one member |

## Reports
| Method | Path | Role | Description |
|--------|------|------|-------------|
| GET | /reports/attendance | A | Attendance report (`?format=csv` to download) |
| GET | /reports/penalties | A | Penalty report (`?format=csv` to download) |

## Archive (report file vault)
| Method | Path | Role | Description |
|--------|------|------|-------------|
| GET | /archive/files | A | List archived report files |
| POST | /archive/files | A | Import a report file |
| GET | /archive/files/:id/download | A | Download an archived file |
| DELETE | /archive/files/:id | A | Delete an archived file |

## Certificates
| Method | Path | Role | Description |
|--------|------|------|-------------|
| GET | /certificates/member/:id | A,M | List certificates for a member |
| POST | /certificates/generate | A | Generate PDF `{ memberId, periodLabel }` |

## Notifications
| Method | Path | Role | Description |
|--------|------|------|-------------|
| GET | /notifications/status | A | `{ email, messenger: true }` |
| POST | /notifications/test-email | A | `{ to }` — send a test email |

SMS was removed in 1.3 — use the Messenger below.

## Guests
| Method | Path | Role | Description |
|--------|------|------|-------------|
| GET | /guests/session/:id | AS | Guests for a session |
| POST | /guests | AS | Log guest `{ fullName, sessionId, hostMemberId? }` |

## Backup
| Method | Path | Role | Description |
|--------|------|------|-------------|
| POST | /backup/run | A | Snapshot the database to storage/backups/ |
| GET | /backup/list | A | List existing backup files |
| POST | /backup/sync | A | Replay queued offline scans |

## Audit
| Method | Path | Role | Description |
|--------|------|------|-------------|
| GET | /audit | A | Last 200 audit log entries (`?limit=N`) |

## Member Self-Service (`/me/*`)
| Method | Path | Role | Description |
|--------|------|------|-------------|
| GET | /me/attendance | M | Own attendance history |
| GET | /me/penalties | M | Own penalties and balance |
| GET | /me/payments | M | Own payment history |
| GET | /me/qr | M | Own active QR code |
| GET | /me/calendar | M | Upcoming events |
| GET | /me/profile | M | Own member record |

---

## Added in 1.1 (2026-12-08)

| Method & path | Who | Purpose |
|---|---|---|
| `GET /api/setup/status` | public | `{ needsSetup, waitingForSync }` — true only on an installation with no accounts |
| `POST /api/setup` | public, once | `{ fullName, email, password }` → creates the first admin, returns `{ token, user }` |
| `POST /api/auth/change-password` | signed in | `{ currentPassword, newPassword }` → new token. Accounts flagged `mustChangePassword` get `403 PASSWORD_CHANGE_REQUIRED` on every other route until they do this |
| `GET /api/users` | admin | List login accounts (never includes password hashes) |
| `POST /api/users` | admin | `{ email, password, role, memberId?, fullName? }` — member logins must link a member record |
| `PUT /api/users/:id` | admin | `{ email?, role?, memberId?, fullName?, isActive? }` — the last active admin can't be removed |
| `POST /api/users/:id/reset-password` | admin | `{ newPassword }` (user must change it at next login) |
| `POST /api/users/:id/unlock` | admin | Clear a failed-login lockout |
| `GET /api/sync/status` | admin | Turso replication status |
| `POST /api/sync/now` | admin | Push + pull immediately |
| `PUT /api/sync/config` / `DELETE /api/sync/config` | admin | Connect (`{ url, authToken }`, tested before saving) / disconnect this device |
| `GET/PUT/DELETE /api/temp/drafts/:key` | signed in | Per-user temporary drafts (`{ value }`), expire after 7 days, never synced |
| `GET /api/temp/stats`, `POST /api/temp/cleanup` | admin | Temporary-data overview / run cleanup now |
| `POST /api/backup/sync` | admin, secretary | Replay QR scans queued offline: `{ scans: [{ sessionId, qrValue, type, clientTimestamp }] }` |

| `GET /api/members/import/template` | admin | CSV template for the member import |
| `POST /api/members/import[?dryRun=true]` | admin | multipart `file` (CSV/XLSX). Dry run returns the per-row plan (`create`/`skip`/`error`); otherwise imports and returns counts |
| `POST /api/qr-delivery/all` | admin | Email every active member with an email address their QR pass → `{ eligible, sent, failures }` |

| `POST /api/auth/login` | public | `{ login, password }` — `login` is a username or an email (`email` still accepted) |
| `POST /api/users/member-logins` | admin | `{ memberIds?: [] \| "all" }` → `{ created: [{ name, username, password, … }] }` — temporary passwords returned once |
| `POST /api/backup/import-database` | admin | multipart `database` (.db from an older version) → per-table import report; safety backup first |

Users now have an optional `username`; `email` is optional when a username is set. Member accounts created without
either get a username generated from the member's name.

Changed: `GET /api/backup/list` now returns `{ backups: [{ name, size, createdAt }], folder }`;
`/api/backup/export` and `/import` include only permanent data tables; `GET /api/settings` omits
SMTP credentials for non-admins and is readable by treasurers.


---

## Added in 1.3 (2026-12-09) — Messenger, security

All under `/api/messenger`, for every signed-in role (members on the website, officers on the desktop).
`:id` of a conversation is `everyone`, `dm:<userA>:<userB>` or a group id.

| Method & path | Purpose |
|---|---|
| `GET /poll?since=<seq>` | `{ seq, changed, unread }` — cheap change check (clients poll every 2.5 s in a chat, 8 s otherwise) |
| `GET /unread` | `{ unread }` total unread messages (muted chats excluded) |
| `GET /contacts` | People you can chat with |
| `GET /reactions` | Allowed reaction emoji and limits (`maxFileBytes`, `maxFiles`, `maxBody`) |
| `GET /conversations` | Your chats with last message and unread count |
| `POST /conversations` | `{ type:'direct', userId }` or `{ type:'group', name, userIds }` |
| `GET/PATCH/DELETE /conversations/:id` | Details + participants / `{ name?, onlyAdminsPost?, muted? }` / delete group (owner, president) |
| `POST /conversations/:id/read`, `/clear` | Mark read / delete chat history for me |
| `POST /conversations/:id/members`, `DELETE …/members/:userId`, `PUT …/members/:userId/role` | Add people / remove or leave / `{ role:'admin'\|'member' }` |
| `GET /conversations/:id/messages?before=&limit=` | Page of messages (newest last) |
| `GET /conversations/:id/pinned`, `/search?q=`, `/files` | Pinned messages, search, shared files |
| `POST /conversations/:id/messages` | multipart: `body`, `replyToId?`, `files[]` (≤10 × 10 MB) |
| `PATCH /messages/:id` | Edit `{ body }` (sender only; marked edited) |
| `POST /messages/:id/unsend` \| `remove` \| `hide` | Unsend for everyone (sender) / remove (moderator) / delete for me |
| `POST /messages/:id/pin` \| `unpin` \| `react` \| `forward` | `react { emoji }` toggles; `forward { conversationIds: [] }` |
| `GET /files/:fileId[?download=1]` | Attachment (members of the chat only; sandboxed, `nosniff`) |

Also new: `POST /api/qr-delivery/all-messenger` (admin) sends every member with a login their QR pass in a direct
chat; `GET /api/attendance/member/:memberId` is open to admin, secretary and treasurer. `POST /payments/penalties/:id/waive` requires `{ reason }` and refuses paid
penalties. Removed: `/api/notifications/sms`, `/test-sms`, `qr-delivery` channel `sms`. `GET /api/settings`
returns only display settings (an allow-list) to non-admins. All `/api` responses are `Cache-Control: no-store`
and rate limited (`API_RATE_LIMIT`, default 900 requests/minute per IP).

## Added in 1.4 (2026-12-09) — Face recognition

| Method | Path | Who | Notes |
|---|---|---|---|
| GET | `/api/faces/settings` | admin, secretary | `{ mode, strictness, threshold, liveness, minSamples, maxSamples, enrolled }` |
| GET | `/api/faces/member/:memberId` | admin, secretary | `{ member: { id, fullName, proxyName }, profiles: [{ person, name, photo, samples, updatedAt }] }` |
| PUT | `/api/faces/member/:memberId/:person` | admin, secretary | `person` = `member` \| `proxy`. Body `{ descriptors: number[128][3..10], photo?: dataURL, name? (proxy) }`. 409 `FACE_DUPLICATE` if the face is enrolled for someone else |
| DELETE | `/api/faces/member/:memberId/:person` | admin, secretary | |

`POST /api/attendance/check-in` accepts `face`:
* `{ descriptor: number[128], liveness: boolean }` — matched against the member's and proxy's enrolled faces;
* `{ override: true, reason }` — president only, recorded as `verified_by = 'override'`.

Errors (with `member`, `profiles`, `liveness` in the body): 409 `FACE_NOT_ENROLLED`, 428 `FACE_REQUIRED`,
403 `FACE_MISMATCH` (audited as `attendance_face_mismatch`). Success adds `attendee: { type: 'member'|'proxy', name, verifiedBy }`.
Attendance rows gain `attendee_type`, `attendee_name`, `verified_by` (`qr`/`face`/`override`), `face_distance`.
Offline scans (`POST /api/backup/sync`) may carry the same `face` object. Settings: `face_verification`
(`required`/`optional`/`off`), `face_strictness` (`normal`/`strict`/`very_strict`), `face_liveness`.
