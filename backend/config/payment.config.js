import 'dotenv/config';

export const paymentConfig = {
  acceptedMethods: ['cash', 'gcash', 'bank_transfer', 'check', 'other'],
  // If a penalty is unpaid past this many days, it's flagged in reports as overdue.
  overdueAfterDays: Number(process.env.PAYMENT_OVERDUE_DAYS || 30)
};
