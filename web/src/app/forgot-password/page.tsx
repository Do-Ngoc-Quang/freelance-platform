import { ForgotPasswordForm, PublicShell } from '@/ui';

export const metadata = { title: 'Quên mật khẩu · Freelance IT Việt Nam' };

export default function Page() {
  return (
    <PublicShell>
      <h1 className="mb-6 text-center text-2xl font-semibold text-text-primary">Quên mật khẩu</h1>
      <ForgotPasswordForm />
    </PublicShell>
  );
}
