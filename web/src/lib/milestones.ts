export interface MilestoneRow { title: string; amount: string }

const toInt = (s: string) => Number(s.replace(/[.,\s]/g, ''));

/** Tổng milestone phải bằng giá đã chào (backend cũng kiểm tra lại). */
export function validateMilestones(rows: MilestoneRow[], bid: number): string | null {
  if (rows.length === 0) return 'Cần ít nhất một giai đoạn';
  for (const r of rows) {
    if (!r.title.trim()) return 'Mỗi giai đoạn cần có tên';
    const n = toInt(r.amount);
    if (!Number.isInteger(n) || n <= 0) return 'Số tiền giai đoạn phải là số nguyên dương';
  }
  const sum = rows.reduce((s, r) => s + toInt(r.amount), 0);
  return sum === bid ? null : `Tổng giai đoạn (${sum.toLocaleString('vi-VN')}) phải bằng giá chào (${bid.toLocaleString('vi-VN')})`;
}
export const toMilestonePayload = (rows: MilestoneRow[]) => rows.map((r) => ({ title: r.title.trim(), amount: toInt(r.amount) }));

export function validateJob(v: { title: string; description: string; budgetMin: string; budgetMax: string }): Record<string, string> {
  const e: Record<string, string> = {};
  if (v.title.trim().length < 5) e.title = 'Tiêu đề cần ít nhất 5 ký tự';
  if (v.description.trim().length < 20) e.description = 'Mô tả cần ít nhất 20 ký tự';
  const a = v.budgetMin ? toInt(v.budgetMin) : null, b = v.budgetMax ? toInt(v.budgetMax) : null;
  if (a !== null && (!Number.isInteger(a) || a < 0)) e.budgetMin = 'Ngân sách không hợp lệ';
  if (b !== null && (!Number.isInteger(b) || b < 0)) e.budgetMax = 'Ngân sách không hợp lệ';
  if (a !== null && b !== null && !e.budgetMin && !e.budgetMax && b < a) e.budgetMax = 'Ngân sách tối đa phải lớn hơn hoặc bằng tối thiểu';
  return e;
}
export function toJobPayload(v: { title: string; description: string; budgetMin: string; budgetMax: string; skills: string }) {
  return {
    title: v.title.trim(), description: v.description.trim(),
    ...(v.budgetMin ? { budgetMin: toInt(v.budgetMin) } : {}), ...(v.budgetMax ? { budgetMax: toInt(v.budgetMax) } : {}),
    skills: v.skills.split(',').map((s) => s.trim()).filter(Boolean),
  };
}

export function validateNewPassword(current: string, next: string, again: string): Record<string, string> {
  const e: Record<string, string> = {};
  if (!current) e.current = 'Nhập mật khẩu hiện tại';
  if (next.length < 8) e.next = 'Mật khẩu mới tối thiểu 8 ký tự';
  else if (next !== again) e.again = 'Mật khẩu nhập lại không khớp';
  return e;
}
