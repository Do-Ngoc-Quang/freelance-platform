'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ApiError } from '@/lib/api';
import { call } from '@/lib/client';
import { Button } from './Button';
import { Card } from './Card';
import { EmptyState } from './EmptyState';
import { Skeleton } from './Skeleton';
import { Toast } from './Toast';

interface Saved { kind: 'job' | 'freelancer'; id: string; title: string; headline?: string | null; job_status?: string | null }

/** Danh sách việc và freelancer đã lưu của người dùng hiện tại. */
export function SavedView() {
  const [items, setItems] = useState<Saved[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const fail = (e: unknown) => setErr(e instanceof ApiError ? e.message : 'Không kết nối được máy chủ');
  const load = useCallback(() => call<{ items: Saved[] }>('GET /saved').then((r) => setItems(r.items)).catch(fail), []);
  useEffect(() => { load(); }, [load]);
  async function remove(s: Saved) { try { await call('DELETE /saved/{kind}/{id}', { params: { kind: s.kind, id: s.id } }); await load(); } catch (e) { fail(e); } }
  if (err) return <Toast kind="danger" message={err} />;
  if (!items) return <Skeleton className="h-32 w-full" />;
  if (!items.length) return <EmptyState title="Chưa lưu mục nào" description="Bấm “Lưu lại” ở trang việc hoặc hồ sơ freelancer để xem lại sau." />;
  const groups: [string, Saved[]][] = [['Việc đã lưu', items.filter((i) => i.kind === 'job')], ['Freelancer đã lưu', items.filter((i) => i.kind === 'freelancer')]];
  return (
    <div className="flex max-w-3xl flex-col gap-6">
      {groups.filter(([, l]) => l.length).map(([title, list]) => (
        <section key={title} aria-label={title}>
          <h2 className="mb-2 text-base font-semibold text-text-primary">{title} ({list.length})</h2>
          <Card padding="none"><ul className="divide-y divide-border-default">
            {list.map((s) => (
              <li key={`${s.kind}-${s.id}`} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                <span className="min-w-0">
                  <Link href={s.kind === 'job' ? `/jobs/${s.id}` : `/freelancers/${s.id}`} className="font-medium text-text-primary hover:text-primary hover:underline">{s.title}</Link>
                  {s.headline && <span className="block text-sm text-text-secondary">{s.headline}</span>}
                  {s.kind === 'job' && s.job_status && s.job_status !== 'open' && <span className="block text-sm text-text-secondary">Việc không còn mở</span>}
                </span>
                <Button variant="ghost" size="sm" onClick={() => remove(s)} aria-label={`Bỏ lưu ${s.title}`}>Bỏ lưu</Button>
              </li>
            ))}
          </ul></Card>
        </section>
      ))}
    </div>
  );
}
