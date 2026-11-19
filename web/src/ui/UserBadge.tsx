'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { call } from '@/lib/client';
import { clearToken } from '@/lib/api';
import { currentRole, type Role } from '@/lib/session';
import { Bell, LogOut, UserRound } from './icons';

const LABEL: Record<Role, string> = { client: 'Khách hàng', freelancer: 'Freelancer', admin: 'Quản trị' };
const iconBtn = 'relative flex size-11 items-center justify-center rounded-lg text-text-secondary transition-colors duration-fast hover:bg-bg-subtle hover:text-text-primary';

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
  if (!role) return <Link href="/login" className="flex min-h-11 items-center rounded-lg px-3 text-sm font-medium text-primary hover:bg-primary-soft">Đăng nhập</Link>;
  return (
    <span className="flex shrink-0 items-center gap-1">
      <Link href="/notifications" className={iconBtn}>
        <Bell aria-hidden="true" className="size-5" strokeWidth={1.75} />
        <span className="sr-only">Thông báo{unread > 0 ? ` (${unread} mới)` : ''}</span>
        {unread > 0 ? (
          <span aria-hidden="true" className="absolute right-1.5 top-1.5 flex min-w-5 items-center justify-center rounded-full bg-danger px-1 text-xs font-semibold text-on-danger ring-2 ring-bg-surface">
            {unread > 9 ? '9+' : unread}
          </span>
        ) : null}
      </Link>
      <span className="mx-1 hidden h-6 w-px bg-border-default sm:block" aria-hidden="true" />
      <span className="hidden items-center gap-2 rounded-lg px-2 sm:flex">
        <span aria-hidden="true" className="flex size-8 items-center justify-center rounded-full bg-primary-soft text-on-primary-soft"><UserRound className="size-4" /></span>
        <span className="text-sm font-medium text-text-primary">{LABEL[role]}</span>
      </span>
      <button type="button" onClick={out} className={`${iconBtn} sm:w-auto sm:gap-2 sm:px-3 sm:text-sm sm:font-medium`}>
        <LogOut aria-hidden="true" className="size-5 sm:size-4" strokeWidth={1.75} />
        <span className="sr-only sm:not-sr-only">Đăng xuất</span>
      </button>
    </span>
  );
}
