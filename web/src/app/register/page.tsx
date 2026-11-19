import { AuthLayout, PublicShell, RegisterForm } from '@/ui';

export const metadata = { title: 'Đăng ký · Freelance IT Việt Nam' };

export default function RegisterPage() {
  return (
    <PublicShell>
      <AuthLayout title="Tạo tài khoản" description="Miễn phí đăng ký. Chọn vai trò phù hợp với bạn.">
        <RegisterForm />
      </AuthLayout>
    </PublicShell>
  );
}
