export const PHOTO_STAGES = ['pending', 'confirmed', 'shot', 'editing', 'delivered'];

export function previousPhotoStatus(order) {
  return PHOTO_STAGES[PHOTO_STAGES.indexOf(order.status) - 1] || null;
}

// Both SQLite and IndexedDB apply this plan in the same transaction as the order.
export function photoTransition(order, from, to, request) {
  if (request.expectedStatus !== undefined && request.expectedStatus !== from) {
    throw new Error('排单状态已变动，请刷新后重试');
  }
  if (from === to) return null;
  const collect = to === 'delivered' ? Math.max(0, order.balanceCents) : 0;
  if (to === 'delivered' && (collect || request.collectCents !== undefined) && request.collectCents !== collect) {
    throw new Error('请核对当前待收尾款后重新确认交付');
  }
  const receipt = from === 'delivered' && order.payments.find(p => p.id === order.workflow?.receiptId);
  if (receipt && request.removeReceiptId !== null && request.removeReceiptId !== receipt.id) {
    throw new Error('请先选择保留或撤销本次交付的自动收款');
  }
  return { workflow: { receiptId: null }, collect, remove: receipt && request.removeReceiptId === receipt.id ? receipt.id : null };
}

// Use the receipt date even when the shoot and delivery fall in different months.
export function incomeByMonth(orders) {
  const months = new Map();
  for (const order of orders) {
    for (const payment of order.payments || []) {
      const month = payment.paidAt?.slice(0, 7);
      if (!month) continue;
      const income = months.get(month) || { count: 0, cents: 0 };
      income.count++;
      income.cents += payment.amountCents;
      months.set(month, income);
    }
  }
  return months;
}
