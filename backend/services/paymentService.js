import { Penalty } from '../database/models/Penalty.js';
import { Payment } from '../database/models/Payment.js';
import { paymentConfig } from '../config/payment.config.js';
import { db } from '../database/db.js';

export const paymentService = {
  recordPayment(input) {
    return db.transaction(() => this._record(input))();
  },
  _record({ penaltyId, amount, method, referenceNo, recordedBy, notes }) {
    if (!paymentConfig.acceptedMethods.includes(method)) {
      throw new Error(`Unsupported payment method: ${method}`);
    }
    const penalty = Penalty.findById(penaltyId);
    if (!penalty) throw new Error('Penalty not found.');
    if (penalty.status === 'paid') throw new Error('This penalty is already fully paid.');
    if (penalty.status === 'waived') throw new Error('This penalty was waived and cannot be paid.');

    const remaining = Math.round((penalty.amount - penalty.amount_paid) * 100) / 100;
    if (amount > remaining + 0.001) {
      throw new Error(`Amount exceeds remaining balance of ${remaining}.`);
    }

    const payment = Payment.create({
      penaltyId,
      memberId: penalty.member_id,
      amount,
      method,
      referenceNo,
      recordedBy,
      notes
    });

    const updatedPenalty = Penalty.applyPayment(penaltyId, amount);
    return { payment, penalty: updatedPenalty };
  }
};
