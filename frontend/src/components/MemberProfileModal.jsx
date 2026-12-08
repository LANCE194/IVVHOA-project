import React, { useEffect, useState, useCallback, useRef } from 'react';
import MemberProfileContent from './MemberProfileContent.jsx';
import FaceIdSection from './FaceIdSection.jsx';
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
  const [contributions, setContributions] = useState([]);
  const [error, setError] = useState(null);
  const panelRef = useRef(null);

  const handleKeyDown = useCallback((e) => {
    if (e.key === 'Escape') onClose();
  }, [onClose]);

  useEffect(() => {
    if (!isOpen) return;
    document.addEventListener('keydown', handleKeyDown);
    if (panelRef.current) panelRef.current.focus();
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, handleKeyDown]);

  useEffect(() => {
    if (!isOpen || !memberId) return;
    let cancelled = false;
    setMember(null);
    setAttendance([]);
    setPenalties([]);
    setBalance(0);
    setContributions([]);
    setError(null);
    fetchMemberProfileData(memberId)
      .then((d) => {
        if (cancelled) return;
        setMember(d.member);
        setAttendance(d.attendance);
        setPenalties(d.penalties);
        setBalance(d.balance);
        setContributions(d.contributions);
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
      role="dialog"
      aria-modal="true"
      aria-label={member ? `${member.full_name} profile` : 'Member profile'}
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
      <div ref={panelRef} tabIndex={-1} style={{ ...PANEL_STYLE, outline: 'none' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
          <h3 style={{ margin: 0, fontSize: 20 }}>{member ? member.full_name : 'Profile'}</h3>
          <button
            className="btn-outline"
            aria-label="Close profile"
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
          <>
            <MemberProfileContent
              member={member}
              attendance={attendance}
              penalties={penalties}
              balance={balance}
              contributions={contributions}
            />
            <FaceIdSection memberId={memberId} />
          </>
        )}
      </div>
    </div>
  );
}