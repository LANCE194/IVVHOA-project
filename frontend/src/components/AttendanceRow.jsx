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

export default function AttendanceRow({ record }) {
  return (
    <tr style={{ borderBottom: '1px solid var(--ivgva-border)' }}>
      <td style={{ ...ellipsisCell, fontWeight: 600 }} title={record.full_name}>{record.full_name}</td>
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