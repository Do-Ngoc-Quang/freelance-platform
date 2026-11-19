'use client';
import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { api, ApiError, setToken } from '@/lib/api';
import { emptyRegister, toPayload, validateRegister, type RegisterErrors, type RegisterValues } from '@/lib/register';
import { Button } from './Button';
import { Checkbox } from './Checkbox';
import { Field } from './Field';
import { Toast } from './Toast';

export function RegisterForm() {
  const [v, setV] = useState<RegisterValues>(emptyRegister);
  const [errors, setErrors] = useState<RegisterErrors>({});
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: 'success' | 'danger'; text: string } | null>(null);
  const set = <K extends keyof RegisterValues>(k: K, val: RegisterValues[K]) => setV((p) => ({ ...p, [k]: val }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    const errs = validateRegister(v);
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true); setMsg(null);
    try {
      const { token } = await api<{ token: string }>('/auth/register', { method: 'POST', body: JSON.stringify(toPayload(v)) });
      setToken(token);
      setMsg({ kind: 'success', text: 'Đăng ký thành công.' });
    } catch (err) {
      setMsg({ kind: 'danger', text: err instanceof ApiError ? err.message : 'Không kết nối được máy chủ' });
    } finally { setBusy(false); }
  }

  return (
    <form onSubmit={submit} noValidate className="mx-auto flex w-full max-w-md flex-col gap-4" aria-label="Đăng ký">
      <Field label="Email" type="email" autoComplete="email" value={v.email} error={errors.email} onChange={(e) => set('email', e.target.value)} />
      <Field label="Họ tên" autoComplete="name" value={v.fullName} error={errors.fullName} onChange={(e) => set('fullName', e.target.value)} />
      <Field label="Mật khẩu" type="password" autoComplete="new-password" hint="Tối thiểu 8 ký tự" value={v.password} error={errors.password} onChange={(e) => set('password', e.target.value)} />
      <fieldset className="flex flex-col gap-1">
        <legend className="mb-1 text-sm font-medium text-text-primary">Bạn là</legend>
        {(['client', 'freelancer'] as const).map((r) => (
          <label key={r} className="flex min-h-11 items-center gap-3 text-sm text-text-primary">
            <input type="radio" name="role" value={r} checked={v.role === r} onChange={() => set('role', r)} className="h-5 w-5 accent-primary" />
            {r === 'client' ? 'Khách hàng (thuê freelancer)' : 'Freelancer (nhận việc)'}
          </label>
        ))}
        {errors.role && <p className="text-sm text-on-danger-soft">Lỗi: {errors.role}</p>}
      </fieldset>
      <div className="flex flex-col">
        <Checkbox checked={v.acceptTerms} error={errors.acceptTerms} onChange={(e) => set('acceptTerms', e.target.checked)}
          label={<>Tôi đồng ý <Link href="/terms" className="text-primary underline">Điều khoản sử dụng</Link></>} />
        <Checkbox checked={v.acceptPrivacy} error={errors.acceptPrivacy} onChange={(e) => set('acceptPrivacy', e.target.checked)}
          label={<>Tôi đồng ý <Link href="/privacy" className="text-primary underline">Chính sách bảo mật</Link></>} />
        <Checkbox checked={v.confirmAge18} error={errors.confirmAge18} onChange={(e) => set('confirmAge18', e.target.checked)}
          label="Tôi xác nhận đủ 18 tuổi" />
        <Checkbox checked={v.marketing} onChange={(e) => set('marketing', e.target.checked)}
          label="Tôi đồng ý nhận email giới thiệu (không bắt buộc, rút lại bất cứ lúc nào)" />
      </div>
      {msg && <Toast kind={msg.kind} message={msg.text} />}
      <Button type="submit" loading={busy}>Tạo tài khoản</Button>
    </form>
  );
}
