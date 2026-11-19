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

/** Danh sách việc từ API, phân trang cursor ("Tải thêm"). */
export function JobsBrowser() {
  const [q, setQ] = useState('');
  const [applied, setApplied] = useState('');
  const [items, setItems] = useState<JobsPage['items']>([]);
  const [next, setNext] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async (query: string, cursor?: string) => {
    setLoading(true); setErr(null);
    try {
      const page = await call<JobsPage>('GET /jobs', { query: { q: query, limit: 10, cursor } });
      setItems((prev) => (cursor ? [...prev, ...page.items] : page.items));
      setNext(page.nextCursor);
    } catch (e) { setErr(e instanceof ApiError ? e.message : 'Không kết nối được máy chủ'); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(applied); }, [applied, load]);

  function search(e: FormEvent) { e.preventDefault(); setApplied(q.trim()); }

  return (
    <div>
      <form onSubmit={search} role="search" className="mb-6 flex items-end gap-2">
        <div className="flex-1"><Field label="Tìm theo tên hoặc mô tả" name="q" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <Button type="submit">Tìm</Button>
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
      {next && !loading && <div className="mt-6"><Button variant="secondary" onClick={() => load(applied, next)}>Tải thêm</Button></div>}
    </div>
  );
}
