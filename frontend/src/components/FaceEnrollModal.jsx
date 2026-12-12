import React, { useCallback, useRef, useState } from 'react';
import { api } from '../api/client.js';
import FaceCamera from './FaceCamera.jsx';
import { euclidean, facePhoto } from '../utils/face.js';

const SAMPLES = 5;
const GAP_MS = 450;

// Enrols the face of a member or of their proxy: takes 5 clear samples
// automatically (one face, close enough, confident detection), then sends the
// descriptors to the server, which refuses a face already enrolled for
// someone else.
export default function FaceEnrollModal({ member, person, onClose, onSaved }) {
  const isProxy = person === 'proxy';
  const [name, setName] = useState(isProxy ? member.proxyName || '' : member.fullName);
  const [step, setStep] = useState(isProxy && !member.proxyName ? 'name' : 'capture'); // name | capture | saving | done
  const [hint, setHint] = useState('Look straight at the camera');
  const [count, setCount] = useState(0);
  const [error, setError] = useState(null);
  const samples = useRef([]);
  const photo = useRef(null);
  const lastAt = useRef(0);

  const save = useCallback(async () => {
    setStep('saving');
    try {
      const res = await api.enrolFace(member.id, person, { descriptors: samples.current, photo: photo.current, name: isProxy ? name.trim() : undefined });
      setStep('done');
      onSaved?.(res.profile);
    } catch (err) {
      setError(err.message);
      samples.current = [];
      photo.current = null;
      setCount(0);
      setStep('capture');
    }
  }, [member.id, person, isProxy, name, onSaved]);

  const onFaces = useCallback((faces, video) => {
    if (step !== 'capture') return;
    if (faces.length === 0) { setHint('No face found — look at the camera'); return; }
    if (faces.length > 1) { setHint('Only one person in front of the camera, please'); return; }
    const f = faces[0];
    if (f.box.width < 110) { setHint('Come a little closer'); return; }
    if (f.score < 0.8) { setHint('Hold still, face the light'); return; }
    const now = Date.now();
    if (now - lastAt.current < GAP_MS) return;
    // Prefer samples that differ a little (small changes in pose); if the
    // person stays perfectly still, take the frame anyway after a moment.
    const tooSimilar = samples.current.some((d) => euclidean(d, f.descriptor) < 0.04);
    if (tooSimilar && now - lastAt.current < GAP_MS * 3) { setHint('Turn your head slightly'); return; }
    lastAt.current = now;
    if (!photo.current) photo.current = facePhoto(video, f.box);
    samples.current.push(f.descriptor);
    setCount(samples.current.length);
    setHint(samples.current.length < SAMPLES ? 'Good — turn your head slightly' : 'Saving…');
    if (samples.current.length >= SAMPLES) save();
  }, [step, save]);

  return (
    <div role="dialog" aria-modal="true" style={overlay} onClick={onClose}>
      <div style={panel} onClick={(e) => e.stopPropagation()}>
        <h3 style={{ marginTop: 0 }}>{isProxy ? 'Enrol proxy face' : 'Enrol member face'}</h3>
        <p style={{ marginTop: -6, color: 'var(--ivgva-muted)', fontSize: 13 }}>
          {isProxy ? <>The person allowed to attend for <b>{member.fullName}</b>.</> : <>Member: <b>{member.fullName}</b></>}
        </p>

        {step === 'name' && (
          <form onSubmit={(e) => { e.preventDefault(); if (name.trim().length >= 2) setStep('capture'); }}>
            <label style={{ fontSize: 13, fontWeight: 600 }}>Proxy’s full name</label>
            <input className="input" autoFocus value={name} onChange={(e) => setName(e.target.value)} style={{ width: '100%', margin: '6px 0 12px' }} />
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button type="button" className="btn-outline" onClick={onClose}>Cancel</button>
              <button className="btn" disabled={name.trim().length < 2}>Next</button>
            </div>
          </form>
        )}

        {(step === 'capture' || step === 'saving') && (
          <>
            <FaceCamera running={step === 'capture'} onFaces={onFaces} hint={hint} />
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 10 }}>
              <div style={{ flex: 1, height: 8, background: 'var(--ivgva-border)', borderRadius: 4, overflow: 'hidden' }}>
                <div style={{ width: `${(count / SAMPLES) * 100}%`, height: '100%', background: 'var(--ivgva-green, #22c55e)', transition: 'width .2s' }} />
              </div>
              <span data-testid="enrol-count" style={{ fontSize: 13 }}>{count}/{SAMPLES}</span>
            </div>
            {error && <p style={{ color: 'var(--ivgva-red)', fontSize: 13 }}>{error}</p>}
            <p style={{ fontSize: 12, color: 'var(--ivgva-muted)' }}>
              Good light, no sunglasses or mask. Only the face measurements and a small photo are kept.
            </p>
            <div style={{ textAlign: 'right' }}>
              <button className="btn-outline" onClick={onClose}>Cancel</button>
            </div>
          </>
        )}

        {step === 'done' && (
          <>
            <p data-testid="enrol-done" style={{ fontWeight: 600 }}>✓ Face enrolled for {isProxy ? `${name.trim()} (proxy)` : member.fullName}.</p>
            {photo.current && <img src={photo.current} alt="" width={120} height={120} style={{ borderRadius: 12 }} />}
            <div style={{ textAlign: 'right' }}>
              <button className="btn" onClick={onClose}>Done</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

const overlay = { position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 300 };
const panel = {
  background: 'var(--ivgva-panel)', color: 'var(--ivgva-navy)', borderRadius: 16, padding: 20, width: 460, maxWidth: '94vw', maxHeight: 'calc(100dvh - 24px)', overflowY: 'auto',
  border: '1px solid var(--ivgva-border)', boxShadow: 'var(--ivgva-shadow-elevated)'
};
