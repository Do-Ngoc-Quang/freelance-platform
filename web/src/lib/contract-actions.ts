import type { Role } from './session';

export type MilestoneAction = 'fund' | 'submit' | 'approve';

/** Hành động mà vai trò này có thể làm tiếp trên milestone (khớp máy trạng thái ở backend). */
export function nextAction(role: Role | null, status: string): { action: MilestoneAction; label: string } | null {
  if (role === 'client' && status === 'pending') return { action: 'fund', label: 'Nạp tiền (giả lập)' };
  if (role === 'freelancer' && status === 'funded') return { action: 'submit', label: 'Nộp sản phẩm' };
  if (role === 'client' && status === 'submitted') return { action: 'approve', label: 'Duyệt và chuyển tiền (giả lập)' };
  return null;
}

export const canDispute = (status: string) => status === 'funded' || status === 'submitted';
