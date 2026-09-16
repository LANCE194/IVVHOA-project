# Payment Policy — IVGVA AttendTrack

## Penalty amounts
Configured in `backend/.env`:
- `PENALTY_LATE_AMOUNT` — default ₱50 per late attendance
- `PENALTY_ABSENT_AMOUNT` — default ₱150 per absent member

## How penalties are charged
- **Late**: charged automatically when a member checks in after the session's check-in window closes.
- **Absent**: charged automatically when a session is closed and the member has no check-in record.
- **Manual**: admin can create a penalty directly from the Penalties page for any other reason.

## Accepted payment methods
Cash · GCash · Bank transfer · Check · Other

## Settlement rules
- Full or partial payments are accepted. A penalty is marked **Partial** until the full amount is paid.
- Overpayment is not allowed — the system rejects amounts exceeding the remaining balance.
- A penalty marked **Waived** by the Admin is exempt from payment.
- Overdue threshold: penalties unpaid after `PAYMENT_OVERDUE_DAYS` (default 30) are flagged in the penalty report.

## Receipts
Every payment is logged with the method, reference number, amount, and timestamp. This log is permanent. Members can view their own payments on the **My Payments** page of the member portal.
