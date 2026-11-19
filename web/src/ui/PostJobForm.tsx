'use client';
import { useState, type FormEvent } from 'react';
import { ApiError } from '@/lib/api';
import { call } from '@/lib/client';
import { toJobPayload, validateJob } from '@/lib/milestones';
import { Button } from './Button';
import { Field } from './Field';
import { Toast } from './Toast';

export function PostJobForm({ onDone }: { onDone?: (id: string) => void }) {
  const [v, setV] = useState({ title: '', description: '', budgetMin: '', budgetMax: '', skills: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const set = (k: keyof typeof v, val: string) => setV((p) => ({ ...p, [k]: val }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    const errs = validateJob(v);
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true); setMsg(null);
    try {
      const job = await call<{ id: string }>('POST /jobs', { body: toJobPayload(v) });
      onDone?.(job.id);
    } catch (err) { setMsg(err instanceof ApiError ? err.message : 'Không kết nối được máy chủ'); }
    finally { setBusy(false); }
  }

  return (
    <form onSubmit={submit} noValidate className="flex max-w-2xl flex-col gap-4" aria-label="Đăng việc">
      <Field label="Tiêu đề" value={v.title} error={errors.title} onChange={(e) => set('title', e.target.value)} />
      <div className="flex flex-col gap-1">
        <label htmlFor="desc" className="text-sm font-medium text-text-primary">Mô tả</label>
        <textarea id="desc" rows={6} value={v.description} onChange={(e) => set('description', e.target.value)}
          aria-invalid={errors.description ? true : undefined} aria-describedby={errors.description ? 'desc-err' : undefined}
          className={`rounded-md border bg-bg-surface p-3 text-base text-text-primary ${errors.description ? 'border-danger' : 'border-border-control'}`} />
        {errors.description && <p id="desc-err" className="text-sm text-on-danger-soft">Lỗi: {errors.description}</p>}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Ngân sách tối thiểu (₫)" inputMode="numeric" value={v.budgetMin} error={errors.budgetMin} onChange={(e) => set('budgetMin', e.target.value)} />
        <Field label="Ngân sách tối đa (₫)" inputMode="numeric" value={v.budgetMax} error={errors.budgetMax} onChange={(e) => set('budgetMax', e.target.value)} />
      </div>
      <Field label="Kỹ năng" hint="Cách nhau bằng dấu phẩy, ví dụ: NestJS, PostgreSQL" value={v.skills} onChange={(e) => set('skills', e.target.value)} />
      {msg && <Toast kind="danger" message={msg} />}
      <Button type="submit" loading={busy}>Đăng việc</Button>
    </form>
  );
}
