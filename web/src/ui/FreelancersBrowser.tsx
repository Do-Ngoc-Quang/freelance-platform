'use client';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { ApiError } from '@/lib/api';
import { call } from '@/lib/client';
import { AVAILABILITY, ratingText } from '@/lib/profile';
import type { FreelancerRow } from '@/lib/types';
import { Button } from './Button';
import { Card } from './Card';
import { EmptyState } from './EmptyState';
import { Field } from './Field';
import { MoneyAmount } from './MoneyAmount';
import { Skeleton } from './Skeleton';
import { Toast } from './Toast';

/** Danh bạ freelancer: lọc theo từ khoá, kỹ năng và giá giờ tối đa. */
export function FreelancersBrowser() {
  const [f, setF] = useState({ q: '', skill: '', maxRate: '' });
  const [applied, setApplied] = useState(f);
  const [items, setItems] = useState<FreelancerRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async (a: typeof f) => {
    setLoading(true); setErr(null);
    try {
      const maxRate = a.maxRate.trim() ? String(Number(a.maxRate.replace(/[.,\s]/g, ''))) : undefined;
      setItems(await call<FreelancerRow[]>('GET /freelancers', { query: { q: a.q.trim(), skill: a.skill.trim(), maxRate, limit: 50 } }));
    } catch (e) { setErr(e instanceof ApiError ? e.message : 'Không kết nối được máy chủ'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { load(applied); }, [applied, load]);

  function search(e: FormEvent) { e.preventDefault(); setApplied({ ...f }); }

  return (
    <div>
      <form onSubmit={search} role="search" className="mb-6 grid gap-3 sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-end">
        <Field label="Tìm theo tên hoặc tiêu đề" name="q" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} />
        <Field label="Kỹ năng" name="skill" value={f.skill} onChange={(e) => setF({ ...f, skill: e.target.value })} />
        <Field label="Giá giờ tối đa (₫)" name="maxRate" inputMode="numeric" value={f.maxRate} onChange={(e) => setF({ ...f, maxRate: e.target.value })} />
        <Button type="submit">Tìm</Button>
      </form>
      {err && <div className="mb-4"><Toast kind="danger" message={err} /></div>}
      {!loading && !err && items.length === 0 ? (
        <EmptyState title="Không tìm thấy freelancer phù hợp" description="Thử từ khoá hoặc kỹ năng khác." />
      ) : (
        <ul className="flex flex-col gap-3" aria-busy={loading}>
          {items.map((p) => (
            <li key={p.id}><Card>
              <Link href={`/freelancers/${p.id}`} className="text-lg font-semibold text-primary underline">{p.full_name}</Link>
              <p className="text-text-primary">{p.headline || 'Chưa có tiêu đề hồ sơ'}</p>
              <p className="mt-1 flex flex-wrap gap-x-4 text-sm text-text-secondary">
                <span>{AVAILABILITY[p.availability] ?? p.availability}</span>
                {p.hourly_rate != null && <span><MoneyAmount amount={Number(p.hourly_rate)} />/giờ</span>}
                <span>Đánh giá: {p.rating_count > 0 ? ratingText(p.rating_avg) : 'chưa có'}</span>
              </p>
              {p.skills.length > 0 && <p className="mt-1 text-sm text-text-secondary">Kỹ năng: {p.skills.join(', ')}</p>}
            </Card></li>
          ))}
          {loading && [0, 1].map((i) => <Skeleton key={i} className="h-24 w-full" />)}
        </ul>
      )}
    </div>
  );
}
