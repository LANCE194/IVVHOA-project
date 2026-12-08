import React from 'react';
import PenaltyBadge from './PenaltyBadge.jsx';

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

export default function MemberProfileContent({ member, attendance, penalties, balance }) {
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

      <div style={{ display: 'grid', gridTemplateColumns: `repeat(auto-fit, minmax(160px, 1fr))`, gap: 12, marginBottom: 20 }}>
        <StatCard label="Sessions" value={attendance.length} tone="green" />
        <StatCard label="Attendance Rate" value={`${rate}%`} tone="green" />
        {penalties && <StatCard label="Outstanding Balance" value={`₱${balance}`} tone={balance > 0 ? 'red' : 'green'} />}
      </div>

      <h4 style={{ ...SECTION_HEADER_STYLE, marginBottom: 12 }}>Attendance History</h4>
      <div style={{ ...SECTION_STYLE, padding: 0, marginBottom: 20, overflow: 'hidden' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
          <thead>
            <tr style={{ textAlign: 'left', background: 'var(--ivgva-surface-muted)' }}>
              <th style={{ padding: '10px 12px' }}>Session</th>
              <th style={{ padding: '10px 12px' }}>Check In</th>
              <th style={{ padding: '10px 12px' }}>Check Out</th>
              <th style={{ padding: '10px 12px' }}>Status</th>
            </tr>
          </thead>
          <tbody>
            {attendance.map((a, index) => (
              <tr key={a.id} style={{ borderBottom: '1px solid var(--ivgva-border)', background: index % 2 ? 'var(--ivgva-panel-muted)' : 'transparent' }}>
                <td style={{ padding: '10px 12px' }}>{a.session_name || a.session_id}</td>
                <td style={{ padding: '10px 12px' }}>{a.check_in_at ? new Date(a.check_in_at).toLocaleString() : '—'}</td>
                <td style={{ padding: '10px 12px' }}>{a.check_out_at ? new Date(a.check_out_at).toLocaleString() : '—'}</td>
                <td style={{ padding: '10px 12px' }}><PenaltyBadge status={a.status} /></td>
              </tr>
            ))}
            {attendance.length === 0 && <tr><td colSpan={4} style={{ padding: 16, color: 'var(--ivgva-muted)' }}>No records yet.</td></tr>}
          </tbody>
        </table>
      </div>

      {penalties && (<>
      <h4 style={{ ...SECTION_HEADER_STYLE, marginBottom: 12 }}>Penalties</h4>
      <div style={{ ...SECTION_STYLE, padding: 0, overflow: 'hidden' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
          <thead>
            <tr style={{ textAlign: 'left', background: 'var(--ivgva-surface-muted)' }}>
              <th style={{ padding: '10px 12px' }}>Reason</th>
              <th style={{ padding: '10px 12px' }}>Amount</th>
              <th style={{ padding: '10px 12px' }}>Paid</th>
              <th style={{ padding: '10px 12px' }}>Status</th>
            </tr>
          </thead>
          <tbody>
            {penalties.map((p, index) => (
              <tr key={p.id} style={{ borderBottom: '1px solid var(--ivgva-border)', background: index % 2 ? 'var(--ivgva-panel-muted)' : 'transparent' }}>
                <td style={{ padding: '10px 12px', textTransform: 'capitalize' }}>{p.reason}</td>
                <td style={{ padding: '10px 12px' }}>₱{p.amount}</td>
                <td style={{ padding: '10px 12px' }}>₱{p.amount_paid}</td>
                <td style={{ padding: '10px 12px' }}><PenaltyBadge status={p.status === 'paid' || p.status === 'waived' ? 'present' : p.status === 'partial' ? 'late' : 'absent'} /></td>
              </tr>
            ))}
            {penalties.length === 0 && <tr><td colSpan={4} style={{ padding: 16, color: 'var(--ivgva-muted)' }}>No penalties.</td></tr>}
          </tbody>
        </table>
      </div>
      </>)}
    </div>
  );
}