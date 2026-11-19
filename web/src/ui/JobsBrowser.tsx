'use client';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ApiError } from '@/lib/api';
import { call } from '@/lib/client';
import { toCard, type JobsPage } from '@/lib/jobs';
import { Button } from './Button';
import { EmptyState } from './EmptyState';
import { Field, SelectField } from './Field';
import { JobCard } from './JobCard';
import { Skeleton } from './Skeleton';
import { Toast } from './Toast';
import { Search, SlidersHorizontal } from './icons';

const FORM = 'job-search';
const moneyParam = (s: string) => { const n = Number(s.replace(/[.,\s]/g, '')); return s.trim() && Number.isInteger(n) && n >= 0 ? String(n) : undefined; };

/** Danh sách việc từ API: lọc theo từ khoá, kỹ năng, ngân sách; phân trang cursor ("Tải thêm"). */
export function JobsBrowser() {
  const [f, setF] = useState({ q: '', skill: '', budgetMin: '', budgetMax: '', sort: '' });
  const [applied, setApplied] = useState<typeof f | null>(null);
  const [items, setItems] = useState<JobsPage['items']>([]);
  const [next, setNext] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async (a: typeof f, cursor?: string) => {
    setLoading(true); setErr(null);
    try {
      const page = await call<JobsPage>('GET /jobs', { query: { q: a.q.trim(), skills: a.skill.trim(), sort: a.sort || undefined, budgetMin: moneyParam(a.budgetMin), budgetMax: moneyParam(a.budgetMax), limit: 10, cursor } });
      setItems((prev) => (cursor ? [...prev, ...page.items] : page.items));
      setNext(page.nextCursor);
    } catch (e) { setErr(e instanceof ApiError ? e.message : 'Không kết nối được máy chủ'); }
    finally { setLoading(false); }
  }, []);

  // Lần đầu: đọc bộ lọc từ địa chỉ (ví dụ ô tìm kiếm trên thanh trên gửi ?q=...).
  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    const init = { q: p.get('q') ?? '', skill: p.get('skills') ?? p.get('skill') ?? '', budgetMin: p.get('budgetMin') ?? '', budgetMax: p.get('budgetMax') ?? '', sort: p.get('sort') ?? '' };
    setF(init); setApplied(init);
  }, []);
  useEffect(() => { if (applied) load(applied); }, [applied, load]);

  function search(e: FormEvent) { e.preventDefault(); setApplied({ ...f }); }

  function clear() { const e = { q: '', skill: '', budgetMin: '', budgetMax: '', sort: '' }; setF(e); setApplied(e); }
  const filtered = !!applied && Object.values(applied).some((v) => v.trim());

  return (
    <div className="grid gap-6 lg:grid-cols-[17rem_1fr]">
      {/* Ô lọc ở thanh bên gắn vào cùng biểu mẫu qua thuộc tính form=, để vùng kết quả không nằm trong landmark tìm kiếm. */}
      <form id={FORM} onSubmit={search} role="search" className="flex flex-col gap-4 lg:col-span-2 sm:flex-row sm:items-end">
        <div className="flex-1"><Field label="Tìm theo tên hoặc mô tả" name="q" icon={<Search />} placeholder="Ví dụ: API, landing page, ứng dụng di động…" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} /></div>
        <Button type="submit" className="sm:w-32"><Search aria-hidden="true" />Tìm</Button>
      </form>
      <aside aria-label="Bộ lọc" className="flex h-fit flex-col gap-4 rounded-xl border border-border-default bg-bg-surface p-5 shadow-sm lg:sticky lg:top-24">
        <p className="flex items-center gap-2 text-sm font-semibold text-text-primary"><SlidersHorizontal aria-hidden="true" className="size-4" />Bộ lọc</p>
        <Field label="Kỹ năng (nhiều kỹ năng cách nhau bằng dấu phẩy)" form={FORM} name="skill" placeholder="React, NestJS…" value={f.skill} onChange={(e) => setF({ ...f, skill: e.target.value })} />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-1">
          <Field label="Ngân sách từ (₫)" form={FORM} name="budgetMin" inputMode="numeric" placeholder="0" value={f.budgetMin} onChange={(e) => setF({ ...f, budgetMin: e.target.value })} />
          <Field label="Ngân sách đến (₫)" form={FORM} name="budgetMax" inputMode="numeric" placeholder="Không giới hạn" value={f.budgetMax} onChange={(e) => setF({ ...f, budgetMax: e.target.value })} />
        </div>
        <SelectField label="Sắp xếp" form={FORM} name="sort" value={f.sort} onChange={(e) => setF({ ...f, sort: e.target.value })}>
          <option value="">Mới nhất</option>
          <option value="budget_desc">Ngân sách cao nhất</option>
          <option value="budget_asc">Ngân sách thấp nhất</option>
        </SelectField>
        <div className="flex flex-col gap-2">
          <Button type="submit" form={FORM} variant="soft">Áp dụng bộ lọc</Button>
          {filtered && <Button variant="ghost" onClick={clear}>Xoá bộ lọc</Button>}
        </div>
      </aside>
      <section aria-label="Kết quả" className="min-w-0">
        {err && <div className="mb-4"><Toast kind="danger" message={err} /></div>}
        {!loading && !err && items.length === 0 ? (
          <EmptyState icon={<Search />} title="Không tìm thấy việc phù hợp" description="Thử từ khoá khác hoặc xoá bộ lọc." />
        ) : (
          <div className="flex flex-col gap-4" aria-busy={loading}>
            {items.map((j) => <JobCard key={j.id} job={toCard(j)} />)}
            {loading && [0, 1].map((i) => <Skeleton key={i} className="h-36 w-full" />)}
          </div>
        )}
        {next && !loading && applied && <div className="mt-6 flex justify-center"><Button variant="secondary" onClick={() => load(applied, next)}>Tải thêm</Button></div>}
      </section>
    </div>
  );
}
