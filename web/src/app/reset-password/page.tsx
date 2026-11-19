import { AuthLayout, PublicShell, ResetPasswordForm } from '@/ui';

export const metadata = { title: 'Đặt lại mật khẩu · Freelance IT Việt Nam' };

export default async function Page({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  return (
    <PublicShell>
      <AuthLayout title="Đặt lại mật khẩu" description="Chọn mật khẩu mới cho tài khoản của bạn.">
        {token ? <ResetPasswordForm token={token} /> : <p className="text-text-secondary">Liên kết không hợp lệ: thiếu mã đặt lại.</p>}
      </AuthLayout>
    </PublicShell>
  );
}
