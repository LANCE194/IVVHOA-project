// Philippine Standard Time is a fixed UTC+8 offset (no DST). Session times
// come from <input type="datetime-local"> as naive PH wall-clock strings, so
// "now" must be produced in the same naive format to compare against them.
const PH_OFFSET_MS = 8 * 60 * 60 * 1000;
const pad = (n) => String(n).padStart(2, '0');

export function nowPH() {
  const d = new Date(Date.now() + PH_OFFSET_MS);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
}

// Combines a session's date (from scheduled_start) with an "HH:MM" time to a
// real UTC epoch, so it can be compared with Date.now().
export function phTimeToUtcMs(scheduledStart, timeStr) {
  if (!scheduledStart || !timeStr) return NaN;
  const [datePart] = String(scheduledStart).replace(' ', 'T').split('T');
  const [y, mo, d] = datePart.split('-').map(Number);
  const [h = 0, mi = 0] = String(timeStr).split(':').map(Number);
  return Date.UTC(y, mo - 1, d, h, mi, 0) - PH_OFFSET_MS;
}

// Decides on-time vs late for a check-in happening at `nowMs`.
// Sessions without a time-in window are never late.
export function checkInStatus(session, nowMs = Date.now()) {
  const timeInEnd = phTimeToUtcMs(session.scheduled_start, session.time_in_end);
  if (Number.isNaN(timeInEnd)) return 'present';
  return nowMs > timeInEnd ? 'late' : 'present';
}

// "YYYY-MM-DD" range end made inclusive of the whole day.
export function endOfDay(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value} 23:59:59` : value;
}

export function monthRange(year, month) {
  const start = `${year}-${pad(month)}-01`;
  const nextY = month === 12 ? year + 1 : year;
  const nextM = month === 12 ? 1 : month + 1;
  return { start, end: `${nextY}-${pad(nextM)}-01` }; // end is exclusive
}
