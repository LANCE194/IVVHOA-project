import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import FaceEnrollModal from './FaceEnrollModal.jsx';

// "Face ID" on a member's profile: the faces allowed to attend for this
// member — the member and their proxy. President and secretary only.
export default function FaceIdSection({ memberId }) {
  const { user } = useAuth();
  const allowed = ['admin', 'secretary'].includes(user?.role);
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [enrolling, setEnrolling] = useState(null); // 'member' | 'proxy'

  const load = useCallback(() => {
    api.memberFaces(memberId).then(setData).catch((e) => setError(e.message));
  }, [memberId]);
  useEffect(() => { if (allowed) load(); }, [allowed, load]);
  if (!allowed) return null;

  async function remove(person) {
    if (!window.confirm(`Remove the enrolled ${person === 'proxy' ? 'proxy' : 'member'} face?`)) return;
    try { await api.removeFace(memberId, person); load(); } catch (e) { setError(e.message); }
  }

  const profile = (person) => data?.profiles.find((p) => p.person === person);
  const card = (person) => {
    const p = profile(person);
    const name = person === 'member' ? data.member.fullName : (p?.name || data.member.proxyName);
    return (
      <div key={person} data-testid={`face-card-${person}`} style={{ display: 'flex', gap: 12, alignItems: 'center', padding: 12, border: '1px solid var(--ivgva-border)', borderRadius: 12, flex: '1 1 240px', minWidth: 0, flexWrap: 'wrap' }}>
        {p?.photo
          ? <img src={p.photo} alt="" width={64} height={64} style={{ borderRadius: 10, objectFit: 'cover', flexShrink: 0 }} />
          : <div style={{ width: 64, height: 64, borderRadius: 10, background: 'var(--ivgva-panel-muted)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 26, flexShrink: 0 }}>👤</div>}
        <div style={{ flex: '1 1 100px', minWidth: 0 }}>
          <div style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: 0.5, color: 'var(--ivgva-muted)' }}>{person === 'member' ? 'Member' : 'Proxy'}</div>
          <div style={{ fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{name || 'No proxy set'}</div>
          <div style={{ fontSize: 12, color: p ? 'var(--ivgva-green, #22c55e)' : 'var(--ivgva-muted)' }}>{p ? '✓ Face enrolled' : 'Not enrolled'}</div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginLeft: 'auto' }}>
          <button type="button" className={p ? 'btn-outline' : 'btn'} style={{ padding: '0.3em 0.8em', fontSize: 13, width: 'auto' }} onClick={() => setEnrolling(person)}>
            {p ? 'Re-enrol' : 'Enrol face'}
          </button>
          {p && <button type="button" className="btn-outline" style={{ padding: '0.3em 0.8em', fontSize: 13, color: 'var(--ivgva-red)', width: 'auto' }} onClick={() => remove(person)}>Remove</button>}
        </div>
      </div>
    );
  };

  return (
    <section aria-label="Face ID" style={{ marginTop: 20 }}>
      <h4 style={{ margin: '0 0 6px', fontSize: 14, textTransform: 'uppercase', letterSpacing: 0.5 }}>Face ID for check-in</h4>
      <p style={{ margin: '0 0 12px', fontSize: 13, color: 'var(--ivgva-muted)' }}>
        After the QR scan, only these faces can check in for this member — the member or their proxy.
      </p>
      {error && <p style={{ color: 'var(--ivgva-red)', fontSize: 13 }}>{error}</p>}
      {data && <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>{card('member')}{card('proxy')}</div>}
      {enrolling && data && (
        <FaceEnrollModal
          member={data.member}
          person={enrolling}
          onClose={() => { setEnrolling(null); load(); }}
          onSaved={() => load()}
        />
      )}
    </section>
  );
}
