export interface RegisterValues {
  email: string; password: string; fullName: string; role: '' | 'client' | 'freelancer';
  acceptTerms: boolean; acceptPrivacy: boolean; confirmAge18: boolean; marketing: boolean;
}
export type RegisterErrors = Partial<Record<keyof RegisterValues, string>>;

export const emptyRegister: RegisterValues = {
  email: '', password: '', fullName: '', role: '', acceptTerms: false, acceptPrivacy: false, confirmAge18: false, marketing: false,
};

/** Kiểm tra phía trình duyệt. Backend vẫn là nơi quyết định cuối cùng. */
export function validateRegister(v: RegisterValues): RegisterErrors {
  const e: RegisterErrors = {};
  if (!/^\S+@\S+\.\S+$/.test(v.email)) e.email = 'Email không hợp lệ';
  if (v.password.length < 8) e.password = 'Mật khẩu tối thiểu 8 ký tự';
  if (!v.fullName.trim()) e.fullName = 'Nhập họ tên';
  if (!v.role) e.role = 'Chọn vai trò';
  if (!v.acceptTerms) e.acceptTerms = 'Cần đồng ý Điều khoản sử dụng';
  if (!v.acceptPrivacy) e.acceptPrivacy = 'Cần đồng ý Chính sách bảo mật';
  if (!v.confirmAge18) e.confirmAge18 = 'Cần xác nhận đủ 18 tuổi';
  return e;
}

export const toPayload = (v: RegisterValues) => ({
  email: v.email.trim(), password: v.password, fullName: v.fullName.trim(), role: v.role, countryCode: 'VN',
  acceptTerms: v.acceptTerms, acceptPrivacy: v.acceptPrivacy, confirmAge18: v.confirmAge18, marketing: v.marketing,
});
