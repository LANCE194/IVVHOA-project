import React, { useEffect, useState } from 'react';
import { api } from '../../api/client.js';
import { qrDataUrl } from '../../utils/qr.js';

function QrImage({ value, size = 240 }) {
  const [url, setUrl] = useState(null);
  useEffect(() => {
    let alive = true;
    qrDataUrl(value, size * 2).then((u) => alive && setUrl(u)).catch(() => {});
    return () => { alive = false; };
  }, [value, size]);
  if (!url) return <div style={{ width: size, height: size, margin: '0 auto', background: '#fff', borderRadius: 8 }} />;
  return <img src={url} alt="My QR Code" width={size} height={size} style={{ display: 'block', margin: '0 auto', background: '#fff' }} />;
}

export default function MyQr() {
  const [qr, setQr] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    api.myQr().then((d) => setQr(d.qrCode)).catch((e) => setError(e.message));
  }, []);

  return (
    <div style={{ padding: 24, maxWidth: 480, margin: '0 auto' }}>
      <h1>My QR Code</h1>
      {error && <p style={{ color: 'var(--ivgva-red)' }}>{error}</p>}

      {qr ? (
        <div className="card" style={{ textAlign: 'center' }}>
          <p style={{ fontSize: 13, color: 'var(--ivgva-muted)', marginTop: 0 }}>Show this at check-in or checkout.</p>
          <QrImage value={qr.code_value} />
          <p style={{ fontSize: 12, color: 'var(--ivgva-muted)', marginTop: 8 }}>{qr.code_value}</p>
          <button className="btn" style={{ marginTop: 12 }} onClick={() => window.print()}>Download / Print</button>
        </div>
      ) : (
        !error && <div className="card" style={{ textAlign: 'center', color: 'var(--ivgva-muted)' }}>
          <p>Your QR code hasn't been generated yet. Contact the admin.</p>
        </div>
      )}
    </div>
  );
}
