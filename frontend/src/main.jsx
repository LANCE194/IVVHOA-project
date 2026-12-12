import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import './assets/palette.css';
import { installProtection } from './security/protect.js';
import { pruneLocalDrafts } from './hooks/useDraft.js';
import { installAndroidBridge } from './native/androidApp.js';
import { installTableLabels } from './utils/tableLabels.js';

// Production builds only: development keeps the browser tools available.
pruneLocalDrafts();
installAndroidBridge();
installTableLabels();
installProtection({ enabled: import.meta.env.PROD && import.meta.env.VITE_ALLOW_DEVTOOLS !== 'true' });

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

// Website / phone app: lets phones install it ("Install app" / "Add to Home
// Screen"). Not in the desktop app, which is already an installed program.
if (import.meta.env.PROD && 'serviceWorker' in navigator && !window.electronAPI) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => { /* optional */ });
  });
}
