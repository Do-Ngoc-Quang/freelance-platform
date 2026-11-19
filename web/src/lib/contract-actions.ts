import type { Role } from './session';

export type MilestoneAction = 'fund' | 'submit' | 'approve';
/** Khớp MAX_REVISIONS ở backend. */
export const MAX_REVISIONS = 3;

/** Client có thể yêu cầu chỉnh sửa khi freelancer đã nộp và còn lượt. */
export const canRequestChanges = (role: Role | null, status: string, used: number) => role === 'client' && status === 'submitted' && used < MAX_REVISIONS;

/** Hợp đồng còn hủy được khi đang thực hiện và không có giai đoạn chờ duyệt hoặc tranh chấp. */
export const canCancelContract = (status: string, milestones: { status: string }[]) =>
  status === 'active' && !milestones.some((m) => m.status === 'submitted' || m.status === 'disputed');

/** Hành động mà vai trò này có thể làm tiếp trên milestone (khớp máy trạng thái ở backend). */
export function nextAction(role: Role | null, status: string): { action: MilestoneAction; label: string } | null {
  if (role === 'client' && status === 'pending') return { action: 'fund', label: 'Nạp tiền ký quỹ (giả lập)' };
  if (role === 'freelancer' && status === 'funded') return { action: 'submit', label: 'Nộp bài' };
  if (role === 'client' && status === 'submitted') return { action: 'approve', label: 'Duyệt và chuyển tiền (giả lập)' };
  return null;
}

export const canDispute = (status: string) => status === 'funded' || status === 'submitted';
