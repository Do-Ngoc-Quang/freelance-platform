'use client';
import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { ApiError, setToken } from '@/lib/api';
import { call } from '@/lib/client';
import { validateLogin } from '@/lib/proposal';
import { Button } from './Button';
import { Field } from './Field';
import { Toast } from './Toast';

export function LoginForm({ onDone }: { onDone?: () => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const errs = validateLogin(email, password);
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true); setMsg(null);
    try {
      const { token } = await call<{ token: string }>('POST /auth/login', { body: { email, password } });
      setToken(token);
      onDone?.();
    } catch (err) {
      setMsg(err instanceof ApiError ? err.message : 'Không kết nối được máy chủ');
    } finally { setBusy(false); }
  }

  return (
    <form onSubmit={submit} noValidate className="mx-auto flex w-full max-w-md flex-col gap-4" aria-label="Đăng nhập">
      <Field label="Email" type="email" autoComplete="email" value={email} error={errors.email} onChange={(e) => setEmail(e.target.value)} />
      <Field label="Mật khẩu" type="password" autoComplete="current-password" value={password} error={errors.password} onChange={(e) => setPassword(e.target.value)} />
      {msg && <Toast kind="danger" message={msg} />}
      <Button type="submit" loading={busy}>Đăng nhập</Button>
      <p className="text-center text-sm"><Link href="/forgot-password" className="text-primary underline">Quên mật khẩu?</Link></p>
      <p className="text-center text-sm text-text-secondary">Chưa có tài khoản? <Link href="/register" className="text-primary underline">Đăng ký</Link></p>
    </form>
  );
}
