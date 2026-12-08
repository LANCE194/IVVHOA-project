# Admin Guide — IVGVA AttendTrack

This guide is for the **President (Admin)** role.

---

## First-time setup
1. Run `cd backend && npm run migrate` — this creates the database and seeds the default admin.
2. Open the desktop app and sign in as the president with `admin@ivgva.local` and the password you were given (secretary: `secretary@ivgva.local`, treasurer: `treasurer@ivgva.local`). These passwords are permanent; change them any time under **Change my password**.
3. Go to **Members** and add all homeowners. Fill in phone and email so QR delivery works.
4. For each member, click **Generate QR** or use the **QR Viewer** page. Send the QR by email or in a Messenger chat using **Send via Email** / **Send via Messenger** on each member's edit page (or *Send QR Passes via Messenger* on the Members page for everyone).
5. Create member logins under **Settings → Accounts**. Members get a temporary password and must create their own on first sign-in.
6. Enrol faces for check-in: open each member's profile → **Face ID for check-in** → **Enrol face** (and **Enrol proxy** for the person who attends on their behalf). At the event, scan the QR, then the camera confirms it is the member or their proxy.

---

## Running a meeting

### 1. Create a session
Go to **Dashboard → New Session**. Set the name, date/time, and check-in window (how many minutes after start before a scan is marked "late" — default 15 minutes).

### 2. Open the session
Go to **Manage → Open Session** before the meeting starts. Share the QR scanner screen (or device) with the Secretary.

### 3. Check-in / check-out
The Secretary (or any device) scans or manually enters QR values on the **Live Attendance** page. On-time scans are marked **Present**, late scans are marked **Late** and automatically charged the configured late penalty.

### 4. Close the session
**Manage → Close Session** when the meeting ends. Any active member with no check-in record is automatically marked **Absent** and charged the absent penalty.

---

## Managing penalties
- **Penalties page**: filter by status (unpaid / partial / paid / waived). Click **Pay** to record a payment or **Waive** to excuse the charge.

---

## Other features
- **Calendar**: schedule upcoming meetings and events members can see in their portal.
- **Analytics**: monthly/yearly attendance rate charts and penalty totals.
- **Reports**: download attendance or penalty data as CSV.
- **Archive**: report file vault where every Reports download is auto-saved with Download and Delete.
- **Certificates**: generate a PDF attendance certificate for any member.
- **Audit Log**: every action ever performed in the system, with timestamp and user.
- **Settings**: explains which `.env` variables control each rule.
- **Backup (Settings page)**: creates a snapshot of the SQLite database file.

---

## .env configuration reference
See `docs/api-reference.md` and `backend/.env.example` for all environment variables.
