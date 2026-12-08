import React, { useEffect, useState } from 'react';
import { api } from '../api/client.js';

// Visitor demo website only (backend/demo-server.mjs): a small label so
// nobody mistakes the sample site for the real system. Hidden everywhere else.
export default function DemoBanner() {
  const [demo, setDemo] = useState(false);
  useEffect(() => { api.health().then((h) => setDemo(!!h.demo)).catch(() => {}); }, []);
  if (!demo) return null;
  return (
    <div
      data-testid="demo-banner"
      style={{
        position: 'fixed', top: 0, left: 0, right: 0, zIndex: 900, height: 18, lineHeight: '18px',
        background: 'rgba(124, 58, 237, 0.92)', color: '#fff', textAlign: 'center',
        fontSize: 11, fontWeight: 600, letterSpacing: 0.4, pointerEvents: 'none', whiteSpace: 'nowrap', overflow: 'hidden'
      }}
    >
      VISITOR DEMO · sample data · resets automatically
    </div>
  );
}
