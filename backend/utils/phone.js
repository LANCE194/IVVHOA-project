// Normalises a Philippine mobile number to 09XXXXXXXXX (null when invalid).
export function normalizePhPhone(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (/^09\d{9}$/.test(digits)) return digits;
  if (/^639\d{9}$/.test(digits)) return `0${digits.slice(2)}`;
  if (/^9\d{9}$/.test(digits)) return `0${digits}`;
  return null;
}
