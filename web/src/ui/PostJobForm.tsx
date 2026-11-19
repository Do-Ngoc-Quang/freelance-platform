'use client';
import { useState, type FormEvent } from 'react';
import { ApiError } from '@/lib/api';
import { call } from '@/lib/client';
import { toJobPayload, validateJob } from '@/lib/milestones';
import { Button } from './Button';
import { Field, TextAreaField } from './Field';
import { Toast } from './Toast';
import { Card, CardHeader } from './Card';
import { Sparkles, Wallet } from './icons';
import type { JobDetail } from '@/lib/types';

/** Đăng việc mới, hoặc sửa việc đang mở khi truyền `job`. */
export function PostJobForm({ onDone, job }: { onDone?: (id: string) => void; job?: JobDetail }) {
  const [v, setV] = useState({
    title: job?.title ?? '', description: job?.description ?? '',
    budgetMin: job?.budget_min == null ? '' : String(job.budget_min), budgetMax: job?.budget_max == null ? '' : String(job.budget_max),
    skills: job?.skills?.join(', ') ?? '',
  });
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
      const saved = job
        ? await call<{ id: string }>('PUT /jobs/{id}', { params: { id: job.id }, body: toJobPayload(v) })
        : await call<{ id: string }>('POST /jobs', { body: toJobPayload(v) });
      onDone?.(saved.id);
    } catch (err) { setMsg(err instanceof ApiError ? err.message : 'Không kết nối được máy chủ'); }
    finally { setBusy(false); }
  }

  return (
    <form onSubmit={submit} noValidate className="grid items-start gap-6 lg:grid-cols-3" aria-label={job ? 'Sửa việc' : 'Đăng việc'}>
      <div className="flex flex-col gap-6 lg:col-span-2">
        <Card padding="lg" className="flex flex-col gap-5">
          <CardHeader title="Nội dung công việc" description="Tiêu đề ngắn gọn, mô tả nêu rõ phạm vi, sản phẩm bàn giao và tiêu chí nghiệm thu." />
          <Field label="Tiêu đề" placeholder="Ví dụ: Xây dựng API quản lý đơn hàng bằng NestJS" value={v.title} error={errors.title} onChange={(e) => set('title', e.target.value)} />
          <TextAreaField id="desc" label="Mô tả" rows={8} value={v.description} error={errors.description} onChange={(e) => set('description', e.target.value)} />
          <Field label="Kỹ năng" hint="Cách nhau bằng dấu phẩy, ví dụ: NestJS, PostgreSQL" value={v.skills} onChange={(e) => set('skills', e.target.value)} />
        </Card>
        <Card padding="lg" className="flex flex-col gap-5">
          <CardHeader title="Ngân sách" description="Khoảng giá giúp freelancer đề xuất sát thực tế." />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Ngân sách tối thiểu (₫)" icon={<Wallet />} inputMode="numeric" value={v.budgetMin} error={errors.budgetMin} onChange={(e) => set('budgetMin', e.target.value)} />
            <Field label="Ngân sách tối đa (₫)" icon={<Wallet />} inputMode="numeric" value={v.budgetMax} error={errors.budgetMax} onChange={(e) => set('budgetMax', e.target.value)} />
          </div>
        </Card>
      </div>
      <aside className="flex flex-col gap-4 lg:sticky lg:top-24">
        <Card>
          <h2 className="text-base font-semibold text-text-primary">{job ? 'Lưu thay đổi?' : 'Sẵn sàng đăng?'}</h2>
          <p className="mt-1 text-sm text-text-secondary">{job ? 'Nội dung mới hiện ngay cho freelancer. Báo giá đã gửi vẫn được giữ.' : 'Việc sẽ hiện ngay trong danh sách việc làm. Bạn có thể đóng việc bất cứ lúc nào.'}</p>
          {msg && <div className="mt-4"><Toast kind="danger" message={msg} /></div>}
          <Button type="submit" loading={busy} className="mt-5 w-full">{job ? 'Lưu thay đổi' : 'Đăng việc'}</Button>
        </Card>
        <div className="rounded-xl border border-border-default bg-primary-soft p-4 text-sm text-on-primary-soft">
          <p className="flex items-center gap-2 font-semibold"><Sparkles aria-hidden="true" className="size-4" />Mẹo viết mô tả tốt</p>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li>Nêu công nghệ đang dùng và môi trường triển khai.</li>
            <li>Liệt kê sản phẩm bàn giao cụ thể.</li>
            <li>Ghi tiêu chí để bạn duyệt từng milestone.</li>
          </ul>
        </div>
      </aside>
    </form>
  );
}
