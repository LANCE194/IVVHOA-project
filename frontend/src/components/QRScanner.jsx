import React, { useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';

// Camera component that reads QR codes and reports the decoded value.
// onScan(qrValue) is called once per successful scan; the parent decides
// what to do with it (check in / check out / lookup).

// html5-qrcode's stop() throws synchronously (not just a rejected promise)
// if called before start() has fully initialized the camera. Wrapping this
// in a real try/catch — not just a promise .catch() — is what prevents an
// uncaught error from crashing the whole component tree.
function safeStopAndClear(scanner) {
  try {
    const result = scanner.stop();
    if (result && typeof result.then === 'function') {
      result
        .then(() => { try { scanner.clear(); } catch {} })
        .catch(() => { try { scanner.clear(); } catch {} });
    } else {
      try { scanner.clear(); } catch {}
    }
  } catch {
    // Scanner was never running (start() hadn't finished yet) — nothing to stop.
    try { scanner.clear(); } catch {}
  }
}

export default function QRScanner({ onScan, active = true }) {
  const containerId = useRef(`qr-reader-${Math.random().toString(36).slice(2)}`);
  const [error, setError] = useState(null);
  const [manualValue, setManualValue] = useState('');

  useEffect(() => {
    if (!active) return;

    let cancelled = false;
    let scanner = null;

    const scanConfig = { fps: 10, qrbox: { width: 240, height: 240 } };
    const onDecoded = (decodedText) => {
      if (!cancelled) onScan(decodedText);
    };

    // Prefer a labeled back/rear camera (phones), otherwise the first camera
    // reported (laptops with one camera), otherwise fall back to facingMode.
    async function pickCameraTarget() {
      try {
        const devices = await Html5Qrcode.getCameras();
        if (devices && devices.length) {
          const back = devices.find((d) => /back|rear|environment/i.test(d.label));
          return (back || devices[0]).id;
        }
      } catch {
        // ignore — fall through to facingMode constraint below
      }
      return { facingMode: 'environment' };
    }

    function reportError(err) {
      const isInsecure = window.location.protocol !== 'https:' && window.location.hostname !== 'localhost';
      setError(
        isInsecure
          ? 'Camera blocked: this page must be served over HTTPS (or localhost) for camera access to work.'
          : `Could not access camera (${err.name || 'error'}): ${err.message || err}`
      );
    }

    async function startScanner() {
      scanner = new Html5Qrcode(containerId.current);
      const target = await pickCameraTarget();
      if (cancelled) {
        // Unmounted while we were awaiting the camera list — never started, nothing to stop.
        try { scanner.clear(); } catch {}
        return;
      }

      try {
        await scanner.start(target, scanConfig, onDecoded, () => {});
      } catch (firstErr) {
        if (cancelled) return;
        // A rear-camera constraint commonly fails on desktops with only a
        // front camera — retry with a front-facing constraint before giving up.
        if (typeof target === 'object') {
          try {
            await scanner.start({ facingMode: 'user' }, scanConfig, onDecoded, () => {});
          } catch (secondErr) {
            if (!cancelled) reportError(secondErr);
            return;
          }
        } else {
          reportError(firstErr);
          return;
        }
      }

      // start() succeeded — if cleanup already ran while we were waiting on it,
      // stop now that the scanner is actually in a running state.
      if (cancelled) {
        safeStopAndClear(scanner);
      }
    }

    startScanner();

    return () => {
      cancelled = true;
      if (scanner) {
        safeStopAndClear(scanner);
      }
    };
  }, [active, onScan]);

  return (
    <div className="card">
      <div id={containerId.current} style={{ width: '100%', maxWidth: 320, margin: '0 auto', borderRadius: 8, overflow: 'hidden' }} />
      {error && (
        <p style={{ color: 'var(--ivgva-danger)', fontSize: 13, marginTop: 8, fontFamily: 'var(--font-body)' }}>
          {error} — you can enter the QR value manually below instead.
        </p>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (manualValue.trim()) {
            onScan(manualValue.trim());
            setManualValue('');
          }
        }}
        style={{ display: 'flex', gap: 8, marginTop: 12 }}
      >
        <input
          className="input"
          placeholder="Or type QR code value manually"
          value={manualValue}
          onChange={(e) => setManualValue(e.target.value)}
        />
        <button className="btn" type="submit">Submit</button>
      </form>
    </div>
  );
}