// Face recognition in the browser / desktop window (fully offline).
// @vladmandic/face-api: SSD-MobileNet face detector, 68-point landmarks and a
// ResNet face-recognition network that turns a face into 128 numbers
// ("descriptor"; 99.38% accuracy on the LFW benchmark). The models are bundled
// with the app under /models/face and loaded only when a camera step opens.
// Matching against enrolled faces is done by the server.

const MODEL_URL = `${import.meta.env?.BASE_URL || '/'}models/face`.replace(/\/{2,}/g, '/');

let loading = null;
export function loadFaceApi() {
  if (!loading) {
    loading = (async () => {
      const faceapi = await import('@vladmandic/face-api');
      try { await faceapi.tf.setBackend('webgl'); } catch { /* fall back below */ }
      await faceapi.tf.ready();
      if (faceapi.tf.getBackend() !== 'webgl') {
        await faceapi.tf.setBackend('cpu');
        await faceapi.tf.ready();
      }
      await Promise.all([
        faceapi.nets.ssdMobilenetv1.loadFromUri(MODEL_URL),
        faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
        faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL)
      ]);
      return faceapi;
    })().catch((err) => { loading = null; throw err; });
  }
  return loading;
}

const dist2 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

// Eye aspect ratio (Soukupová & Čech): ~0.3 open, < 0.2 closed.
export function eyeAspectRatio(eye) {
  if (!eye || eye.length !== 6) return null;
  const vertical = dist2(eye[1], eye[5]) + dist2(eye[2], eye[4]);
  const horizontal = 2 * dist2(eye[0], eye[3]);
  return horizontal > 0 ? vertical / horizontal : null;
}

// Every face in the frame: { score, box, descriptor: number[128], ear }.
export async function detectFaces(input, { minConfidence = 0.6 } = {}) {
  const faceapi = await loadFaceApi();
  const results = await faceapi
    .detectAllFaces(input, new faceapi.SsdMobilenetv1Options({ minConfidence, maxResults: 4 }))
    .withFaceLandmarks()
    .withFaceDescriptors();
  return results.map((r) => {
    const left = eyeAspectRatio(r.landmarks.getLeftEye());
    const right = eyeAspectRatio(r.landmarks.getRightEye());
    return {
      score: r.detection.score,
      box: { x: r.detection.box.x, y: r.detection.box.y, width: r.detection.box.width, height: r.detection.box.height },
      descriptor: Array.from(r.descriptor),
      ear: left != null && right != null ? (left + right) / 2 : null
    };
  });
}

export function euclidean(a, b) {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += (a[i] - b[i]) ** 2;
  return Math.sqrt(sum);
}

export function meanDescriptor(list) {
  const out = new Array(list[0].length).fill(0);
  for (const d of list) for (let i = 0; i < d.length; i++) out[i] += d[i] / list.length;
  return out;
}

// Liveness: a real person blinks; a printed or on-screen photo doesn't.
// Feed the eye aspect ratio of each frame; returns true once a blink
// (eyes clearly closing, then opening again) has been seen.
export class BlinkDetector {
  constructor() { this.reset(); }
  reset() { this.open = null; this.closed = false; this.blinked = false; }
  push(ear) {
    if (ear == null || this.blinked) return this.blinked;
    if (this.open == null || (!this.closed && ear > this.open)) this.open = ear;
    else if (!this.closed) this.open = this.open * 0.95 + ear * 0.05;
    if (!this.closed && this.open > 0.2 && ear < this.open * 0.68) this.closed = true;
    else if (this.closed && ear > this.open * 0.85) this.blinked = true;
    return this.blinked;
  }
}

// Square crop around the face as a small JPEG, shown to officers next to the
// live camera so they can compare by eye too.
export function facePhoto(video, box, size = 160) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const side = Math.max(box.width, box.height) * 1.6;
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  canvas.getContext('2d').drawImage(video, cx - side / 2, cy - side / 2, side, side, 0, 0, size, size);
  return canvas.toDataURL('image/jpeg', 0.82);
}
