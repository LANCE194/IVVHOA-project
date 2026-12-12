// Inside the IVVHOA phone apps (mobile/android, and mobile/ios which provides
// the same object), the page runs in a WebView that can't save <a download>
// files or run window.print() by itself. The app provides window.IVVHOAAndroid;
// this hands those two jobs to it. In browsers and the desktop app nothing here runs.
export const inAndroidApp = () => typeof window !== 'undefined' && !!window.IVVHOAAndroid;

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(',')[1] || '');
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

export async function saveInApp(blob, filename) {
  const base64 = await blobToBase64(blob);
  return window.IVVHOAAndroid.saveFile(filename || 'download', blob.type || 'application/octet-stream', base64);
}

export function installAndroidBridge() {
  if (!inAndroidApp() || window.__ivvhoaAndroidBridge) return;
  window.__ivvhoaAndroidBridge = true;

  // Remember every Blob behind an object URL: download code often revokes the
  // URL right after click(), before it could be read back.
  const blobs = new Map();
  const create = URL.createObjectURL.bind(URL);
  const revoke = URL.revokeObjectURL.bind(URL);
  URL.createObjectURL = (obj) => {
    const url = create(obj);
    if (obj instanceof Blob) blobs.set(url, obj);
    return url;
  };
  URL.revokeObjectURL = (url) => {
    setTimeout(() => blobs.delete(url), 60_000);
    revoke(url);
  };

  const handled = (a) => {
    if (!a || !a.hasAttribute('download')) return false;
    const href = a.href || '';
    const name = a.getAttribute('download') || 'download';
    if (href.startsWith('blob:') && blobs.has(href)) {
      saveInApp(blobs.get(href), name).catch(() => {});
      return true;
    }
    if (href.startsWith('data:')) {
      fetch(href).then((r) => r.blob()).then((b) => saveInApp(b, name)).catch(() => {});
      return true;
    }
    return false;
  };

  // a.click() (our exports) and a.dispatchEvent(click) (jsPDF's doc.save()).
  const click = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function patchedClick() {
    if (!handled(this)) click.call(this);
  };
  const dispatch = EventTarget.prototype.dispatchEvent;
  HTMLAnchorElement.prototype.dispatchEvent = function patchedDispatch(ev) {
    if (ev && ev.type === 'click' && handled(this)) return false;
    return dispatch.call(this, ev);
  };
  // A real tap on a download link in the page.
  document.addEventListener('click', (e) => {
    const a = e.target?.closest?.('a[download]');
    if (a && handled(a)) e.preventDefault();
  }, true);

  // window.print() → Android's print screen (printer or "Save as PDF").
  window.print = () => window.IVVHOAAndroid.printPage(document.title || 'IVVHOA');
}
