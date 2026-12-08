import { api } from '../api/client.js';

// Penalties are financial data: the secretary's account isn't allowed to
// read them, so for that role the section is simply left out (penalties: null)
// instead of the whole profile failing.
export async function fetchMemberProfileData(memberId) {
  const [memberRes, attendanceRes, penaltiesRes] = await Promise.all([
    api.getMember(memberId),
    api.memberAttendance(memberId),
    api.memberPenalties(memberId).catch((err) => {
      if (err.status === 403) return null;
      throw err;
    })
  ]);
  return {
    member: memberRes.member,
    attendance: attendanceRes.attendance || [],
    penalties: penaltiesRes ? penaltiesRes.penalties || [] : null,
    balance: penaltiesRes ? penaltiesRes.balance || 0 : null
  };
}
