'use client';
import { useEffect, useState } from 'react';
import { ApiError } from '@/lib/api';
import { call } from '@/lib/client';
import { currentRole } from '@/lib/session';
import { Button } from './Button';

/** Nút lưu/bỏ lưu việc hoặc freelancer (yêu thích); chỉ hiện khi đã đăng nhập. */
export function SaveButton({ kind, id }: { kind: 'job' | 'freelancer'; id: string }) {
  const [saved, setSaved] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (!currentRole()) return;
    call<{ items: { id: string }[] }>('GET /saved', { query: { kind } })
      .then((r) => setSaved(r.items.some((i) => i.id === id))).catch(() => setSaved(null));
  }, [kind, id]);
  if (saved === null) return null;
  async function toggle() {
    setBusy(true); setErr(null);
    try {
      await call(saved ? 'DELETE /saved/{kind}/{id}' : 'PUT /saved/{kind}/{id}', { params: { kind, id } });
      setSaved(!saved);
    } catch (e) { setErr(e instanceof ApiError ? e.message : 'Không kết nối được máy chủ'); } finally { setBusy(false); }
  }
  return (
    <span className="inline-flex flex-col">
      <Button variant="secondary" size="sm" loading={busy} aria-pressed={saved} onClick={toggle}>{saved ? 'Đã lưu · Bỏ lưu' : 'Lưu lại'}</Button>
      {err && <span role="alert" className="mt-1 text-xs text-danger">{err}</span>}
    </span>
  );
}
