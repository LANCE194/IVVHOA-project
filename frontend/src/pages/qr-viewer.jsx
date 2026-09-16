import React, { useEffect, useState } from 'react';
import { api } from '../api/client.js';
import { PrintAllView, QrCard, downloadQrCard } from '../components/PrintAllQr.jsx';

export default function QrViewer() {
  const [members, setMembers] = useState([]);
  const [selected, setSelected] = useState('');
  const [qr, setQr] = useState(null);
  const [error, setError] = useState(null);
  const [printAllEntries, setPrintAllEntries] = useState(null); // null = not in print-all mode
  const [loadingAll, setLoadingAll] = useState(false);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    api.listMembers().then((d) => setMembers(d.members)).catch((e) => setError(e.message));
  }, []);

  useEffect(() => {
    if (!selected) { setQr(null); return; }
    api.getQr(selected)
      .then((d) => setQr(d.qrCode))
      .catch(() => setQr(null));
  }, [selected]);

  async function handleGenerate() {
    if (!selected) return;
    try {
      const d = qr ? await api.renewQr(selected) : await api.generateQr(selected);
      setQr(d.qrCode);
    } catch (err) {
      setError(err.message);
    }
  }

  // Loads every member's existing QR code (does not generate missing ones —
  // members without a code yet show as such in the grid instead of silently
  // getting a brand-new code assigned just from opening this view).
  async function handlePrintAll() {
    setLoadingAll(true);
    setError(null);
    try {
      const results = await Promise.all(
        members.map(async (m) => {
          try {
            const d = await api.getQr(m.id);
            return { member: m, qr: d.qrCode };
          } catch {
            return { member: m, qr: null };
          }
        })
      );
      setPrintAllEntries(results);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingAll(false);
    }
  }

  async function handleDownload() {
    if (!qr || !member) return;
    setDownloading(true);
    try {
      await downloadQrCard(member, qr);
    } catch (err) {
      setError(err.message);
    } finally {
      setDownloading(false);
    }
  }

  const member = members.find((m) => m.id === selected);

  if (printAllEntries) {
    return (
      <div style={{ padding: 24, maxWidth: 1000, margin: '0 auto' }}>
        <h1 className="qr-print-hide-on-print">QR Viewer</h1>
        {error && <p className="qr-print-hide-on-print" style={{ color: 'var(--ivgva-red)' }}>{error}</p>}
        <PrintAllView entries={printAllEntries} onClose={() => setPrintAllEntries(null)} />
      </div>
    );
  }

  return (
    <div style={{ padding: 24, maxWidth: 600, margin: '0 auto' }}>
      <style>{`
        @media print {
          body * { visibility: hidden; }
          #qr-viewer-print, #qr-viewer-print * { visibility: visible; }
          #qr-viewer-print { position: absolute; left: 0; top: 0; width: 100%; }
          .qr-print-hide-on-print { display: none !important; }
        }
      `}</style>
      <div className="qr-print-hide-on-print" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h1>QR Viewer</h1>
        <button className="btn-outline" onClick={handlePrintAll} disabled={loadingAll || members.length === 0}>
          {loadingAll ? 'Loading…' : 'Print All QR Codes'}
        </button>
      </div>
      {error && <p className="qr-print-hide-on-print" style={{ color: 'var(--ivgva-red)' }}>{error}</p>}

      <div className="card qr-print-hide-on-print" style={{ marginBottom: 16 }}>
        <label style={{ fontSize: 13, fontWeight: 600 }}>Select Member</label>
        <select
          className="input"
          value={selected}
          onChange={(e) => setSelected(e.target.value)}
          style={{
            margin: '6px 0 0',
            colorScheme: 'dark',
            backgroundColor: 'var(--ivgva-card, #221a15)',
            color: 'var(--ivgva-text, #fff)'
          }}
        >
          <option value="" style={{ backgroundColor: 'var(--ivgva-card, #221a15)', color: 'var(--ivgva-text, #fff)' }}>
            Select a member…
          </option>
          {members.map((m) => (
            <option
              key={m.id}
              value={m.id}
              style={{ backgroundColor: 'var(--ivgva-card, #221a15)', color: 'var(--ivgva-text, #fff)' }}
            >
              {m.full_name}
            </option>
          ))}
        </select>
      </div>

      {selected && member && (
        <div>
          {qr ? (
            <>
              <div id="qr-viewer-print">
                <QrCard member={member} qr={qr} />
              </div>
              <div className="qr-print-hide-on-print" style={{ display: 'flex', gap: 8, justifyContent: 'center', marginTop: 12 }}>
                <button className="btn" onClick={() => window.print()}>Print</button>
                <button className="btn-outline" onClick={handleDownload} disabled={downloading}>
                  {downloading ? 'Preparing…' : 'Download'}
                </button>
                <button className="btn-outline" onClick={handleGenerate}>Renew QR</button>
              </div>
            </>
          ) : (
            <div className="card qr-print-hide-on-print" style={{ textAlign: 'center', padding: '20px 0' }}>
              <h3 style={{ marginTop: 0 }}>{member.full_name}</h3>
              <p style={{ color: 'var(--ivgva-muted)' }}>No QR code yet.</p>
              <button className="btn" onClick={handleGenerate}>Generate QR Code</button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}