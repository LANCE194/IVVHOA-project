import React from 'react';

const LABELS = { present: 'Present', late: 'Late', absent: 'Absent' };
const VARIANTS = { present: 'badge-success', late: 'badge-warning', absent: 'badge-danger' };

export default function PenaltyBadge({ status }) {
  const variant = VARIANTS[status] || 'badge-default';
  return <span className={`badge ${variant}`}>{LABELS[status] || status}</span>;
}