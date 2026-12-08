import React, { useEffect, useState } from 'react';
import MemberProfileContent from './MemberProfileContent.jsx';
import { fetchMemberProfileData } from '../utils/memberProfile.js';

const PANEL_STYLE = {
  background: 'var(--ivgva-panel)',
  color: 'var(--ivgva-navy)',
  borderRadius: 'var(--ivgva-radius-lg)',
  width: 900,
  maxWidth: '90vw',
  maxHeight: '90vh',
  overflowY: 'auto',
  padding: 24,
  border: '1px solid var(--ivgva-border)',
  boxShadow: 'var(--ivgva-shadow-elevated)'
};

export default function MemberProfileModal({ isOpen, onClose, memberId }) {
  const [member, setMember] = useState(null);
  const [attendance, setAttendance] = useState([]);
  const [penalties, setPenalties] = useState([]);
  const [balance, setBalance] = useState(0);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!isOpen || !memberId) return;
    let cancelled = false;
    setMember(null);
    setAttendance([]);
    setPenalties([]);
    setBalance(0);
    setError(null);
    fetchMemberProfileData(memberId)
      .then((d) => {
        if (cancelled) return;
        setMember(d.member);
        setAttendance(d.attendance);
        setPenalties(d.penalties);
        setBalance(d.balance);
      })
      .catch((e) => {
        if (cancelled) return;
        setError(e.message);
      });
    return () => { cancelled = true; };
  }, [isOpen, memberId]);

  if (!isOpen) return null;

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0, 0, 0, 0.5)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 100
      }}
    >
      <div style={PANEL_STYLE}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
          <h3 style={{ margin: 0, fontSize: 20 }}>{member ? member.full_name : 'Profile'}</h3>
          <button
            className="btn-outline"
            style={{ padding: 6, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
            onClick={onClose}
          >
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" style={{ margin: 0 }}>
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        {error ? (
          <p style={{ color: 'var(--ivgva-red)', fontSize: 13 }}>{error}</p>
        ) : !member ? (
          <p style={{ color: 'var(--ivgva-muted)', fontSize: 14 }}>Loading…</p>
        ) : (
          <MemberProfileContent
            member={member}
            attendance={attendance}
            penalties={penalties}
            balance={balance}
          />
        )}
      </div>
    </div>
  );
}