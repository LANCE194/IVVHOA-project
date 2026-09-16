export const BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:4000/api';

function getToken() {
  return localStorage.getItem('ivgva_token');
}

async function request(path, { method = 'GET', body, auth = true } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (auth) {
    const token = getToken();
    if (token) headers.Authorization = `Bearer ${token}`;
  }
  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

async function requestBlob(path) {
  const headers = {};
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${BASE_URL}${path}`, { method: 'GET', headers });
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      if (data.error) message = data.error;
    } catch {}
    throw new Error(message);
  }
  return res.blob();
}

async function requestBlobWithFilename(path, fallbackName) {
  const headers = {};
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${BASE_URL}${path}`, { method: 'GET', headers });
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      if (data.error) message = data.error;
    } catch {}
    throw new Error(message);
  }
  const filename = filenameFromContentDisposition(res, fallbackName);
  const blob = await res.blob();
  return { blob, filename };
}

function saveBlob(blob, filename) {
  const safeName = (filename || '').trim() || 'download';
  const blobUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = safeName;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
}

function filenameFromContentDisposition(res, fallback) {
  const header = res.headers.get('Content-Disposition') || '';
  const safeFallback = (fallback || '').trim() || 'download';
  // RFC 5987: filename*=UTF-8''encoded-name (used by Express res.download for unicode/spaces)
  const starMatch = header.match(/filename\*\s*=\s*UTF-8''([^;]+)/i);
  if (starMatch) {
    try {
      const decoded = decodeURIComponent(starMatch[1].replace(/^"|"$/g, '').trim());
      if (decoded) return decoded;
    } catch {}
  }
  const match = header.match(/filename="?([^";]+)"?/);
  if (match && match[1].trim()) return match[1].trim();
  return safeFallback;
}

async function requestUpload(path, file, fieldName, extraFields = {}) {
  const headers = {};
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  const formData = new FormData();
  formData.append(fieldName, file);
  for (const [key, value] of Object.entries(extraFields)) {
    if (value !== undefined && value !== null && value !== '') formData.append(key, value);
  }
  const res = await fetch(`${BASE_URL}${path}`, {
    method: 'POST',
    headers,
    body: formData,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Upload failed (${res.status})`);
  }
  return data;
}

export const api = {
  login: (email, password) => request('/auth/login', { method: 'POST', body: { email, password }, auth: false }),
  me: () => request('/auth/me'),
  logout: () => request('/auth/logout', { method: 'POST' }),
  forgotPassword: (email) => request('/password/forgot', { method: 'POST', body: { email }, auth: false }),
  resetPassword: (token, newPassword) => request('/password/reset', { method: 'POST', body: { token, newPassword }, auth: false }),
  listMembers: () => request('/members'),
  getMember: (id) => request(`/members/${id}`),
  createMember: (member) => request('/members', { method: 'POST', body: member }),
  updateMember: (id, fields) => request(`/members/${id}`, { method: 'PUT', body: fields }),
  deleteMember: (id) => request(`/members/${id}`, { method: 'DELETE' }),
  deleteAllMembers: () => request('/members', { method: 'DELETE', body: { confirm: true } }),
  generateQr: (memberId) => request(`/qrcodes/member/${memberId}/generate`, { method: 'POST' }),
  renewQr: (memberId) => request(`/qrcodes/member/${memberId}/renew`, { method: 'POST' }),
  getQr: (memberId) => request(`/qrcodes/member/${memberId}`),
  deliverQr: (memberId, channel) => request(`/qr-delivery/member/${memberId}`, { method: 'POST', body: { channel } }),
  listSessions: () => request('/sessions'),
  getSession: (id) => request(`/sessions/${id}`),
  createSession: (session) => request('/sessions', { method: 'POST', body: session }),
  updateSession: (id, fields) => request(`/sessions/${id}`, { method: 'PUT', body: fields }),
  deleteSession: (id) => request(`/sessions/${id}`, { method: 'DELETE' }),
  openSession: (id) => request(`/sessions/${id}/open`, { method: 'POST' }),
  closeSession: (id) => request(`/sessions/${id}/close`, { method: 'POST' }),
  deleteAllSessions: () => request('/sessions', { method: 'DELETE', body: { confirm: true } }),
  liveAttendance: (sessionId) => request(`/attendance/session/${sessionId}`),
  checkIn: (sessionId, qrValue) => request('/attendance/check-in', { method: 'POST', body: { sessionId, qrValue } }),
  checkOut: (sessionId, qrValue) => request('/attendance/check-out', { method: 'POST', body: { sessionId, qrValue } }),
  updateAttendanceRecord: (id, fields) => request(`/attendance/${id}`, { method: 'PUT', body: fields }),
  deleteAttendanceRecord: (id) => request(`/attendance/${id}`, { method: 'DELETE' }),
  listPenalties: ({ sessionId } = {}) => {
    const params = [];
    if (sessionId) params.push(`sessionId=${sessionId}`);
    return request(`/payments/penalties${params.length ? `?${params.join('&')}` : ''}`);
  },
  penaltyPayments: (ids) => request(`/payments/penalties/payments?ids=${ids.join(',')}`),
  voidPenaltyPayment: (id) => request(`/payments/penalties/payments/${id}`, { method: 'DELETE' }),
  sessionAbsences: (sessionId) => request(`/payments/penalties/session/${sessionId}/absences`),
  memberAttendance: (memberId) => request(`/attendance/member/${memberId}`),
  memberPenalties: (memberId) => request(`/payments/penalties/member/${memberId}`),
  memberUnpaidPenalties: (memberId) => request(`/payments/penalties/member/${memberId}/unpaid`),
  penaltySummary: (memberId, sessionId) => request(`/payments/penalties/summary?memberId=${memberId}&sessionId=${sessionId}`),
  createPenalty: (penalty) => request('/payments/penalties', { method: 'POST', body: penalty }),
  payPenalty: (id, payment) => request(`/payments/penalties/${id}/pay`, { method: 'POST', body: payment }),
  deletePenalty: (id) => request(`/payments/penalties/${id}`, { method: 'DELETE' }),
  waivePenalty: (id, reason) => request(`/payments/penalties/${id}/waive`, { method: 'POST', body: { reason } }),
  voidPenalty: (id, reason) => request(`/payments/penalties/${id}/waive`, { method: 'POST', body: { reason } }),
  listPurposes: () => request('/contribution-purposes'),
  createPurpose: (purpose) => request('/contribution-purposes', { method: 'POST', body: purpose }),
  archivePurpose: (id) => request(`/contribution-purposes/${id}/archive`, { method: 'POST' }),
  updatePurpose: (id, fields) => request(`/contribution-purposes/${id}`, { method: 'PUT', body: fields }),
  deletePurpose: (id) => request(`/contribution-purposes/${id}`, { method: 'DELETE' }),
  listContributions: () => request('/contributions'),
  memberContributions: (memberId) => request(`/contributions/member/${memberId}`),
  memberPurposeContributions: (memberId, purposeName) =>
    request(`/contributions/member/${memberId}/purpose/${encodeURIComponent(purposeName)}`),
  createContribution: (contribution) => request('/contributions', { method: 'POST', body: contribution }),
  voidContribution: (id, reason) => request(`/contributions/${id}/void`, { method: 'POST', body: { reason } }),
  reportAttendanceUrl: (params = {}) => `${BASE_URL}/reports/attendance?format=csv&${new URLSearchParams(params)}`,
  reportPenaltiesUrl: (params = {}) => `${BASE_URL}/reports/penalties?format=csv&${new URLSearchParams(params)}`,
  reportContributionsUrl: (params = {}) => `${BASE_URL}/reports/contributions?format=csv&${new URLSearchParams(params)}`,
  downloadAttendanceCsv: (params = {}) =>
    requestBlob(`/reports/attendance?format=csv&${new URLSearchParams(params)}`)
      .then((blob) => {
        saveBlob(blob, params.sessionId ? `attendance-report-${params.sessionId}.csv` : 'attendance-report.csv');
        return blob;
      }),
  downloadPenaltiesCsv: (params = {}) =>
    requestBlob(`/reports/penalties?format=csv&${new URLSearchParams(params)}`).then((blob) => {
      saveBlob(blob, params.sessionId ? `penalties-report-${params.sessionId}.csv` : 'penalties-report.csv');
      return blob;
    }),
  downloadContributionsCsv: (params = {}) =>
    requestBlob(`/reports/contributions?format=csv&${new URLSearchParams(params)}`)
      .then((blob) => {
        saveBlob(blob, 'contributions-report.csv');
        return blob;
      }),
  analyticsMonthly: (year, month) => request(`/analytics/monthly?year=${year}&month=${month}`),
  analyticsYearly: (year) => request(`/analytics/yearly?year=${year}`),
  analyticsContributionsMonthly: (year, month) => request(`/analytics/contributions/monthly?year=${year}&month=${month}`),
  analyticsContributionsYearly: (year) => request(`/analytics/contributions/yearly?year=${year}`),
  listArchiveFiles: () => request('/archive/files'),
  uploadArchiveFile: (file, label) => requestUpload('/archive/files', file, 'archiveFile', { label }),
  archiveReportBlob: (blob, filename, label) => {
    const file = new File([blob], filename, { type: blob.type || 'application/octet-stream' });
    return requestUpload('/archive/files', file, 'archiveFile', { label });
  },
  downloadArchiveFile: (id, fallbackName) =>
    requestBlobWithFilename(`/archive/files/${id}/download`, fallbackName || `archive-${id}`).then(({ blob, filename }) => saveBlob(blob, filename)),
  deleteArchiveFile: (id) => request(`/archive/files/${id}`, { method: 'DELETE' }),
  sendSms: (memberIds, message) => request('/notifications/sms', { method: 'POST', body: { memberIds, message } }),
  runBackup: () => request('/backup/run', { method: 'POST' }),
  listBackups: () => request('/backup/list'),
  exportBackup: () =>
    requestBlobWithFilename('/backup/export', 'ivgva-backup.db')
      .then(({ blob, filename }) => saveBlob(blob, filename)),
  importBackup: (file) => requestUpload('/backup/import', file, 'backupFile'),
  getSettings: () => request('/settings'),
  updateSettings: (settings) => request('/settings', { method: 'PUT', body: settings }),
  treasurerDashboardSummary: () => request('/treasurer-dashboard/summary'),
  treasurerRecentTransactions: (limit = 10) => request(`/treasurer-dashboard/recent-transactions?limit=${limit}`),
};
export function saveToken(token) {
  localStorage.setItem('ivgva_token', token);
}
export function clearToken() {
  localStorage.removeItem('ivgva_token');
}
export { getToken };