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
| POST | /qr-delivery/member/:id | A | Send QR via `{ channel: 'email'|'sms' }` |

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
| POST | /notifications/sms | A | Send SMS `{ memberIds: [], message }` |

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
| `GET /api/notifications/status` | admin | `{ email, sms }` — whether each channel is configured |
| `POST /api/notifications/test-email` / `test-sms` | admin | `{ to }` — send a test message |
| `POST /api/qr-delivery/all` | admin | Email every active member with an email address their QR pass → `{ eligible, sent, failures }` |

| `POST /api/auth/login` | public | `{ login, password }` — `login` is a username or an email (`email` still accepted) |
| `POST /api/users/member-logins` | admin | `{ memberIds?: [] \| "all" }` → `{ created: [{ name, username, password, … }] }` — temporary passwords returned once |
| `POST /api/backup/import-database` | admin | multipart `database` (.db from an older version) → per-table import report; safety backup first |

Users now have an optional `username`; `email` is optional when a username is set. Member accounts created without
either get a username generated from the member's name.

Changed: `GET /api/backup/list` now returns `{ backups: [{ name, size, createdAt }], folder }`;
`/api/backup/export` and `/import` include only permanent data tables; `GET /api/settings` omits
SMTP/SMS credentials for non-admins and is readable by treasurers.
