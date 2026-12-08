import { useEffect, useSyncExternalStore } from 'react';
import { api, getToken } from '../api/client.js';

// One shared unread counter for the whole app: the sidebar badge, the member
// bottom bar and the browser tab title all read it, and the messenger page
// updates it the moment something is read or arrives.
let state = { unread: 0, seq: null };
const listeners = new Set();
const baseTitle = typeof document !== 'undefined' ? document.title.replace(/^\(\d+\)\s*/, '') : '';

export function setMessengerState(next) {
  state = { ...state, ...next };
  if (typeof document !== 'undefined') {
    document.title = state.unread > 0 ? `(${state.unread}) ${baseTitle}` : baseTitle;
  }
  listeners.forEach((l) => l());
}

export function getMessengerState() {
  return state;
}

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

let pollers = 0;
let timer = null;

async function tick() {
  if (!getToken()) return;
  try {
    const r = await api.messenger.poll(state.seq);
    if (r.changed) setMessengerState({ seq: r.seq, unread: r.unread ?? state.unread });
  } catch {
    /* offline or signed out: try again next time */
  }
}

function schedule() {
  clearTimeout(timer);
  // Faster while the tab is visible; slow in the background.
  const delay = document.visibilityState === 'visible' ? 8000 : 30000;
  timer = setTimeout(async () => {
    await tick();
    if (pollers > 0) schedule();
  }, delay);
}

export function useMessengerUnread() {
  useEffect(() => {
    pollers += 1;
    if (pollers === 1) {
      tick();
      schedule();
    }
    const onVisible = () => { if (document.visibilityState === 'visible') { tick(); schedule(); } };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      pollers -= 1;
      document.removeEventListener('visibilitychange', onVisible);
      if (pollers === 0) clearTimeout(timer);
    };
  }, []);
  return useSyncExternalStore(subscribe, () => state.unread, () => 0);
}
