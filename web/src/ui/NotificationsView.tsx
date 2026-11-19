'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ApiError } from '@/lib/api';
import { call } from '@/lib/client';
import { formatDate } from '@/lib/format';
import { currentRole } from '@/lib/session';
import type { NotificationItem } from '@/lib/types';
import { Button } from './Button';
import { Card } from './Card';
import { EmptyState } from './EmptyState';
import { Skeleton } from './Skeleton';
import { Toast } from './Toast';

/** Thông báo trong ứng dụng; bấm vào để mở và đánh dấu đã đọc. */
export function NotificationsView() {
  const [data, setData] = useState<{ unread: number; items: NotificationItem[] } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const fail = (e: unknown) => setErr(e instanceof ApiError ? e.message : 'Không kết nối được máy chủ');
  const load = useCallback(() => call<{ unread: number; items: NotificationItem[] }>('GET /notifications').then(setData).catch(fail), []);
  useEffect(() => {
    if (!currentRole()) { setErr('Bạn cần đăng nhập để xem thông báo.'); return; }
    load();
  }, [load]);

  async function readAll() { try { await call('POST /notifications/read-all'); await load(); } catch (e) { fail(e); } }
  async function open(n: NotificationItem) {
    try { if (!n.read_at) await call('POST /notifications/{id}/read', { params: { id: String(n.id) } }); } catch { /* vẫn cho mở liên kết */ }
    if (n.link) window.location.assign(n.link); else await load();
  }

  if (err) return <div className="flex flex-col gap-3"><Toast kind="danger" message={err} /><Link href="/login" className="text-primary underline">Đăng nhập</Link></div>;
  if (!data) return <Skeleton className="h-32 w-full" />;
  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-text-secondary">{data.unread} chưa đọc</p>
        {data.unread > 0 && <Button variant="secondary" onClick={readAll}>Đánh dấu tất cả đã đọc</Button>}
      </div>
      {data.items.length === 0 ? <EmptyState title="Chưa có thông báo" description="Thông báo về proposal, hợp đồng, milestone, tranh chấp và tin nhắn sẽ hiện ở đây." /> : (
        <ul className="flex flex-col gap-2">
          {data.items.map((n) => (
            <li key={n.id}><Card className={n.read_at ? '' : 'border-primary'}>
              <button type="button" onClick={() => open(n)} className="flex min-h-11 w-full flex-col items-start text-left">
                <span className={`text-text-primary ${n.read_at ? '' : 'font-semibold'}`}>{n.read_at ? '' : <span className="sr-only">Chưa đọc: </span>}{n.title}</span>
                <span className="text-sm text-text-secondary">{formatDate(n.created_at)}</span>
              </button>
            </Card></li>
          ))}
        </ul>
      )}
    </div>
  );
}
