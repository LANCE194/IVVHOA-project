import React from 'react';

const DANGER_BUTTON_STYLE = {
  flex: 1,
  background: 'var(--ivgva-magenta)',
  color: '#fff',
  border: '1px solid var(--ivgva-magenta)',
  borderRadius: 'var(--ivgva-radius-md)',
  padding: '10px 18px',
  fontSize: 14,
  fontWeight: 600,
  cursor: 'pointer'
};

export default function DeleteConfirmationModal({
  isOpen,
  onClose,
  onConfirm,
  title = 'Delete',
  message,
  confirmText = 'Delete',
  cancelText = 'Cancel',
  isLoading = false,
  error = null
}) {
  if (!isOpen) return null;

  function handleConfirm() {
    if (isLoading) return;
    onConfirm();
  }

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0, 0, 0, 0.5)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 100
      }}
      onClick={isLoading ? undefined : onClose}
    >
      <div
        style={{
          background: 'var(--ivgva-panel)',
          color: 'var(--ivgva-navy)',
          borderRadius: 'var(--ivgva-radius-lg)',
          width: 420,
          maxWidth: '90vw',
          maxHeight: 'calc(100dvh - 24px)',
          overflowY: 'auto',
          padding: 24,
          border: '1px solid var(--ivgva-border)',
          boxShadow: 'var(--ivgva-shadow-elevated)'
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: 34,
                height: 34,
                borderRadius: '50%',
                background: 'var(--ivgva-magenta-focus)',
                color: 'var(--ivgva-magenta)',
                flexShrink: 0
              }}
            >
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" style={{ margin: 0 }}>
                <path d="M12 3L2 21h20L12 3z" strokeLinejoin="round" />
                <line x1="12" y1="10" x2="12" y2="15" strokeLinecap="round" />
                <line x1="12" y1="18" x2="12.01" y2="18" strokeLinecap="round" />
              </svg>
            </span>
            <h3 style={{ margin: 0, fontSize: 18 }}>{title}</h3>
          </div>
          <button className="btn-outline" style={{ padding: 6, display: 'flex', alignItems: 'center', justifyContent: 'center' }} onClick={onClose}>
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" style={{ margin: 0 }}>
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        <p style={{ fontSize: 14, color: 'var(--ivgva-muted)', marginBottom: 24, lineHeight: 1.5 }}>
          {message}
        </p>

        {error && (
          <p style={{ fontSize: 13, color: 'var(--ivgva-red)', marginBottom: 16, marginTop: -16 }}>
            {error}
          </p>
        )}

        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <button
            className="btn-outline"
            type="button"
            onClick={onClose}
            style={{ flex: 1 }}
            disabled={isLoading}
          >
            {cancelText}
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            style={{
              ...DANGER_BUTTON_STYLE,
              opacity: isLoading ? 0.7 : 1,
              cursor: isLoading ? 'not-allowed' : 'pointer'
            }}
            disabled={isLoading}
            onMouseEnter={(e) => { if (!isLoading) { e.currentTarget.style.background = 'var(--ivgva-magenta-hover)'; e.currentTarget.style.borderColor = 'var(--ivgva-magenta-hover)'; } }}
            onMouseLeave={(e) => { e.currentTarget.style.background = 'var(--ivgva-magenta)'; e.currentTarget.style.borderColor = 'var(--ivgva-magenta)'; }}
          >
            {isLoading ? 'Deleting…' : confirmText}
          </button>
        </div>
      </div>
    </div>
  );
}