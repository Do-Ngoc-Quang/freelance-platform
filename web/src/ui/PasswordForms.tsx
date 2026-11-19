'use client';
import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { ApiError } from '@/lib/api';
import { call } from '@/lib/client';
import { validateNewPassword } from '@/lib/milestones';
import { Button } from './Button';
import { Field } from './Field';
import { Toast } from './Toast';

type Msg = { kind: 'success' | 'danger'; text: string } | null;
const errText = (e: unknown) => (e instanceof ApiError ? e.message : 'Không kết nối được máy chủ');

export function ForgotPasswordForm() {
  const [email, setEmail] = useState('');
  const [msg, setMsg] = useState<Msg>(null);
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email)) { setMsg({ kind: 'danger', text: 'Email không hợp lệ' }); return; }
    setBusy(true);
    try { await call('POST /auth/forgot-password', { body: { email } }); setMsg({ kind: 'success', text: 'Nếu email tồn tại, chúng tôi đã gửi hướng dẫn đặt lại mật khẩu. (Email hiện là bản giả lập.)' }); }
    catch (err) { setMsg({ kind: 'danger', text: errText(err) }); } finally { setBusy(false); }
  }
  return (
    <form onSubmit={submit} noValidate className="mx-auto flex w-full max-w-md flex-col gap-4" aria-label="Quên mật khẩu">
      <Field label="Email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
      {msg && <Toast kind={msg.kind} message={msg.text} />}
      <Button type="submit" loading={busy}>Gửi hướng dẫn</Button>
      <Link href="/login" className="text-center text-sm text-primary underline">Quay lại đăng nhập</Link>
    </form>
  );
}

export function ResetPasswordForm({ token }: { token: string }) {
  const [pw, setPw] = useState('');
  const [again, setAgain] = useState('');
  const [msg, setMsg] = useState<Msg>(null);
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    const errs = validateNewPassword('x', pw, again);
    if (errs.next || errs.again) { setMsg({ kind: 'danger', text: errs.next ?? errs.again }); return; }
    setBusy(true);
    try { await call('POST /auth/reset-password', { body: { token, newPassword: pw } }); setMsg({ kind: 'success', text: 'Đã đặt lại mật khẩu. Hãy đăng nhập lại.' }); }
    catch (err) { setMsg({ kind: 'danger', text: errText(err) }); } finally { setBusy(false); }
  }
  return (
    <form onSubmit={submit} noValidate className="mx-auto flex w-full max-w-md flex-col gap-4" aria-label="Đặt lại mật khẩu">
      <Field label="Mật khẩu mới" type="password" autoComplete="new-password" hint="Tối thiểu 8 ký tự" value={pw} onChange={(e) => setPw(e.target.value)} />
      <Field label="Nhập lại mật khẩu mới" type="password" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} />
      {msg && <Toast kind={msg.kind} message={msg.text} />}
      <Button type="submit" loading={busy}>Đặt lại mật khẩu</Button>
      <Link href="/login" className="text-center text-sm text-primary underline">Đến trang đăng nhập</Link>
    </form>
  );
}

export function ChangePasswordForm() {
  const [v, setV] = useState({ current: '', next: '', again: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<Msg>(null);
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    const errs = validateNewPassword(v.current, v.next, v.again);
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true); setMsg(null);
    try {
      await call('POST /auth/change-password', { body: { currentPassword: v.current, newPassword: v.next } });
      setMsg({ kind: 'success', text: 'Đã đổi mật khẩu. Các phiên đăng nhập khác đã bị thu hồi.' });
      setV({ current: '', next: '', again: '' });
    } catch (err) { setMsg({ kind: 'danger', text: errText(err) }); } finally { setBusy(false); }
  }
  return (
    <form onSubmit={submit} noValidate className="flex max-w-md flex-col gap-4" aria-label="Đổi mật khẩu">
      <Field label="Mật khẩu hiện tại" type="password" autoComplete="current-password" value={v.current} error={errors.current} onChange={(e) => setV({ ...v, current: e.target.value })} />
      <Field label="Mật khẩu mới" type="password" autoComplete="new-password" hint="Tối thiểu 8 ký tự" value={v.next} error={errors.next} onChange={(e) => setV({ ...v, next: e.target.value })} />
      <Field label="Nhập lại mật khẩu mới" type="password" autoComplete="new-password" value={v.again} error={errors.again} onChange={(e) => setV({ ...v, again: e.target.value })} />
      {msg && <Toast kind={msg.kind} message={msg.text} />}
      <Button type="submit" loading={busy}>Đổi mật khẩu</Button>
    </form>
  );
}
