export function mapAbsenceToPenaltyRow(absence) {
  return {
    id: absence.penalty_id || `absence-${absence.attendance_id}`,
    member_id: absence.member_id,
    fullName: absence.full_name,
    amount: Number(absence.amount),
    amount_paid: Number(absence.amount_paid || 0),
    status: absence.penalty_status || 'unpaid',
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

export function isRowSettled(row) {
  return row.status === 'paid' || row.status === 'waived';
}

export function getAbsenceRowActions(row) {
  if (row.isAbsenceWithoutPenalty) {
    return {};
  }
  const settled = isRowSettled(row);
  return {
    canPay: !settled,
    canRemove: true,
  };
}
