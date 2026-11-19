'use client';
import { useRouter } from 'next/navigation';
import { AuthLayout, LoginForm, PublicShell } from '@/ui';

export default function LoginPage() {
  const router = useRouter();
  return (
    <PublicShell>
      <AuthLayout title="Đăng nhập" description="Chào mừng bạn quay lại. Tiếp tục các việc và hợp đồng đang dở.">
        <LoginForm onDone={() => router.push('/dashboard')} />
      </AuthLayout>
    </PublicShell>
  );
}
