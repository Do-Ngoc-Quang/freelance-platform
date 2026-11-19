import { PublicShell, RegisterForm } from '@/ui';

export const metadata = { title: 'Đăng ký · Freelance IT Việt Nam' };

export default function RegisterPage() {
  return (
    <PublicShell>
      <h1 className="mb-6 text-center text-2xl font-semibold text-text-primary">Tạo tài khoản</h1>
      <RegisterForm />
    </PublicShell>
  );
}
