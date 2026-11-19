'use client';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { ApiError } from '@/lib/api';
import { call } from '@/lib/client';
import { AVAILABILITY } from '@/lib/profile';
import type { FreelancerPage, FreelancerRow } from '@/lib/types';
import { Avatar } from './Avatar';
import { Button } from './Button';
import { Card } from './Card';
import { EmptyState } from './EmptyState';
import { Field, SelectField } from './Field';
import { Search, Users } from './icons';
import { MoneyAmount } from './MoneyAmount';
import { RatingStars } from './RatingStars';
import { Skeleton } from './Skeleton';
import { TagList } from './Tag';
import { Toast } from './Toast';

const dot: Record<string, string> = { available: 'bg-success', busy: 'bg-on-warning-soft', away: 'bg-border-control' };

/** Danh bạ freelancer: lọc theo từ khoá, kỹ năng và giá giờ tối đa. */
export function FreelancersBrowser() {
  const [f, setF] = useState({ q: '', skill: '', maxRate: '', sort: 'rating', availability: '' });
  const [applied, setApplied] = useState(f);
  const [items, setItems] = useState<FreelancerRow[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async (a: typeof f, cursor?: string) => {
    setLoading(true); setErr(null);
    try {
      const maxRate = a.maxRate.trim() ? String(Number(a.maxRate.replace(/[.,\s]/g, ''))) : undefined;
      const r = await call<FreelancerPage>('GET /freelancers', { query: { q: a.q.trim(), skill: a.skill.trim(), maxRate, sort: a.sort, availability: a.availability || undefined, cursor, limit: 20 } });
      setItems((cur) => (cursor ? [...cur, ...r.items] : r.items)); setNext(r.nextCursor);
    } catch (e) { setErr(e instanceof ApiError ? e.message : 'Không kết nối được máy chủ'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { load(applied); }, [applied, load]);

  function search(e: FormEvent) { e.preventDefault(); setApplied({ ...f }); }

  return (
    <div>
      <form onSubmit={search} role="search" className="mb-6 grid gap-3 rounded-xl border border-border-default bg-bg-surface p-4 shadow-sm sm:grid-cols-2 sm:items-end lg:grid-cols-[2fr_1fr_1fr_1fr_1fr_auto]">
        <Field label="Tìm theo tên hoặc tiêu đề" name="q" icon={<Search />} value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} />
        <Field label="Kỹ năng" name="skill" placeholder="React, NestJS…" value={f.skill} onChange={(e) => setF({ ...f, skill: e.target.value })} />
        <Field label="Giá giờ tối đa (₫)" name="maxRate" inputMode="numeric" value={f.maxRate} onChange={(e) => setF({ ...f, maxRate: e.target.value })} />
        <SelectField id="fr-availability" label="Tình trạng" value={f.availability} onChange={(e) => setF({ ...f, availability: e.target.value })}>
          <option value="">Tất cả</option>
          {Object.entries(AVAILABILITY).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </SelectField>
        <SelectField id="fr-sort" label="Sắp xếp" value={f.sort} onChange={(e) => setF({ ...f, sort: e.target.value })}>
          <option value="rating">Đánh giá cao nhất</option>
          <option value="rate_asc">Giá giờ thấp nhất</option>
          <option value="newest">Mới tham gia</option>
        </SelectField>
        <Button type="submit"><Search aria-hidden="true" />Tìm</Button>
      </form>
      {err && <div className="mb-4"><Toast kind="danger" message={err} /></div>}
      {!loading && !err && items.length === 0 ? (
        <EmptyState icon={<Users />} title="Không tìm thấy freelancer phù hợp" description="Thử từ khoá hoặc kỹ năng khác." />
      ) : (
        <ul className="grid gap-4 md:grid-cols-2" aria-busy={loading}>
          {items.map((p) => (
            <li key={p.id}>
              <Card interactive className="group flex h-full flex-col gap-4">
                <div className="flex items-start gap-4">
                  <Avatar name={p.full_name} size="lg" />
                  <div className="min-w-0 flex-1">
                    <Link href={`/freelancers/${p.id}`} className="text-lg font-semibold text-text-primary after:absolute after:inset-0 after:rounded-xl group-hover:text-primary">{p.full_name}</Link>
                    <p className="text-sm text-text-secondary">{p.headline || 'Chưa có tiêu đề hồ sơ'}</p>
                    <div className="mt-2"><RatingStars value={p.rating_avg} count={p.rating_count} /></div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-default pt-4 text-sm">
                  <span className="inline-flex items-center gap-2 text-text-secondary">
                    <span aria-hidden="true" className={`size-2 rounded-full ${dot[p.availability] ?? 'bg-border-control'}`} />
                    {AVAILABILITY[p.availability] ?? p.availability}
                  </span>
                  {p.hourly_rate != null && <span className="font-semibold text-text-primary"><MoneyAmount amount={Number(p.hourly_rate)} /><span className="font-normal text-text-secondary">/giờ</span></span>}
                </div>
                <TagList items={p.skills} />
              </Card>
            </li>
          ))}
          {loading && [0, 1].map((i) => <li key={i}><Skeleton className="h-44 w-full" /></li>)}
        </ul>
      )}
      {next && !loading && <div className="mt-6 flex justify-center"><Button variant="secondary" onClick={() => load(applied, next)}>Xem thêm freelancer</Button></div>}
    </div>
  );
}
