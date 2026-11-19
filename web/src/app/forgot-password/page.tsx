import { AuthLayout, ForgotPasswordForm, PublicShell } from '@/ui';

export const metadata = { title: 'Quên mật khẩu · Freelance IT Việt Nam' };

export default function Page() {
  return (
    <PublicShell>
      <AuthLayout title="Quên mật khẩu" description="Nhập email đã đăng ký, chúng tôi sẽ gửi liên kết đặt lại mật khẩu.">
        <ForgotPasswordForm />
      </AuthLayout>
    </PublicShell>
  );
}
