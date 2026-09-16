import React from 'react';

export default function MemberCard({ member, actions }) {
  return (
    <div className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
      <div>
        <strong style={{ fontFamily: 'var(--font-body)', fontSize: 15, fontWeight: 600, color: 'var(--ivgva-navy)' }}>
          {member.full_name}
        </strong>
        <p style={{ margin: '2px 0 0', fontSize: 13, color: 'var(--ivgva-gray)', fontFamily: 'var(--font-body)' }}>
          {member.address || '—'}
        </p>
        <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--ivgva-gray)', fontFamily: 'var(--font-body)' }}>
          {member.phone || 'no phone'} · {member.email || 'no email'}
        </p>
      </div>
      {actions && <div style={{ display: 'flex', gap: 8 }}>{actions}</div>}
    </div>
  );
}