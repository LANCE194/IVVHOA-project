import React, { useEffect, useState } from 'react';
import { BASE_URL } from '../api/client.js';

// Friendly labels for known detail keys. Anything not listed here falls
// back to a humanized version of the raw key (e.g. "checkInAt" -> "Check In At").
const KEY_LABELS = {
  sessionId: 'Session',
  memberId: 'Member',
  targetId: 'Target',
  status: 'Status',
  amount: 'Amount',
  reason: 'Reason',
  role: 'Role',
  email: 'Email',
  method: 'Method',
  referenceNo: 'Reference No.'
};

// Splits camelCase ("sessionId"), snake_case ("penalty_late_amount"), and
// kebab-case into individual words, then title-cases each one.
function humanizeKey(key) {
  if (KEY_LABELS[key]) return KEY_LABELS[key];
  const words = key
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2') // camelCase -> camel Case
    .replace(/[_-]+/g, ' ')                  // snake_case / kebab-case -> spaces
    .trim()
    .split(/\s+/);
  return words.map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(' ');
}

// Fields whose values should never be shown in plain text.
const SENSITIVE_KEY_PATTERN = /pass|secret|token|api[_-]?key/i;

// UUIDs are long and add noise — show a short version with the full
// value available on hover.
function isUuid(value) {
  return typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

function formatValue(key, value) {
  if (SENSITIVE_KEY_PATTERN.test(key)) {
    return <span title="Hidden for security">••••••••</span>;
  }
  if (typeof value === 'boolean') {
    return value ? 'Yes' : 'No';
  }
  if (typeof value === 'string' && (value === 'true' || value === 'false')) {
    return value === 'true' ? 'Yes' : 'No';
  }
  if (isUuid(value)) {
    return (
      <span title={value} style={{ borderBottom: '1px dotted var(--ivgva-muted)', cursor: 'help' }}>
        {value.slice(0, 8)}
      </span>
    );
  }
  if (typeof value === 'string') {
    return value.charAt(0).toUpperCase() + value.slice(1);
  }
  return String(value);
}

// Every audit entry — whether it's a single check-in event or a full
// settings update — renders as an aligned label/value list so the level
// of detail is consistent no matter how many fields there are.
function StackedDetails({ entries }) {
  return (
    <dl style={{ margin: 0, display: 'grid', gridTemplateColumns: 'auto 1fr', rowGap: 3, columnGap: 10 }}>
      {entries.map(([key, value]) => (
        <React.Fragment key={key}>
          <dt style={{ color: 'var(--ivgva-muted)', fontWeight: 600 }}>{humanizeKey(key)}:</dt>
          <dd style={{ margin: 0 }}>{formatValue(key, value)}</dd>
        </React.Fragment>
      ))}
    </dl>
  );
}

function DetailsText({ details }) {
  if (!details) return <span style={{ color: 'var(--ivgva-muted)' }}>—</span>;

  let parsed;
  try {
    parsed = JSON.parse(details);
  } catch {
    return <span>{details}</span>;
  }

  const entries = Object.entries(parsed).filter(([, v]) => v !== null && v !== undefined && v !== '');
  if (entries.length === 0) return <span style={{ color: 'var(--ivgva-muted)' }}>—</span>;

  return <StackedDetails entries={entries} />;
}

export default function AuditLog() {
  const [logs, setLogs] = useState([]);
  const [error, setError] = useState(null);

  useEffect(() => {
    fetch(`${BASE_URL}/audit`, { headers: { Authorization: `Bearer ${localStorage.getItem('ivgva_token')}` } })
      .then((r) => r.json())
      .then((d) => setLogs(d.logs || []))
      .catch((e) => setError(e.message));
  }, []);

  return (
    <div style={{ padding: 24, maxWidth: 1000, margin: '0 auto' }}>
      <h1>Audit Log</h1>
      {error && <p style={{ color: 'var(--ivgva-red)' }}>{error}</p>}
      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <table style={{ width: '100%', tableLayout: 'fixed', borderCollapse: 'collapse', fontSize: 13 }}>
          <colgroup>
            <col style={{ width: '18%' }} />
            <col style={{ width: '16%' }} />
            <col style={{ width: '14%' }} />
            <col style={{ width: '52%' }} />
          </colgroup>
          <thead>
            <tr style={{ textAlign: 'left', borderBottom: '2px solid var(--ivgva-border)' }}>
              <th style={{ padding: '10px 12px' }}>Time</th>
              <th style={{ padding: '10px 12px' }}>Action</th>
              <th style={{ padding: '10px 12px' }}>Target</th>
              <th style={{ padding: '10px 12px' }}>Details</th>
            </tr>
          </thead>
          <tbody>
            {logs.map((l) => (
              <tr key={l.id} style={{ borderBottom: '1px solid var(--ivgva-border)' }}>
                <td style={{ padding: '10px 12px', color: 'var(--ivgva-muted)', whiteSpace: 'nowrap', verticalAlign: 'top' }}>
                  {new Date(l.created_at).toLocaleString()}
                </td>
                <td style={{ padding: '10px 12px', fontWeight: 600, verticalAlign: 'top', overflowWrap: 'break-word' }}>
                  {humanizeKey(l.action)}
                </td>
                <td style={{ padding: '10px 12px', verticalAlign: 'top', overflowWrap: 'break-word' }}>
                  {l.target_type ? humanizeKey(l.target_type) : '—'}
                </td>
                <td style={{ padding: '10px 12px', color: 'var(--ivgva-muted)', fontSize: 12, verticalAlign: 'top', overflowWrap: 'break-word' }}>
                  <DetailsText details={l.details} />
                </td>
              </tr>
            ))}
            {logs.length === 0 && (
              <tr><td colSpan={4} style={{ padding: 16, color: 'var(--ivgva-muted)' }}>No audit records yet.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}