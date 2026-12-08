import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';

// Keeps unfinished typing safe through refresh, logout, a crash or a lost
// connection. Every change is written at once to this device (localStorage,
// per user) and, a moment later, to the server (temporary per-user data, so it
// also follows the user to another device). When the form opens again the
// newer of the two copies is restored. Drafts expire after 7 days; call
// clear() after a successful submit.
//
//   value / setValue  the form state (an object)
//   enabled           only save/restore while the form is really open
//   baseline          the "untouched" form; a draft equal to it is deleted
//   isEmpty           alternative to baseline: (value) => boolean
const PREFIX = 'ivvhoa_draft:';
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const STAMP = '__savedAt';

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const strip = (v) => {
  if (!v || typeof v !== 'object') return v;
  const { [STAMP]: _t, ...rest } = v;
  return rest;
};

function readLocal(storageKey) {
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return null;
    const entry = JSON.parse(raw);
    if (!entry?.value || Date.now() - (entry.savedAt || 0) > MAX_AGE_MS) {
      localStorage.removeItem(storageKey);
      return null;
    }
    return entry;
  } catch {
    return null;
  }
}

function writeLocal(storageKey, value) {
  try {
    if (value == null) localStorage.removeItem(storageKey);
    else localStorage.setItem(storageKey, JSON.stringify({ value, savedAt: Date.now() }));
  } catch { /* storage full or blocked: the server copy still exists */ }
}

// Drops expired drafts left behind by any user on this device.
export function pruneLocalDrafts() {
  try {
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i);
      if (k?.startsWith(PREFIX)) readLocal(k);
    }
  } catch { /* ignore */ }
}

export function useDraft(key, value, setValue, { enabled = true, isEmpty, baseline } = {}) {
  const { user } = useAuth();
  const storageKey = `${PREFIX}${user?.id || 'guest'}:${key}`;
  const [restoredAt, setRestoredAt] = useState(null);
  const loadedRef = useRef(false);
  const timerRef = useRef(null);
  const pendingRef = useRef(null); // server write waiting for the debounce

  const flushServer = useCallback(() => {
    clearTimeout(timerRef.current);
    const job = pendingRef.current;
    pendingRef.current = null;
    if (job) job().catch(() => {});
  }, []);

  // Restore: this device first (instant, works offline), then the server if newer.
  useEffect(() => {
    loadedRef.current = false;
    if (!enabled) return undefined;
    let cancelled = false;
    const local = readLocal(storageKey);
    if (local) {
      setValue((current) => ({ ...(current || {}), ...local.value }));
      setRestoredAt(new Date(local.savedAt).toISOString());
    } else {
      setRestoredAt(null);
    }
    api.getDraft(key)
      .then(({ draft }) => {
        if (cancelled || !draft?.value) return;
        const savedAt = Number(draft.value[STAMP]) || Date.parse(`${String(draft.updatedAt).replace(' ', 'T')}Z`) || 0;
        if (local && local.savedAt >= savedAt) return;
        const serverValue = strip(draft.value);
        setValue((current) => ({ ...(current || {}), ...serverValue }));
        writeLocal(storageKey, serverValue);
        setRestoredAt(new Date(savedAt || Date.now()).toISOString());
      })
      .catch(() => {})
      .finally(() => { if (!cancelled) loadedRef.current = true; });
    return () => { cancelled = true; };
  }, [key, storageKey, enabled, setValue]);

  // Save on every change: locally at once, to the server after a short pause.
  useEffect(() => {
    if (!enabled || !loadedRef.current || value == null) return undefined;
    const empty = baseline !== undefined
      ? same(value, baseline)
      : isEmpty ? isEmpty(value) : !Object.values(value).some((v) => v !== '' && v != null && v !== false);
    writeLocal(storageKey, empty ? null : value);
    pendingRef.current = empty
      ? () => api.deleteDraft(key)
      : () => api.saveDraft(key, { ...value, [STAMP]: Date.now() });
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(flushServer, 800);
    return undefined;
  }, [key, storageKey, value, enabled, isEmpty, baseline, flushServer]);

  // Leaving the page or closing the form: send the pending server copy now.
  useEffect(() => {
    const onHide = () => { if (document.visibilityState === 'hidden') flushServer(); };
    window.addEventListener('pagehide', flushServer);
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('auth:before-logout', flushServer);
    return () => {
      window.removeEventListener('pagehide', flushServer);
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('auth:before-logout', flushServer);
      flushServer();
    };
  }, [flushServer, key]);

  const clear = useCallback(() => {
    clearTimeout(timerRef.current);
    pendingRef.current = null;
    writeLocal(storageKey, null);
    setRestoredAt(null);
    return api.deleteDraft(key).catch(() => {});
  }, [key, storageKey]);

  return { restoredAt, clear };
}
