// The web app and the desktop app are both served by the backend itself, so
// the API lives on the same origin under /api (in development Vite proxies
// /api to the backend). Set VITE_API_BASE_URL only if the frontend is hosted
// separately from the API.
export const BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api';

const TOKEN_KEY = 'ivgva_token';

function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

// Lets AuthContext react to an expired/revoked session or a required
// password change, wherever in the app the request was made.
function emitAuthEvent(type, detail) {
  window.dispatchEvent(new CustomEvent(type, { detail }));
}

function handleAuthFailure(res, data) {
  // 401: session expired/revoked. WRONG_PORTAL: an officer session on the
  // member website (or a member on the officers' desktop app).
  if ((res.status === 401 || (res.status === 403 && data.code === 'WRONG_PORTAL')) && getToken()) {
    clearToken();
    emitAuthEvent('auth:expired', { message: data.error });
  } else if (res.status === 403 && data.code === 'PASSWORD_CHANGE_REQUIRED') {
    emitAuthEvent('auth:password-change-required', {});
  }
}

export class ApiError extends Error {
  constructor(message, status, data) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

async function request(path, { method = 'GET', body, auth = true } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (auth) {
    const token = getToken();
    if (token) headers.Authorization = `Bearer ${token}`;
  }

  let res;
  try {
    res = await fetch(`${BASE_URL}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined
    });
  } catch {
    throw new ApiError('Cannot reach the server. Check your connection and try again.', 0, { offline: true });
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (auth) handleAuthFailure(res, data);
    throw new ApiError(data.error || `Request failed (${res.status})`, res.status, data);
  }
  return data;
}

// The report CSV endpoints are protected by authGuard just like every other
// route, so they need the Bearer token attached. A plain `fetch(url)` or an
// `<a href={url}>` link (as used before) has no way to send that header and
// will always come back 401/403 — which is why the download silently failed.
// This helper fetches the file *with* auth and hands back a Blob the caller
// can turn into a real browser download.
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
    } catch {
      // response wasn't JSON (e.g. it was actually the CSV) — ignore
    }
    throw new Error(message);
  }
  return res.blob();
}

// Same as requestBlob, but also hands back the filename the server
// suggested via Content-Disposition — used for backup export, where the
// filename is timestamped server-side rather than built from known params.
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
    } catch {
      // response wasn't JSON — ignore
    }
    throw new Error(message);
  }
  const filename = filenameFromContentDisposition(res, fallbackName);
  const blob = await res.blob();
  return { blob, filename };
}

// Triggers an actual browser "Save As" download for a Blob, using a
// throwaway <a download> element, then cleans up the object URL.
export function saveBlob(blob, filename) {
  const blobUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(blobUrl);
}

// Extracts a filename from a Content-Disposition header if present,
// falling back to a generic name otherwise.
function filenameFromContentDisposition(res, fallback) {
  const header = res.headers.get('Content-Disposition') || '';
  const match = header.match(/filename="?([^";]+)"?/);
  return match ? match[1] : fallback;
}

// Uploads a File object as multipart/form-data — deliberately NOT using
// the shared `request()` helper above, since that always sets
// Content-Type: application/json, which would break a file upload. The
// browser sets the correct multipart boundary automatically as long as
// we don't set Content-Type ourselves.
async function requestUpload(path, file, fieldName) {
  const headers = {};
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  const formData = new FormData();
  formData.append(fieldName, file);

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

// Multipart POST with extra text fields (chat messages with attachments).
async function requestForm(path, fields, files = [], fieldName = 'files') {
  const headers = {};
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  const formData = new FormData();
  for (const [k, v] of Object.entries(fields)) if (v !== undefined && v !== null && v !== '') formData.append(k, v);
  for (const f of files) formData.append(fieldName, f, f.name);
  let res;
  try {
    res = await fetch(`${BASE_URL}${path}`, { method: 'POST', headers, body: formData });
  } catch {
    throw new ApiError('Cannot reach the server. Check your connection and try again.', 0, { offline: true });
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    handleAuthFailure(res, data);
    throw new ApiError(data.error || `Upload failed (${res.status})`, res.status, data);
  }
  return data;
}

// Chat attachments need the Bearer token, so they are fetched as blobs and
// shown through object URLs (cached for the page's lifetime).
const fileUrlCache = new Map();
export async function messengerFileUrl(fileId) {
  if (fileUrlCache.has(fileId)) return fileUrlCache.get(fileId);
  const promise = requestBlob(`/messenger/files/${encodeURIComponent(fileId)}`).then((blob) => URL.createObjectURL(blob));
  fileUrlCache.set(fileId, promise);
  promise.catch(() => fileUrlCache.delete(fileId));
  return promise;
}
export async function downloadMessengerFile(fileId, filename) {
  const blob = await requestBlob(`/messenger/files/${encodeURIComponent(fileId)}?download=1`);
  saveBlob(blob, filename);
}

const enc = encodeURIComponent;

export const api = {
  health: () => request('/health', { auth: false }),
  setupStatus: () => request('/setup/status', { auth: false }),
  runSetup: (payload) => request('/setup', { method: 'POST', body: payload, auth: false }),

  // `login` is a username or an email address.
  login: (login, password) => request('/auth/login', { method: 'POST', body: { login, password }, auth: false }),
  me: () => request('/auth/me'),
  changePassword: (currentPassword, newPassword) =>
    request('/auth/change-password', { method: 'POST', body: { currentPassword, newPassword } }),

  listUsers: () => request('/users'),
  createUser: (user) => request('/users', { method: 'POST', body: user }),
  createMemberLogins: (memberIds = 'all') => request('/users/member-logins', { method: 'POST', body: { memberIds } }),
  updateUser: (id, fields) => request(`/users/${id}`, { method: 'PUT', body: fields }),
  resetUserPassword: (id, newPassword) => request(`/users/${id}/reset-password`, { method: 'POST', body: { newPassword } }),
  unlockUser: (id) => request(`/users/${id}/unlock`, { method: 'POST' }),

  syncStatus: () => request('/sync/status'),
  syncNow: () => request('/sync/now', { method: 'POST' }),
  configureSync: (url, authToken) => request('/sync/config', { method: 'PUT', body: { url, authToken } }),
  disableSync: () => request('/sync/config', { method: 'DELETE' }),

  getDraft: (key) => request(`/temp/drafts/${encodeURIComponent(key)}`),
  saveDraft: (key, value) => request(`/temp/drafts/${encodeURIComponent(key)}`, { method: 'PUT', body: { value } }),
  deleteDraft: (key) => request(`/temp/drafts/${encodeURIComponent(key)}`, { method: 'DELETE' }),
  tempStats: () => request('/temp/stats'),
  runCleanup: () => request('/temp/cleanup', { method: 'POST' }),
  syncOfflineScans: (scans) => request('/backup/sync', { method: 'POST', body: { scans } }),
  logout: () => request('/auth/logout', { method: 'POST' }),
  forgotPassword: (email) => request('/password/forgot', { method: 'POST', body: { email }, auth: false }),
  resetPassword: (token, newPassword) => request('/password/reset', { method: 'POST', body: { token, newPassword }, auth: false }),

  listMembers: () => request('/members'),
  getMember: (id) => request(`/members/${id}`),
  createMember: (member) => request('/members', { method: 'POST', body: member }),
  updateMember: (id, fields) => request(`/members/${id}`, { method: 'PUT', body: fields }),
  deleteMember: (id) => request(`/members/${id}`, { method: 'DELETE' }),
  deleteAllMembers: () => request('/members', { method: 'DELETE', body: { confirm: true } }),
  importMembers: (file, { dryRun = false } = {}) => requestUpload(`/members/import${dryRun ? '?dryRun=true' : ''}`, file, 'file'),
  downloadImportTemplate: () => requestBlob('/members/import/template').then((blob) => saveBlob(blob, 'members-import-template.csv')),

  generateQr: (memberId) => request(`/qrcodes/member/${memberId}/generate`, { method: 'POST' }),
  renewQr: (memberId) => request(`/qrcodes/member/${memberId}/renew`, { method: 'POST' }),
  getQr: (memberId) => request(`/qrcodes/member/${memberId}`),
  deliverQr: (memberId, channel) => request(`/qr-delivery/member/${memberId}`, { method: 'POST', body: { channel } }),
  emailAllQr: () => request('/qr-delivery/all', { method: 'POST' }),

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

  listGuests: (sessionId) => request(`/guests/session/${sessionId}`),
  logGuest: (fullName, sessionId, hostMemberId) => request('/guests', { method: 'POST', body: { fullName, sessionId, hostMemberId } }),

  listPenalties: ({ status, sessionId } = {}) => {
    const params = [];
    if (status) params.push(`status=${status}`);
    if (sessionId) params.push(`sessionId=${sessionId}`);
    return request(`/payments/penalties${params.length ? `?${params.join('&')}` : ''}`);
  },
  sessionAbsences: (sessionId) => request(`/payments/penalties/session/${sessionId}/absences`),
  memberAttendance: (memberId) => request(`/attendance/member/${memberId}`),
  memberPenalties: (memberId) => request(`/payments/penalties/member/${memberId}`),
  createPenalty: (penalty) => request('/payments/penalties', { method: 'POST', body: penalty }),
  deletePenalty: (id) => request(`/payments/penalties/${id}`, { method: 'DELETE' }),
  waivePenalty: (id, reason) => request(`/payments/penalties/${id}/waive`, { method: 'POST', body: { reason } }),
  recordPayment: (payment) => request('/payments', { method: 'POST', body: payment }),

  // Kept for building the underlying path (e.g. for the PDF generator, which
  // re-fetches the same CSV), but note this is NOT a safe link to hand to an
  // <a href>/target="_blank" — it has no auth token attached.
  reportAttendanceUrl: (params = {}) => `${BASE_URL}/reports/attendance?format=csv&${new URLSearchParams(params)}`,
  reportPenaltiesUrl: () => `${BASE_URL}/reports/penalties?format=csv`,

  // Authenticated downloads — use these from the UI instead of a raw <a href>.
  downloadAttendanceCsv: (params = {}) =>
    requestBlob(`/reports/attendance?format=csv&${new URLSearchParams(params)}`)
      .then((blob) => saveBlob(blob, params.sessionId ? `attendance-report-${params.sessionId}.csv` : 'attendance-report.csv')),
  downloadPenaltiesCsv: () =>
    requestBlob('/reports/penalties?format=csv').then((blob) => saveBlob(blob, 'penalties-report.csv')),


  analyticsMonthly: (year, month) => request(`/analytics/monthly?year=${year}&month=${month}`),
  analyticsYearly: (year) => request(`/analytics/yearly?year=${year}`),


  listArchives: () => request('/archive'),
  archiveSession: (sessionId) => request(`/archive/${sessionId}`, { method: 'POST' }),
  restoreSession: (sessionId) => request(`/archive/${sessionId}/restore`, { method: 'POST' }),
  deleteArchive: (archiveId) => request(`/archive/${archiveId}`, { method: 'DELETE' }),
  runAutoArchive: () => request('/archive/run-auto', { method: 'POST' }),

  notificationStatus: () => request('/notifications/status'),
  testEmail: (to) => request('/notifications/test-email', { method: 'POST', body: { to } }),
  messengerQrAll: () => request('/qr-delivery/all-messenger', { method: 'POST' }),

  // Messenger (replaces SMS)
  messenger: {
    poll: (since) => request(`/messenger/poll${since != null ? `?since=${since}` : ''}`),
    unread: () => request('/messenger/unread'),
    meta: () => request('/messenger/reactions'),
    contacts: () => request('/messenger/contacts'),
    conversations: () => request('/messenger/conversations'),
    conversation: (id) => request(`/messenger/conversations/${enc(id)}`),
    openDirect: (userId) => request('/messenger/conversations', { method: 'POST', body: { type: 'direct', userId } }),
    createGroup: (name, userIds) => request('/messenger/conversations', { method: 'POST', body: { type: 'group', name, userIds } }),
    updateConversation: (id, fields) => request(`/messenger/conversations/${enc(id)}`, { method: 'PATCH', body: fields }),
    deleteGroup: (id) => request(`/messenger/conversations/${enc(id)}`, { method: 'DELETE' }),
    clear: (id) => request(`/messenger/conversations/${enc(id)}/clear`, { method: 'POST' }),
    markRead: (id) => request(`/messenger/conversations/${enc(id)}/read`, { method: 'POST' }),
    addMembers: (id, userIds) => request(`/messenger/conversations/${enc(id)}/members`, { method: 'POST', body: { userIds } }),
    removeMember: (id, userId) => request(`/messenger/conversations/${enc(id)}/members/${enc(userId)}`, { method: 'DELETE' }),
    setMemberRole: (id, userId, role) => request(`/messenger/conversations/${enc(id)}/members/${enc(userId)}/role`, { method: 'PUT', body: { role } }),
    messages: (id, before) => request(`/messenger/conversations/${enc(id)}/messages${before ? `?before=${enc(before)}` : ''}`),
    pinned: (id) => request(`/messenger/conversations/${enc(id)}/pinned`),
    search: (id, q) => request(`/messenger/conversations/${enc(id)}/search?q=${enc(q)}`),
    files: (id) => request(`/messenger/conversations/${enc(id)}/files`),
    send: (id, { body, replyToId, files }) => requestForm(`/messenger/conversations/${enc(id)}/messages`, { body, replyToId }, files || []),
    edit: (messageId, body) => request(`/messenger/messages/${enc(messageId)}`, { method: 'PATCH', body: { body } }),
    unsend: (messageId) => request(`/messenger/messages/${enc(messageId)}/unsend`, { method: 'POST' }),
    remove: (messageId) => request(`/messenger/messages/${enc(messageId)}/remove`, { method: 'POST' }),
    hide: (messageId) => request(`/messenger/messages/${enc(messageId)}/hide`, { method: 'POST' }),
    pin: (messageId) => request(`/messenger/messages/${enc(messageId)}/pin`, { method: 'POST' }),
    unpin: (messageId) => request(`/messenger/messages/${enc(messageId)}/unpin`, { method: 'POST' }),
    react: (messageId, emoji) => request(`/messenger/messages/${enc(messageId)}/react`, { method: 'POST', body: { emoji } }),
    forward: (messageId, conversationIds) => request(`/messenger/messages/${enc(messageId)}/forward`, { method: 'POST', body: { conversationIds } })
  },

  runBackup: () => request('/backup/run', { method: 'POST' }),
  listBackups: () => request('/backup/list'),
  exportBackup: () =>
    requestBlobWithFilename('/backup/export', 'ivvhoa-backup.xlsx')
      .then(({ blob, filename }) => saveBlob(blob, filename)),
  importBackup: (file) => requestUpload('/backup/import', file, 'backupFile'),
  importDatabase: (file) => requestUpload('/backup/import-database', file, 'database'),

  getSettings: () => request('/settings'),
  updateSettings: (settings) => request('/settings', { method: 'PUT', body: settings }),

  // Member self-service
  myAttendance: () => request('/me/attendance'),
  myPenalties: () => request('/me/penalties'),
  myPayments: () => request('/me/payments'),
  myQr: () => request('/me/qr'),
  myCalendar: () => request('/me/calendar'),
  myProfile: () => request('/me/profile')
};

export function saveToken(token) {
  localStorage.setItem(TOKEN_KEY, token);
}
export function clearToken() {
  localStorage.removeItem(TOKEN_KEY);
}
export { getToken };
