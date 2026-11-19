'use client';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ApiError } from '@/lib/api';
import { call } from '@/lib/client';
import { toCard, type JobsPage } from '@/lib/jobs';
import { Button } from './Button';
import { EmptyState } from './EmptyState';
import { Field } from './Field';
import { JobCard } from './JobCard';
import { Skeleton } from './Skeleton';
import { Toast } from './Toast';

const moneyParam = (s: string) => { const n = Number(s.replace(/[.,\s]/g, '')); return s.trim() && Number.isInteger(n) && n >= 0 ? String(n) : undefined; };

/** Danh sách việc từ API: lọc theo từ khoá, kỹ năng, ngân sách; phân trang cursor ("Tải thêm"). */
export function JobsBrowser() {
  const [f, setF] = useState({ q: '', skill: '', budgetMin: '', budgetMax: '' });
  const [applied, setApplied] = useState<typeof f | null>(null);
  const [items, setItems] = useState<JobsPage['items']>([]);
  const [next, setNext] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async (a: typeof f, cursor?: string) => {
    setLoading(true); setErr(null);
    try {
      const page = await call<JobsPage>('GET /jobs', { query: { q: a.q.trim(), skill: a.skill.trim(), budgetMin: moneyParam(a.budgetMin), budgetMax: moneyParam(a.budgetMax), limit: 10, cursor } });
      setItems((prev) => (cursor ? [...prev, ...page.items] : page.items));
      setNext(page.nextCursor);
    } catch (e) { setErr(e instanceof ApiError ? e.message : 'Không kết nối được máy chủ'); }
    finally { setLoading(false); }
  }, []);

  // Lần đầu: đọc bộ lọc từ địa chỉ (ví dụ ô tìm kiếm trên thanh trên gửi ?q=...).
  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    const init = { q: p.get('q') ?? '', skill: p.get('skill') ?? '', budgetMin: p.get('budgetMin') ?? '', budgetMax: p.get('budgetMax') ?? '' };
    setF(init); setApplied(init);
  }, []);
  useEffect(() => { if (applied) load(applied); }, [applied, load]);

  function search(e: FormEvent) { e.preventDefault(); setApplied({ ...f }); }

  return (
    <div>
      <form onSubmit={search} role="search" className="mb-6 flex flex-col gap-3">
        <div className="flex items-end gap-2">
          <div className="flex-1"><Field label="Tìm theo tên hoặc mô tả" name="q" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} /></div>
          <Button type="submit">Tìm</Button>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Kỹ năng" name="skill" value={f.skill} onChange={(e) => setF({ ...f, skill: e.target.value })} />
          <Field label="Ngân sách từ (₫)" name="budgetMin" inputMode="numeric" value={f.budgetMin} onChange={(e) => setF({ ...f, budgetMin: e.target.value })} />
          <Field label="Ngân sách đến (₫)" name="budgetMax" inputMode="numeric" value={f.budgetMax} onChange={(e) => setF({ ...f, budgetMax: e.target.value })} />
        </div>
      </form>
      {err && <div className="mb-4"><Toast kind="danger" message={err} /></div>}
      {!loading && !err && items.length === 0 ? (
        <EmptyState title="Không tìm thấy việc phù hợp" description="Thử từ khoá khác hoặc xoá bộ lọc." />
      ) : (
        <div className="flex flex-col gap-4" aria-busy={loading}>
          {items.map((j) => <JobCard key={j.id} job={toCard(j)} />)}
          {loading && [0, 1].map((i) => <Skeleton key={i} className="h-28 w-full" />)}
        </div>
      )}
      {next && !loading && applied && <div className="mt-6"><Button variant="secondary" onClick={() => load(applied, next)}>Tải thêm</Button></div>}
    </div>
  );
}
