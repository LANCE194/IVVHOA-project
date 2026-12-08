import React from 'react';
import PenaltyBadge from './PenaltyBadge.jsx';

const ellipsisCell = {
  padding: '12px 14px',
  verticalAlign: 'middle',
  whiteSpace: 'nowrap',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  fontFamily: 'var(--font-body)',
  fontSize: 14,
  color: 'var(--ivgva-navy)'
};

const badge = (bg) => ({ background: bg, color: '#fff', borderRadius: 4, padding: '0 5px', marginRight: 6, fontSize: 10, fontWeight: 700, letterSpacing: 0.4 });

export default function AttendanceRow({ record }) {
  return (
    <tr style={{ borderBottom: '1px solid var(--ivgva-border)' }}>
      <td style={{ ...ellipsisCell, fontWeight: 600 }} title={record.attendee_type === 'proxy' ? `${record.full_name} — attended by proxy ${record.attendee_name}` : record.full_name}>
        {record.full_name}
        {(record.attendee_type === 'proxy' || record.verified_by === 'face' || record.verified_by === 'override') && (
          <div style={{ fontSize: 11, fontWeight: 500, color: 'var(--ivgva-gray)', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {record.attendee_type === 'proxy' && <span style={badge('#7c3aed')}>PROXY</span>}
            {record.attendee_type === 'proxy' && <span style={{ marginRight: 6 }}>{record.attendee_name}</span>}
            {record.verified_by === 'face' && <span style={badge('#15803d')}>FACE ✓</span>}
            {record.verified_by === 'override' && <span style={badge('#b45309')}>NO FACE</span>}
          </div>
        )}
      </td>
      <td style={{ ...ellipsisCell, color: 'var(--ivgva-gray)' }} title={record.address || ''}>
        {record.address || '—'}
      </td>
      <td style={{ ...ellipsisCell, whiteSpace: 'nowrap' }}>
        {record.check_in_at ? new Date(record.check_in_at).toLocaleTimeString() : '—'}
      </td>
      <td style={{ ...ellipsisCell, whiteSpace: 'nowrap' }}>
        {record.check_out_at ? new Date(record.check_out_at).toLocaleTimeString() : '—'}
      </td>
      <td style={{ padding: '12px 14px', verticalAlign: 'middle' }}>
        <PenaltyBadge status={record.status} />
      </td>
    </tr>
  );
}