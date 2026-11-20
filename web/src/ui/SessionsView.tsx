'use client';
import { useCallback, useEffect, useState } from 'react';
import { ApiError } from '@/lib/api';
import { call } from '@/lib/client';
import { formatDate } from '@/lib/format';
import { Button } from './Button';
import { Card, CardHeader } from './Card';
import { Monitor } from './icons';
import { Toast } from './Toast';

interface Session { id: string; created_at: string; expires_at: string; current: boolean }

/** Phiên đăng nhập còn hiệu lực; thu hồi phiên lạ mà không cần đăng xuất tất cả. */
export function SessionsView() {
  const [items, setItems] = useState<Session[] | null>(null);
  const [msg, setMsg] = useState<{ kind: 'success' | 'danger'; text: string } | null>(null);
  const load = useCallback(() => { call<{ items: Session[] }>('GET /me/sessions').then((r) => setItems(r.items)).catch((e) => setMsg({ kind: 'danger', text: e instanceof ApiError ? e.message : 'Không kết nối được máy chủ' })); }, []);
  useEffect(() => { load(); }, [load]);
  async function revoke(id: string) {
    try { await call('DELETE /me/sessions/{id}', { params: { id } }); setMsg({ kind: 'success', text: 'Đã thu hồi phiên đăng nhập.' }); load(); }
    catch (e) { setMsg({ kind: 'danger', text: e instanceof ApiError ? e.message : 'Không kết nối được máy chủ' }); }
  }
  return (
    <Card padding="lg">
      <CardHeader title="Phiên đăng nhập" description="Thu hồi các phiên bạn không nhận ra. Phiên hiện tại được đánh dấu." />
      {msg && <Toast kind={msg.kind} message={msg.text} />}
      <ul className="mt-3 flex flex-col divide-y divide-border-default">
        {(items ?? []).map((s) => (
          <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
            <span className="inline-flex items-center gap-2 text-text-primary"><Monitor aria-hidden="true" className="size-4" />
              Đăng nhập {formatDate(s.created_at)} · hết hạn {formatDate(s.expires_at)}{s.current ? ' · phiên hiện tại' : ''}</span>
            {!s.current && <Button variant="secondary" onClick={() => revoke(s.id)}>Thu hồi</Button>}
          </li>
        ))}
      </ul>
    </Card>
  );
}
