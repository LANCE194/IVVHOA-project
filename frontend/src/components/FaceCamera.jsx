import React, { useEffect, useRef, useState } from 'react';
import { detectFaces, loadFaceApi } from '../utils/face.js';

// Front camera + face detection loop. Calls onFaces(faces, video) for every
// analysed frame (faces: [{ score, box, descriptor, ear }]) while `running`.
// Boxes are drawn over the video: green = good, amber = too small / several.
export default function FaceCamera({ running = true, onFaces, height = 300, hint }) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const onFacesRef = useRef(onFaces);
  const runningRef = useRef(running);
  const [state, setState] = useState('loading'); // loading | ready | error
  const [error, setError] = useState(null);

  useEffect(() => { onFacesRef.current = onFaces; }, [onFaces]);
  useEffect(() => { runningRef.current = running; }, [running]);

  useEffect(() => {
    let stream = null;
    let stopped = false;
    let timer = null;

    async function start() {
      try {
        const [, media] = await Promise.all([
          loadFaceApi(),
          navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: false })
        ]);
        stream = media;
        if (stopped) { media.getTracks().forEach((t) => t.stop()); return; }
        const video = videoRef.current;
        video.srcObject = media;
        await video.play().catch(() => {});
        setState('ready');
        loop();
      } catch (err) {
        if (stopped) return;
        setState('error');
        setError(err?.name === 'NotAllowedError'
          ? 'Camera permission was denied.'
          : err?.name === 'NotFoundError' ? 'No camera found on this computer.'
            : `Camera or face model could not start: ${err?.message || err}`);
      }
    }

    async function loop() {
      if (stopped) return;
      const video = videoRef.current;
      if (runningRef.current && video && video.readyState >= 2 && video.videoWidth) {
        try {
          const faces = await detectFaces(video);
          if (stopped) return;
          draw(faces, video);
          onFacesRef.current?.(faces, video);
        } catch { /* a single bad frame is ignored */ }
      }
      timer = setTimeout(loop, 60);
    }

    function draw(faces, video) {
      const canvas = canvasRef.current;
      if (!canvas) return;
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.lineWidth = 3;
      for (const f of faces) {
        ctx.strokeStyle = faces.length === 1 && f.box.width >= 110 ? '#22c55e' : '#f59e0b';
        ctx.strokeRect(f.box.x, f.box.y, f.box.width, f.box.height);
      }
    }

    start();
    return () => {
      stopped = true;
      clearTimeout(timer);
      if (stream) stream.getTracks().forEach((t) => t.stop());
    };
  }, []);

  return (
    <div style={{ position: 'relative', width: '100%', height, background: '#000', borderRadius: 12, overflow: 'hidden' }}>
      <video ref={videoRef} muted playsInline style={{ width: '100%', height: '100%', objectFit: 'cover', transform: 'scaleX(-1)' }} />
      <canvas ref={canvasRef} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', transform: 'scaleX(-1)', pointerEvents: 'none' }} />
      {state !== 'ready' && (
        <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', padding: 16, textAlign: 'center', fontSize: 14 }}>
          {state === 'loading' ? 'Starting camera and face recognition…' : error}
        </div>
      )}
      {state === 'ready' && hint && (
        <div data-testid="face-hint" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: '8px 12px', background: 'rgba(0,0,0,0.6)', color: '#fff', fontSize: 14, fontWeight: 600, textAlign: 'center' }}>
          {hint}
        </div>
      )}
    </div>
  );
}
