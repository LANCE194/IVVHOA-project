import React, { useState } from 'react';
import { QrCard, downloadQrCard } from './PrintAllQr.jsx';

export default function QrViewModal({ isOpen, onClose, member, qr }) {
  const [downloading, setDownloading] = useState(false);

  if (!isOpen) return null;

  async function handleDownload() {
    setDownloading(true);
    try {
      await downloadQrCard(member, qr);
    } finally {
      setDownloading(false);
    }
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
    >
      <style>{`
        @media print {
          body * { visibility: hidden; }
          #qr-view-print, #qr-view-print * { visibility: visible; }
          #qr-view-print { position: absolute; left: 0; top: 0; width: 100%; }
        }
      `}</style>
      <div
        id="qr-view-print"
        style={{
          background: 'var(--ivgva-panel)',
          color: 'var(--ivgva-navy)',
          borderRadius: 'var(--ivgva-radius-lg)',
          width: 420,
          maxWidth: '90vw',
          maxHeight: '90vh',
          overflowY: 'auto',
          padding: 24,
          border: '1px solid var(--ivgva-border)',
          boxShadow: 'var(--ivgva-shadow-elevated)'
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
          <h3 style={{ margin: 0, fontSize: 20 }}>QR Code</h3>
          <button
            className="btn-outline"
            style={{ padding: 6, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
            onClick={onClose}
          >
            <svg
              viewBox="0 0 24 24"
              width="18"
              height="18"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              style={{ margin: 0 }}
            >
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        {member && <QrCard member={member} qr={qr} size={220} />}

        <div style={{ display: 'flex', gap: 8, justifyContent: 'center', marginTop: 24 }}>
          <button className="btn" onClick={() => window.print()} style={{ flex: 1 }} disabled={!qr}>
            Print
          </button>
          <button className="btn-outline" onClick={handleDownload} style={{ flex: 1 }} disabled={!qr || downloading}>
            {downloading ? 'Preparing…' : 'Download'}
          </button>
        </div>
      </div>
    </div>
  );
}