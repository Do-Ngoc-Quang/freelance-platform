'use client';
import { useRouter } from 'next/navigation';
import { LoginForm, PublicShell } from '@/ui';

export default function LoginPage() {
  const router = useRouter();
  return (
    <PublicShell>
      <h1 className="mb-6 text-center text-2xl font-semibold text-text-primary">Đăng nhập</h1>
      <LoginForm onDone={() => router.push('/dashboard')} />
    </PublicShell>
  );
}
