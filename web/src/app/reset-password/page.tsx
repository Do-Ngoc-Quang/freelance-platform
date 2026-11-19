import { PublicShell, ResetPasswordForm } from '@/ui';

export const metadata = { title: 'Đặt lại mật khẩu · Freelance IT Việt Nam' };

export default async function Page({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  return (
    <PublicShell>
      <h1 className="mb-6 text-center text-2xl font-semibold text-text-primary">Đặt lại mật khẩu</h1>
      {token ? <ResetPasswordForm token={token} /> : <p className="text-center text-text-secondary">Liên kết không hợp lệ: thiếu mã đặt lại.</p>}
    </PublicShell>
  );
}
