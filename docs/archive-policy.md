# Archive Policy — IVGVA AttendTrack

## What gets archived
Only **closed** sessions can be archived. Open or pending sessions cannot be archived.

## When sessions are archived
- **Manually**: Admin can archive any closed session immediately from the Archive page.
- **Automatically**: The `Run Auto-Archive` button moves all closed sessions older than `ARCHIVE_AFTER_DAYS` (default 90 days) to the archive in one step. This can also be wired to a scheduled task (cron job) if needed.

## What archiving does
Archived sessions are hidden from the active Dashboard and session list to keep the interface fast and clean. All attendance records, penalties, and guest logs for the session are preserved in the database — nothing is deleted.

## Restoring a session
Any archived session can be restored to the active view from the Archive page. After restoration it appears again in the session list and Dashboard.
