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

export default function AttendanceRow({ record, onEdit, onUndo }) {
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
      <td style={{ padding: '12px 14px', verticalAlign: 'middle' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'nowrap' }}>
          <button
            className="btn-outline"
            style={{
              padding: '0.43em 0.86em', fontSize: '0.929em', lineHeight: 1.4, whiteSpace: 'nowrap',
              flexShrink: 0, minWidth: 44, minHeight: 32, textAlign: 'center', fontFamily: 'var(--font-display)'
            }}
            onClick={onEdit}
          >
            Edit
          </button>
          <button
            className="btn-outline"
            style={{
              padding: '0.43em 0.86em', fontSize: '0.929em', lineHeight: 1.4, whiteSpace: 'nowrap', flexShrink: 0,
              minWidth: 44, minHeight: 32, textAlign: 'center', fontFamily: 'var(--font-display)',
              color: 'var(--ivgva-danger)', borderColor: 'var(--ivgva-danger)'
            }}
            onClick={onUndo}
          >
            Undo
          </button>
        </div>
      </td>
    </tr>
  );
}