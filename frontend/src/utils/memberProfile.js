import { api } from '../api/client.js';

export async function fetchMemberProfileData(memberId) {
  const [memberRes, attendanceRes, penaltiesRes] = await Promise.all([
    api.getMember(memberId),
    api.memberAttendance(memberId),
    api.memberPenalties(memberId)
  ]);
  return {
    member: memberRes.member,
    attendance: attendanceRes.attendance || [],
    penalties: penaltiesRes.penalties || [],
    balance: penaltiesRes.balance || 0
  };
}
