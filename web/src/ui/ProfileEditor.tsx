'use client';
import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { ApiError } from '@/lib/api';
import { call } from '@/lib/client';
import { AVAILABILITY, toProfilePayload, validateProfile, type ProfileErrors, type ProfileValues } from '@/lib/profile';
import { currentRole, currentUserId } from '@/lib/session';
import type { FreelancerProfile } from '@/lib/types';
import { Button } from './Button';
import { Field } from './Field';
import { Skeleton } from './Skeleton';
import { Toast } from './Toast';

/** Freelancer sửa hồ sơ của chính mình. */
export function ProfileEditor() {
  const [v, setV] = useState<ProfileValues | null>(null);
  const [uid, setUid] = useState<string | null>(null);
  const [errors, setErrors] = useState<ProfileErrors>({});
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: 'success' | 'danger'; text: string } | null>(null);
  const [denied, setDenied] = useState(false);

  useEffect(() => {
    const id = currentUserId();
    setUid(id);
    if (!id || currentRole() !== 'freelancer') { setDenied(true); return; }
    call<FreelancerProfile>('GET /freelancers/{id}', { params: { id } }).then((p) => setV({
      headline: p.headline, bio: p.bio ?? '', hourlyRate: p.hourly_rate == null ? '' : String(p.hourly_rate),
      availability: p.availability, skills: p.skills.join(', '),
    })).catch((e) => setMsg({ kind: 'danger', text: e instanceof ApiError ? e.message : 'Không kết nối được máy chủ' }));
  }, []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!v) return;
    const errs = validateProfile(v);
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true); setMsg(null);
    try {
      await call('PUT /freelancers/me', { body: toProfilePayload(v) });
      setMsg({ kind: 'success', text: 'Đã lưu hồ sơ.' });
    } catch (err) { setMsg({ kind: 'danger', text: err instanceof ApiError ? err.message : 'Không kết nối được máy chủ' }); }
    finally { setBusy(false); }
  }

  if (denied) return <Toast kind="danger" message="Chỉ tài khoản freelancer đã đăng nhập mới có hồ sơ để sửa." />;
  if (!v) return msg ? <Toast kind={msg.kind} message={msg.text} /> : <Skeleton className="h-40 w-full" />;
  const set = (k: keyof ProfileValues, val: string) => setV({ ...v, [k]: val });
  return (
    <form onSubmit={submit} noValidate className="flex max-w-2xl flex-col gap-4" aria-label="Hồ sơ freelancer">
      <Field label="Tiêu đề hồ sơ" hint="Ví dụ: Backend developer NestJS, 5 năm kinh nghiệm" value={v.headline} error={errors.headline} onChange={(e) => set('headline', e.target.value)} />
      <div className="flex flex-col gap-1">
        <label htmlFor="bio" className="text-sm font-medium text-text-primary">Giới thiệu</label>
        <textarea id="bio" rows={6} value={v.bio} onChange={(e) => set('bio', e.target.value)} className="rounded-md border border-border-control bg-bg-surface p-3 text-base text-text-primary" />
      </div>
      <Field label="Giá theo giờ (₫)" inputMode="numeric" value={v.hourlyRate} error={errors.hourlyRate} onChange={(e) => set('hourlyRate', e.target.value)} />
      <div className="flex flex-col gap-1">
        <label htmlFor="avail" className="text-sm font-medium text-text-primary">Trạng thái</label>
        <select id="avail" value={v.availability} onChange={(e) => set('availability', e.target.value)} className="h-11 rounded-md border border-border-control bg-bg-surface px-3 text-base text-text-primary">
          {Object.entries(AVAILABILITY).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
      </div>
      <Field label="Kỹ năng" hint="Cách nhau bằng dấu phẩy, ví dụ: NestJS, PostgreSQL" value={v.skills} onChange={(e) => set('skills', e.target.value)} />
      {msg && <Toast kind={msg.kind} message={msg.text} />}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" loading={busy}>Lưu hồ sơ</Button>
        {uid && <Link href={`/freelancers/${uid}`} className="text-primary underline">Xem hồ sơ công khai</Link>}
      </div>
    </form>
  );
}
