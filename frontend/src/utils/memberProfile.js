import { api } from '../api/client.js';

// Financial sections a role isn't allowed to read are left out
// (penalties: null, contributions: null) instead of the whole profile failing.
const unlessForbidden = (promise) => promise.catch((err) => {
  if (err.status === 403) return null;
  throw err;
});

export async function fetchMemberProfileData(memberId) {
  const [memberRes, attendanceRes, penaltiesRes, contributionsRes] = await Promise.all([
    api.getMember(memberId),
    api.memberAttendance(memberId),
    unlessForbidden(api.memberPenalties(memberId)),
    unlessForbidden(api.memberContributions(memberId))
  ]);
  return {
    member: memberRes.member,
    attendance: attendanceRes.attendance || [],
    penalties: penaltiesRes ? penaltiesRes.penalties || [] : null,
    balance: penaltiesRes ? penaltiesRes.balance || 0 : null,
    contributions: contributionsRes ? contributionsRes.contributions || [] : null
  };
}
