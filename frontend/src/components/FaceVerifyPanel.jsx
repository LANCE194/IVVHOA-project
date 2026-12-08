import React, { useCallback, useRef, useState } from 'react';
import { api } from '../api/client.js';
import FaceCamera from './FaceCamera.jsx';
import FaceEnrollModal from './FaceEnrollModal.jsx';
import { BlinkDetector, euclidean, meanDescriptor } from '../utils/face.js';

const FRAMES = 3;          // consistent frames needed before asking the server
const MAX_ATTEMPTS = 3;

// Second step of check-in, after the QR scan: the person in front of the
// camera must be the member or the member's enrolled proxy. The server makes
// the decision; this panel collects a steady face (and a blink when liveness
// is on) and shows the enrolled photos so the officer can compare too.
// offline: no server reachable — the face is captured with the scan and checked
// by the server when the scan is uploaded (onCapture).
export default function FaceVerifyPanel({ sessionId, qrValue, info, canOverride, onDone, onCancel, offline = false, onCapture }) {
  const [details, setDetails] = useState(info);
  const [needsEnrol, setNeedsEnrol] = useState(info.code === 'FACE_NOT_ENROLLED');
  const [enrolling, setEnrolling] = useState(null);
  const [hint, setHint] = useState('Look at the camera');
  const [busy, setBusy] = useState(false);
  const [attempts, setAttempts] = useState(0);
  const [error, setError] = useState(null);
  const [overrideOpen, setOverrideOpen] = useState(false);
  const [reason, setReason] = useState('');
  const frames = useRef([]);
  const blink = useRef(new BlinkDetector());
  const liveness = details.liveness !== false;
  const failedOut = attempts >= MAX_ATTEMPTS;

  const submit = useCallback(async (descriptor) => {
    if (offline) { onCapture({ descriptor, liveness }); return; }
    setBusy(true);
    try {
      const result = await api.checkIn(sessionId, qrValue, { descriptor, liveness });
      onDone(result);
    } catch (err) {
      frames.current = [];
      blink.current.reset();
      if (err.data?.code === 'FACE_MISMATCH') {
        setAttempts((n) => n + 1);
        setError(err.message);
        setHint('Not matched — try again (face the light, remove glasses)');
      } else {
        setError(err.message);
      }
    } finally {
      setBusy(false);
    }
  }, [sessionId, qrValue, liveness, onDone, offline, onCapture]);

  const onFaces = useCallback((faces) => {
    if (busy || needsEnrol || failedOut) return;
    if (faces.length === 0) { frames.current = []; setHint('No face found — look at the camera'); return; }
    if (faces.length > 1) { frames.current = []; setHint('Only the person checking in, please'); return; }
    const f = faces[0];
    if (f.box.width < 100) { setHint('Come a little closer'); return; }
    const blinked = !liveness || blink.current.push(f.ear);
    frames.current = [...frames.current, f.descriptor].slice(-FRAMES);
    const steady = frames.current.length === FRAMES
      && frames.current.every((d, i) => i === 0 || euclidean(d, frames.current[0]) < 0.45);
    if (!blinked) { setHint('Please blink'); return; }
    if (!steady) { setHint('Hold still…'); return; }
    setHint('Checking…');
    submit(meanDescriptor(frames.current));
  }, [busy, needsEnrol, failedOut, liveness, submit]);

  async function override(e) {
    e.preventDefault();
    setBusy(true);
    try {
      onDone(await api.checkIn(sessionId, qrValue, { override: true, reason: reason.trim() }));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const member = details.member;
  return (
    <div className="card" data-testid="face-verify" style={{ padding: 14 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 8 }}>
        <div>
          <div style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: 0.5, color: 'var(--ivgva-muted)' }}>Face check · step 2 of 2</div>
          <div style={{ fontWeight: 700 }}>{member.fullName}</div>
          {offline && <div style={{ fontSize: 12, color: 'var(--ivgva-muted)' }}>No connection — the face is saved with the scan and checked when it syncs.</div>}
        </div>
        <button type="button" className="btn-outline" onClick={onCancel} disabled={busy}>Cancel</button>
      </div>

      {(details.profiles || []).length > 0 && (
        <div style={{ display: 'flex', gap: 10, marginBottom: 10 }}>
          {details.profiles.map((p) => (
            <div key={p.person} style={{ textAlign: 'center', fontSize: 11 }}>
              {p.photo ? <img src={p.photo} alt="" width={56} height={56} style={{ borderRadius: 8, objectFit: 'cover', display: 'block' }} /> : <div style={{ width: 56, height: 56 }} />}
              <div style={{ maxWidth: 70, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.person === 'proxy' ? 'Proxy' : 'Member'}</div>
            </div>
          ))}
        </div>
      )}

      {needsEnrol ? (
        <div>
          <p style={{ fontSize: 14 }}>{member.fullName} has no face enrolled yet. Check their ID, then enrol whoever is attending:</p>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="btn" onClick={() => setEnrolling('member')}>Enrol member</button>
            <button type="button" className="btn-outline" onClick={() => setEnrolling('proxy')}>Enrol proxy{member.proxyName ? ` (${member.proxyName})` : ''}</button>
          </div>
        </div>
      ) : failedOut ? (
        <p data-testid="face-failed" style={{ color: 'var(--ivgva-red)', fontWeight: 600 }}>
          Not matched after {MAX_ATTEMPTS} tries. This person is not {member.fullName} or their proxy — attendance not recorded.
        </p>
      ) : (
        <FaceCamera running={!busy} onFaces={onFaces} height={240} hint={hint} />
      )}

      {error && !failedOut && <p data-testid="face-error" style={{ color: 'var(--ivgva-red)', fontSize: 13, marginBottom: 0 }}>{error}</p>}

      {canOverride && !needsEnrol && !offline && (
        overrideOpen ? (
          <form onSubmit={override} style={{ marginTop: 10 }}>
            <input className="input" placeholder="Reason (e.g. camera broken, ID checked)" value={reason} onChange={(e) => setReason(e.target.value)} style={{ width: '100%', marginBottom: 6 }} />
            <button className="btn-outline" disabled={busy || !reason.trim()}>Record without face match</button>
          </form>
        ) : (
          <button type="button" className="btn-ghost" style={{ marginTop: 8, fontSize: 12 }} onClick={() => setOverrideOpen(true)}>President: record without face…</button>
        )
      )}

      {enrolling && (
        <FaceEnrollModal
          member={member}
          person={enrolling}
          onClose={() => setEnrolling(null)}
          onSaved={(profile) => {
            setDetails((d) => ({ ...d, profiles: [...(d.profiles || []).filter((p) => p.person !== profile.person), profile] }));
            setNeedsEnrol(false);
            setEnrolling(null);
          }}
        />
      )}
    </div>
  );
}
