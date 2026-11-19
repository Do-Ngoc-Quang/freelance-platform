'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { call } from '@/lib/client';
import { clearToken } from '@/lib/api';
import { currentRole, type Role } from '@/lib/session';

const LABEL: Record<Role, string> = { client: 'Khách hàng', freelancer: 'Freelancer', admin: 'Quản trị' };

/** Vai trò hiện tại và nút đăng xuất (thu hồi phiên phía máy chủ rồi xoá token). */
export function UserBadge() {
  const [role, setRole] = useState<Role | null>(null);
  const [unread, setUnread] = useState(0);
  useEffect(() => {
    const r = currentRole();
    setRole(r);
    if (r) call<{ unread: number }>('GET /notifications').then((d) => setUnread(d.unread)).catch(() => {});
  }, []);
  async function out() {
    try { await call('POST /auth/logout'); } catch { /* phiên có thể đã hết hạn */ }
    clearToken();
    window.location.href = '/login';
  }
  if (!role) return <Link href="/login" className="text-sm font-medium text-primary underline">Đăng nhập</Link>;
  return (
    <span className="flex shrink-0 items-center gap-3">
      <span className="hidden text-sm font-medium text-text-secondary sm:inline">{LABEL[role]}</span>
      <Link href="/notifications" className="min-h-11 content-center text-sm font-medium text-primary underline">Thông báo{unread > 0 ? ` (${unread} mới)` : ''}</Link>
      <button type="button" onClick={out} className="min-h-11 text-sm font-medium text-primary underline">Đăng xuất</button>
    </span>
  );
}
