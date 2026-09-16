# IVGVA AttendTrack — Database Schema

SQLite database at `backend/storage/ivgva.db`.

## users
Account for admin, secretary, or member login.
- `id` TEXT PK · `email` UNIQUE · `password_hash` · `role` (admin/secretary/member)
- `member_id` → members.id (set when role = member)
- `failed_login_attempts` · `locked_until` · `is_active`

## members
Homeowner / member profile.
- `id` · `full_name` · `address` · `phone` · `email` · `household_id`
- `status` (active/inactive) · `qr_code_id` → qr_codes.id

## qr_codes
QR code assigned to each member.
- `id` · `member_id` → members.id · `code_value` UNIQUE · `is_active` · `renewed_at`

## sessions
Each meeting or event record.
- `id` · `name` · `description` · `location` · `scheduled_start` · `scheduled_end`
- `checkin_window_min` (minutes after start before marking late)
- `status` (pending/open/closed) · `opened_at` · `closed_at` · `created_by` → users.id

## attendance
Each check-in and check-out record. One row per member per session.
- `id` · `session_id` → sessions.id · `member_id` → members.id
- `check_in_at` · `check_out_at` · `status` (present/late/absent) · `recorded_by`
- UNIQUE (session_id, member_id)

## penalties
Each penalty charge linked to a member.
- `id` · `member_id` → members.id · `session_id` → sessions.id
- `attendance_id` → attendance.id · `reason` (late/absent/manual)
- `amount` · `amount_paid` · `status` (unpaid/partial/paid/waived)
- `waived_by` → users.id · `waived_reason`

## payments
Each payment made against a penalty.
- `id` · `penalty_id` → penalties.id · `member_id` → members.id
- `amount` · `method` (cash/gcash/bank_transfer/check/other)
- `reference_no` · `paid_at` · `recorded_by` → users.id · `notes`

## archive_files
Archived report file vault (the session `archives` table was removed in `028_drop_session_archives.sql`).
- `id` · `original_name` · `stored_name` · `mime_type` · `size`
- `uploaded_by` → users.id · `label` · `uploaded_at`

## certificates
Certificate generation log.
- `id` · `member_id` → members.id · `cert_type` · `period_start` · `period_end`
- `file_path` · `generated_by` → users.id · `generated_at`

## password_resets
Temporary tokens for password reset requests.
- `id` · `user_id` → users.id · `token` UNIQUE · `expires_at` · `used_at`

## guests
Records for non-member visitors.
- `id` · `full_name` · `host_member_id` → members.id · `session_id` → sessions.id
- `check_in_at` · `recorded_by` → users.id

## audit_log
Every system action ever performed (auto-maintained, never deleted).
- `id` · `user_id` → users.id · `action` · `target_type` · `target_id`
- `details` (JSON string) · `created_at`
