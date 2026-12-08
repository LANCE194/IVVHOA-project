import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import './assets/palette.css';
import { installProtection } from './security/protect.js';
import { pruneLocalDrafts } from './hooks/useDraft.js';

// Production builds only: development keeps the browser tools available.
pruneLocalDrafts();
installProtection({ enabled: import.meta.env.PROD && import.meta.env.VITE_ALLOW_DEVTOOLS !== 'true' });

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
