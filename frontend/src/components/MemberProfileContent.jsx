import React from 'react';
import PenaltyBadge from './PenaltyBadge.jsx';

const PENALTY_STATUS_LABELS = {
  unpaid: 'Unpaid',
  partial: 'Partial',
  paid: 'Paid',
  waived: 'Waived',
};

function PenaltyStatusBadge({ status }) {
  const label = PENALTY_STATUS_LABELS[status] || 'Unpaid';
  const flatClass =
    status === 'paid'
      ? 'badge-flat badge-flat-success'
      : status === 'partial'
        ? 'badge-flat badge-flat-warning'
        : status === 'waived'
          ? 'badge-flat badge-flat-info'
          : 'badge-flat badge-flat-danger';
  return <span className={flatClass}>{label}</span>;
}

const SECTION_HEADER_STYLE = {
  fontSize: 11,
  fontWeight: 700,
  letterSpacing: 1.5,
  textTransform: 'uppercase',
  color: 'var(--ivgva-purple)',
  margin: 0
};

const SECTION_STYLE = {
  background: 'var(--ivgva-panel-muted)',
  border: '1px solid var(--ivgva-border)',
  borderRadius: 'var(--ivgva-radius-md)',
  padding: 16
};

const TABLE_WRAPPER_STYLE = {
  overflowX: 'auto',
  WebkitOverflowScrolling: 'touch'
};

const TABLE_STYLE = {
  width: '100%',
  borderCollapse: 'collapse',
  fontSize: 13,
  minWidth: 480
};

const TH_STYLE = {
  padding: '10px 12px',
  textAlign: 'left',
  fontWeight: 600,
  whiteSpace: 'nowrap'
};

const TD_STYLE = {
  padding: '10px 12px'
};

const EMPTY_ROW_STYLE = {
  padding: 16,
  color: 'var(--ivgva-muted)',
  textAlign: 'center'
};

function getInitials(fullName) {
  if (!fullName) return '?';
  return fullName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('');
}

function StatCard({ label, value, tone }) {
  const color = tone === 'red' ? 'var(--ivgva-red)' : 'var(--ivgva-purple)';
  return (
    <div style={{ ...SECTION_STYLE, textAlign: 'center' }}>
      <p style={{ margin: 0, fontSize: 12, color: 'var(--ivgva-muted)', textTransform: 'uppercase', letterSpacing: 0.5 }}>{label}</p>
      <p style={{ margin: '6px 0 0', fontSize: 28, fontWeight: 700, color }}>{value}</p>
    </div>
  );
}

function ProfileTable({ caption, columns, rows, emptyMessage, colSpan }) {
  return (
    <div style={TABLE_WRAPPER_STYLE}>
      <table style={TABLE_STYLE} aria-label={caption}>
        <thead>
          <tr style={{ textAlign: 'left', background: 'var(--ivgva-surface-muted)' }}>
            {columns.map((col) => (
              <th key={col} style={TH_STYLE} scope="col">{col}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows}
          {rows.length === 0 && (
            <tr><td colSpan={colSpan} style={EMPTY_ROW_STYLE}>{emptyMessage}</td></tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

export default function MemberProfileContent({ member, attendance, penalties, balance, contributions }) {
  const attended = attendance.filter((a) => a.status !== 'absent').length;
  const rate = attendance.length > 0 ? Math.round((attended / attendance.length) * 100) : 0;
  const isActive = member.status === 'active';

  return (
    <div>
      <div style={{ ...SECTION_STYLE, display: 'flex', alignItems: 'center', gap: 16, marginBottom: 20 }}>
        <div style={{
          width: 56,
          height: 56,
          borderRadius: '50%',
          background: 'var(--ivgva-purple)',
          color: '#06281F',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: 22,
          fontWeight: 700,
          flexShrink: 0
        }}>
          {getInitials(member.full_name)}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <h3 style={{ margin: 0, fontSize: 20 }}>{member.full_name}</h3>
            <span style={{
              fontSize: 12,
              fontWeight: 600,
              padding: '2px 10px',
              borderRadius: 999,
              background: isActive ? 'var(--ivgva-success-bg)' : 'var(--ivgva-surface-muted)',
              color: isActive ? 'var(--ivgva-success)' : 'var(--ivgva-muted)'
            }}>
              {isActive ? 'Active' : 'Inactive'}
            </span>
          </div>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--ivgva-muted)' }}>
            {[member.phone, member.email, member.address].filter(Boolean).join(' · ') || 'No contact details'}
          </p>
        </div>
      </div>

      <div role="group" aria-label="Member statistics" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 12, marginBottom: 20 }}>
        <StatCard label="Sessions" value={attendance.length} tone="green" />
        <StatCard label="Attendance Rate" value={`${rate}%`} tone="green" />
        {penalties && <StatCard label="Outstanding Balance" value={`₱${balance}`} tone={balance > 0 ? 'red' : 'green'} />}
      </div>

      <section aria-label="Attendance history" style={{ marginBottom: 20 }}>
        <h4 style={{ ...SECTION_HEADER_STYLE, marginBottom: 12 }}>Attendance History</h4>
        <div style={{ ...SECTION_STYLE, padding: 0, overflow: 'hidden' }}>
          <ProfileTable
            caption="Attendance history"
            columns={['Session', 'Check In', 'Check Out', 'Status']}
            colSpan={4}
            emptyMessage="No attendance records."
            rows={attendance.map((a, index) => (
              <tr key={a.id} style={{ borderBottom: '1px solid var(--ivgva-border)', background: index % 2 ? 'var(--ivgva-panel-muted)' : 'transparent' }}>
                <td style={TD_STYLE}>{a.session_name || a.session_id}</td>
                <td style={TD_STYLE}>{a.check_in_at ? new Date(a.check_in_at).toLocaleString() : '—'}</td>
                <td style={TD_STYLE}>{a.check_out_at ? new Date(a.check_out_at).toLocaleString() : '—'}</td>
                <td style={TD_STYLE}><PenaltyBadge status={a.status} /></td>
              </tr>
            ))}
          />
        </div>
      </section>

      {penalties && (
      <section aria-label="Penalties" style={{ marginBottom: 20 }}>
        <h4 style={{ ...SECTION_HEADER_STYLE, marginBottom: 12 }}>Penalties</h4>
        <div style={{ ...SECTION_STYLE, padding: 0, overflow: 'hidden' }}>
          <ProfileTable
            caption="Penalties"
            columns={['Reason', 'Amount', 'Paid', 'Status']}
            colSpan={4}
            emptyMessage="No penalties recorded."
            rows={penalties.map((p, index) => (
              <tr key={p.id} style={{ borderBottom: '1px solid var(--ivgva-border)', background: index % 2 ? 'var(--ivgva-panel-muted)' : 'transparent' }}>
                <td style={{ ...TD_STYLE, textTransform: 'capitalize' }}>{p.reason}</td>
                <td style={TD_STYLE}>₱{p.amount}</td>
                <td style={TD_STYLE}>₱{p.amount_paid}</td>
                <td style={TD_STYLE}><PenaltyStatusBadge status={p.status} /></td>
              </tr>
            ))}
          />
        </div>
      </section>
      )}

      {contributions && (
      <section aria-label="Contributions">
        <h4 style={{ ...SECTION_HEADER_STYLE, marginBottom: 12 }}>Contributions</h4>
        <div style={{ ...SECTION_STYLE, padding: 0, overflow: 'hidden' }}>
          <ProfileTable
            caption="Contributions"
            columns={['Purpose', 'Amount', 'Method', 'Reference No', 'Date']}
            colSpan={5}
            emptyMessage="No contributions recorded."
            rows={contributions.map((c, index) => (
              <tr key={c.id} style={{ borderBottom: '1px solid var(--ivgva-border)', background: index % 2 ? 'var(--ivgva-panel-muted)' : 'transparent' }}>
                <td style={TD_STYLE}>{c.purpose || '—'}</td>
                <td style={TD_STYLE}>₱{c.amount}</td>
                <td style={{ ...TD_STYLE, textTransform: 'capitalize' }}>{c.method}</td>
                <td style={TD_STYLE}>{c.reference_no || '—'}</td>
                <td style={TD_STYLE}>{new Date(c.created_at).toLocaleDateString()}</td>
              </tr>
            ))}
          />
        </div>
      </section>
      )}
    </div>
  );
}