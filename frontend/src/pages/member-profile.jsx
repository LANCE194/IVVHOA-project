import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { isAdmin } from '../utils/permissions.js';
import MemberProfileContent from '../components/MemberProfileContent.jsx';
import FaceIdSection from '../components/FaceIdSection.jsx';
import { fetchMemberProfileData } from '../utils/memberProfile.js';

export default function MemberProfile() {
  const { id } = useParams();
  const isSelf = !id;
  const { user } = useAuth();
  const admin = isAdmin(user);

  const [member, setMember] = useState(null);
  const [attendance, setAttendance] = useState([]);
  const [penalties, setPenalties] = useState([]);
  const [balance, setBalance] = useState(0);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (isSelf) {
      Promise.all([
        api.myProfile(),
        api.myAttendance(),
        api.myPenalties()
      ]).then(([m, a, p]) => {
        setMember(m.member || m);
        setAttendance(a.attendance || []);
        setPenalties(p.penalties || []);
        setBalance(p.balance || 0);
      }).catch(e => setError(e.message));
    } else {
      fetchMemberProfileData(id)
        .then((d) => {
          setMember(d.member);
          setAttendance(d.attendance);
          setPenalties(d.penalties);
          setBalance(d.balance);
        })
        .catch(e => setError(e.message));
    }
  }, [id, isSelf]);

  if (!member) return <div style={{ padding: 24 }}>{error || 'Loading…'}</div>;

  return (
    <div style={{ padding: 24, maxWidth: 900, margin: '0 auto' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
            {!isSelf && (
              <Link to="/members" aria-label="Back to Members" title="Back to Members"
                style={{ textDecoration: 'none', fontSize: 32, lineHeight: 1, color: 'var(--ivgva-navy)' }}>
                ←
              </Link>
            )}
            <h1 style={{ margin: 0 }}>{member.full_name}</h1>
          </div>
          <p style={{ margin: '4px 0 0', color: 'var(--ivgva-muted)' }}>{member.address} · {member.phone} · {member.email}</p>
        </div>
        {!isSelf && admin && <Link to={`/members/${id}/edit`} className="btn" style={{ textDecoration: 'none' }}>Edit</Link>}
      </div>

      <MemberProfileContent
        member={member}
        attendance={attendance}
        penalties={penalties}
        balance={balance}
      />
      {!isSelf && <FaceIdSection memberId={id} />}
    </div>
  );
}