import React from 'react';

// Shown when a form was refilled from an unsaved draft (after a refresh,
// logout, crash or lost connection).
export default function DraftNotice({ restoredAt, onDiscard }) {
  if (!restoredAt) return null;
  const when = new Date(restoredAt);
  const label = Number.isNaN(when.getTime()) ? '' : ` from ${when.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}`;
  return (
    <div role="status" style={{
      fontSize: 13, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8,
      padding: '8px 12px', marginBottom: 12, borderRadius: 10,
      background: 'rgba(230, 140, 40, 0.12)', border: '1px solid rgba(230, 140, 40, 0.35)'
    }}>
      <span>Restored your unsaved changes{label}.</span>
      <button type="button" className="btn-ghost" onClick={onDiscard}>Discard</button>
    </div>
  );
}
