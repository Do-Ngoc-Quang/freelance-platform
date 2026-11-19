/** Máy trạng thái milestone: bảng chuyển hợp lệ là dữ liệu, có test. */
export type MilestoneStatus = 'pending' | 'funded' | 'submitted' | 'approved' | 'released' | 'refunded' | 'disputed';
export type MilestoneAction = 'fund' | 'submit' | 'approve';

export const TRANSITIONS: Record<MilestoneAction, { from: MilestoneStatus; to: MilestoneStatus }> = {
  fund: { from: 'pending', to: 'funded' },
  submit: { from: 'funded', to: 'submitted' },
  // duyệt = giải ngân ngay; trạng thái `approved` trung gian chưa dùng ở bước này
  approve: { from: 'submitted', to: 'released' },
};

export function canApply(action: MilestoneAction, status: MilestoneStatus): boolean {
  return TRANSITIONS[action].from === status;
}
