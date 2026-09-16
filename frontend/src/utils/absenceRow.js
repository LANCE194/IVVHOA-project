export function mapAbsenceToPenaltyRow(absence, sessionName) {
  return {
    id: absence.penalty_id || `absence-${absence.attendance_id}`,
    member_id: absence.member_id,
    fullName: absence.full_name,
    amount: Number(absence.amount),
    session_id: absence.session_id || null,
    session_name: sessionName || null,
    attendance_id: absence.attendance_id,
    isAbsenceWithoutPenalty: !absence.penalty_id,
  };
}

export function mapPenaltyToRow(penalty) {
  return {
    ...penalty,
    fullName: penalty.full_name,
  };
}

export function getAbsenceRowActions(row) {
  if (row.isAbsenceWithoutPenalty) {
    return {};
  }
  return {
    canRemove: true,
  };
}
