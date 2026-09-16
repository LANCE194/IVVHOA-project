import 'dotenv/config';

export const penaltyConfig = {
  lateAmount: Number(process.env.PENALTY_LATE_AMOUNT || 50),
  absentAmount: Number(process.env.PENALTY_ABSENT_AMOUNT || 150),
  currency: process.env.PENALTY_CURRENCY || 'PHP'
};
