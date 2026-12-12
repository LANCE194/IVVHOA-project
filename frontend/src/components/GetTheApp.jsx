import React, { useState } from 'react';

// "Get the app" box on the sign-in page of the website. Android phones can
// download the app (public/downloads, copied there by mobile/android/build-apk.ps1);
// an iPhone can't install an app file from a website, so it gets the
// "Add to Home Screen" steps. Hidden in the desktop app, inside the phone
// apps and when the website is already installed on the home screen.
export const APK_URL = '/downloads/IVVHOA-AttendTrack.apk';

export function detectDevice(ua = navigator.userAgent, touchPoints = navigator.maxTouchPoints || 0) {
  if (/android/i.test(ua)) return 'android';
  if (/iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && touchPoints > 1)) return 'ios';
  return 'other';
}

export function shouldShowGetTheApp(win = window) {
  if (win.electronAPI || win.IVVHOAAndroid) return false;
  if (win.navigator?.standalone) return false;
  try {
    if (win.matchMedia?.('(display-mode: standalone)').matches) return false;
  } catch { /* old browsers */ }
  return true;
}

const box = {
  marginTop: 20,
  padding: 14,
  borderRadius: 12,
  border: '1px solid var(--ivgva-border-strong)',
  background: 'var(--ivgva-panel-muted)'
};
const steps = { margin: '8px 0 0', paddingLeft: 20, fontSize: 13, lineHeight: 1.6, color: 'var(--ivgva-muted)' };

export default function GetTheApp() {
  const [device] = useState(() => detectDevice());
  const [showIos, setShowIos] = useState(device === 'ios');
  if (!shouldShowGetTheApp()) return null;

  return (
    <div data-testid="get-the-app" style={box}>
      <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: 0.5, color: 'var(--ivgva-purple)', marginBottom: 4 }}>
        GET THE APP
      </div>
      <p style={{ fontSize: 13, margin: '0 0 10px', color: 'var(--ivgva-muted)' }}>
        Use IVVHOA AttendTrack like an app on your phone, with the QR pass and camera check-in.
      </p>

      {device !== 'ios' && (
        <a className="btn" href={APK_URL} download="IVVHOA-AttendTrack.apk"
          style={{ display: 'block', textAlign: 'center', textDecoration: 'none', fontSize: 14, padding: '0.6em 1em' }}>
          Download for Android
        </a>
      )}
      {device === 'android' && (
        <p style={{ fontSize: 12, margin: '8px 0 0', color: 'var(--ivgva-muted)' }}>
          Open the downloaded file and allow “Install unknown apps” when your phone asks.
        </p>
      )}

      {device !== 'ios' && (
        <button type="button" className="btn-ghost" onClick={() => setShowIos((v) => !v)}
          style={{ width: '100%', marginTop: 8, fontSize: 13, padding: '0.5em 0.8em', color: 'var(--ivgva-navy)' }}>
          {showIos ? 'Hide iPhone steps' : 'On iPhone or iPad?'}
        </button>
      )}
      {showIos && (
        <ol style={steps}>
          <li>Open this page in <strong>Safari</strong>.</li>
          <li>Tap the <strong>Share</strong> button (the square with an arrow).</li>
          <li>Choose <strong>Add to Home Screen</strong>, then <strong>Add</strong>.</li>
        </ol>
      )}
    </div>
  );
}
