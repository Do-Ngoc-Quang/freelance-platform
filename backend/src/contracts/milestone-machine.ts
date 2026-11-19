/** Máy trạng thái milestone: bảng chuyển hợp lệ là dữ liệu, có test. */
export type MilestoneStatus = 'pending' | 'funded' | 'submitted' | 'approved' | 'released' | 'refunded' | 'disputed';
export type MilestoneAction = 'fund' | 'submit' | 'approve' | 'request_changes';

export const TRANSITIONS: Record<MilestoneAction, { from: MilestoneStatus; to: MilestoneStatus }> = {
  fund: { from: 'pending', to: 'funded' },
  submit: { from: 'funded', to: 'submitted' },
  // duyệt = giải ngân ngay; trạng thái `approved` trung gian chưa dùng ở bước này
  approve: { from: 'submitted', to: 'released' },
  // client yêu cầu chỉnh sửa: trả về funded (tiền vẫn nằm trong ký quỹ), có giới hạn số lần
  request_changes: { from: 'submitted', to: 'funded' },
};

export function canApply(action: MilestoneAction, status: MilestoneStatus): boolean {
  return TRANSITIONS[action].from === status;
}

/** Số lần tối đa client được yêu cầu chỉnh sửa một milestone; quá mức thì phải duyệt hoặc mở tranh chấp. */
export const MAX_REVISIONS = 3;
