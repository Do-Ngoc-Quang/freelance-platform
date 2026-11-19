export interface ProposalValues { coverLetter: string; bidAmount: string }
export type ProposalErrors = Partial<Record<keyof ProposalValues, string>>;

export function validateProposal(v: ProposalValues): ProposalErrors {
  const e: ProposalErrors = {};
  if (v.coverLetter.trim().length < 20) e.coverLetter = 'Thư giới thiệu cần ít nhất 20 ký tự';
  const n = Number(v.bidAmount.replace(/[.,\s]/g, ''));
  if (!v.bidAmount.trim() || !Number.isInteger(n) || n <= 0) e.bidAmount = 'Nhập số tiền là số nguyên dương (đồng)';
  return e;
}
export const toProposalPayload = (v: ProposalValues) => ({ coverLetter: v.coverLetter.trim(), bidAmount: Number(v.bidAmount.replace(/[.,\s]/g, '')) });

export function validateLogin(email: string, password: string) {
  const e: { email?: string; password?: string } = {};
  if (!/^\S+@\S+\.\S+$/.test(email)) e.email = 'Email không hợp lệ';
  if (!password) e.password = 'Nhập mật khẩu';
  return e;
}
