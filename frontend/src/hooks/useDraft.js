import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api/client.js';

// Keeps an unfinished form as temporary server-side data (per user, expires
// after 7 days, never synced to the cloud). Restores it next time the form
// opens; call clear() after a successful submit.
export function useDraft(key, value, setValue, { enabled = true, isEmpty } = {}) {
  const [restoredAt, setRestoredAt] = useState(null);
  const loadedRef = useRef(false);
  const timerRef = useRef(null);

  useEffect(() => {
    if (!enabled) {
      loadedRef.current = false;
      return undefined;
    }
    let cancelled = false;
    api.getDraft(key)
      .then(({ draft }) => {
        if (!cancelled && draft?.value) {
          setValue((current) => ({ ...current, ...draft.value }));
          setRestoredAt(draft.updatedAt);
        }
      })
      .catch(() => {})
      .finally(() => { if (!cancelled) loadedRef.current = true; });
    return () => { cancelled = true; };
  }, [key, enabled, setValue]);

  useEffect(() => {
    if (!enabled || !loadedRef.current) return undefined;
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      const empty = isEmpty ? isEmpty(value) : !Object.values(value || {}).some((v) => v !== '' && v != null);
      (empty ? api.deleteDraft(key) : api.saveDraft(key, value)).catch(() => {});
    }, 800);
    return () => clearTimeout(timerRef.current);
  }, [key, value, enabled, isEmpty]);

  const clear = useCallback(() => {
    clearTimeout(timerRef.current);
    setRestoredAt(null);
    return api.deleteDraft(key).catch(() => {});
  }, [key]);

  return { restoredAt, clear };
}
