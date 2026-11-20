'use client';
import { useEffect, useState, type FormEvent } from 'react';
import { ApiError } from '@/lib/api';
import { call } from '@/lib/client';
import { Button } from './Button';
import { Field } from './Field';
import { Toast } from './Toast';

/** Sửa tên hiển thị và quốc gia; đăng xuất mọi thiết bị khác. */
export function AccountForm() {
  const [f, setF] = useState({ fullName: '', countryCode: 'vn' });
  const [email, setEmail] = useState('');
  const [msg, setMsg] = useState<{ kind: 'success' | 'danger'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const fail = (e: unknown) => setMsg({ kind: 'danger', text: e instanceof ApiError ? e.message : 'Không kết nối được máy chủ' });
  useEffect(() => {
    call<{ email: string; full_name: string; country_code: string }>('GET /me').then((m) => { setEmail(m.email); setF({ fullName: m.full_name, countryCode: m.country_code }); }).catch(fail);
  }, []);
  async function save(e: FormEvent) {
    e.preventDefault();
    if (f.fullName.trim().length < 2) { setMsg({ kind: 'danger', text: 'Họ tên tối thiểu 2 ký tự' }); return; }
    setBusy(true);
    try { await call('PUT /me/account', { body: f }); setMsg({ kind: 'success', text: 'Đã lưu thông tin tài khoản.' }); } catch (err) { fail(err); } finally { setBusy(false); }
  }
  async function others() {
    try { const r = await call<{ revoked: number }>('POST /me/sessions/revoke-others'); setMsg({ kind: 'success', text: `Đã đăng xuất ${r.revoked} thiết bị khác.` }); } catch (err) { fail(err); }
  }
  return (
    <form onSubmit={save} noValidate aria-label="Thông tin tài khoản" className="flex max-w-md flex-col gap-4">
      <Field label="Email" value={email} readOnly hint="Email không đổi được ở đây." />
      <Field label="Họ tên" value={f.fullName} onChange={(e) => setF({ ...f, fullName: e.target.value })} />
      <Field label="Mã quốc gia (2 chữ cái)" value={f.countryCode} maxLength={2} onChange={(e) => setF({ ...f, countryCode: e.target.value })} />
      {msg && <Toast kind={msg.kind} message={msg.text} />}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" loading={busy}>Lưu</Button>
        <Button type="button" variant="secondary" onClick={others}>Đăng xuất thiết bị khác</Button>
      </div>
    </form>
  );
}
