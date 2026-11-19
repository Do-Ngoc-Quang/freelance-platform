'use client';
import { useEffect, useState } from 'react';
import { ApiError } from '@/lib/api';
import { call } from '@/lib/client';
import { Checkbox } from './Checkbox';
import { Toast } from './Toast';

interface Pref { type: string; title: string; enabled: boolean }

/** Bật/tắt thông báo trong ứng dụng theo loại (thư giao dịch không bị ảnh hưởng). */
export function NotificationPrefs() {
  const [items, setItems] = useState<Pref[]>([]);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { call<{ items: Pref[] }>('GET /notifications/preferences').then((r) => setItems(r.items)).catch(() => undefined); }, []);
  async function toggle(p: Pref) {
    setErr(null);
    try {
      await call('PUT /notifications/preferences/{type}', { params: { type: p.type }, body: { enabled: !p.enabled } });
      setItems((l) => l.map((x) => (x.type === p.type ? { ...x, enabled: !x.enabled } : x)));
    } catch (e) { setErr(e instanceof ApiError ? e.message : 'Không kết nối được máy chủ'); }
  }
  if (!items.length) return null;
  return (
    <details className="max-w-3xl rounded-xl border border-border-default bg-bg-surface p-4">
      <summary className="cursor-pointer text-sm font-semibold text-text-primary">Tùy chọn thông báo</summary>
      <p className="mt-2 text-sm text-text-secondary">Chọn loại thông báo hiện trong ứng dụng. Thư giao dịch quan trọng vẫn được gửi.</p>
      {err && <div className="mt-2"><Toast kind="danger" message={err} /></div>}
      <ul className="mt-3 flex flex-col gap-2">
        {items.map((p) => <li key={p.type}><Checkbox label={p.title} checked={p.enabled} onChange={() => toggle(p)} /></li>)}
      </ul>
    </details>
  );
}
