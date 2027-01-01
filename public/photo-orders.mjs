export const PHOTO_STAGES = ['pending', 'confirmed', 'shot', 'editing', 'delivered'];

export function previousPhotoStatus(order) {
  if (order.status === 'pending') return null;
  return order.workflow?.history?.at(-1) || PHOTO_STAGES[PHOTO_STAGES.indexOf(order.status) - 1] || null;
}

// Both SQLite and IndexedDB apply this plan in the same transaction as the order.
export function photoTransition(order, from, to, request) {
  if (request.expectedStatus !== undefined && request.expectedStatus !== from) {
    throw new Error('排单状态已变动，请刷新后重试');
  }
  if (from === to) return null;
  const history = [...(order.workflow?.history || [])];
  const earlier = history.lastIndexOf(to);
  if (to === 'pending') history.length = 0;
  else if (earlier >= 0) history.length = earlier;
  else if (PHOTO_STAGES.includes(from) && to !== previousPhotoStatus({status:from, workflow:order.workflow})) history.push(from);
  const collect = to === 'delivered' ? Math.max(0, order.balanceCents) : 0;
  if (to === 'delivered' && (collect || request.collectCents !== undefined) && request.collectCents !== collect) {
    throw new Error('请核对当前待收尾款后重新确认交付');
  }
  const receipt = from === 'delivered' && order.payments.find(p => p.id === order.workflow?.receiptId);
  if (receipt && request.removeReceiptId !== null && request.removeReceiptId !== receipt.id) {
    throw new Error('请先选择保留或撤销本次交付的自动收款');
  }
  return { workflow: { history, receiptId: null }, collect, remove: receipt && request.removeReceiptId === receipt.id ? receipt.id : null };
}
