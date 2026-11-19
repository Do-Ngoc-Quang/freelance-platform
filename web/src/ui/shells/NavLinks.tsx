'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { currentRole, type Role } from '@/lib/session';
import {
  Bell, Briefcase, Database, FileText, Flag, Gavel, KeyRound, LayoutDashboard, Plus, UserRound, Users, type LucideIcon,
} from '../icons';
import type { NavIcon, NavItem } from './types';

const ICONS: Record<NavIcon, LucideIcon> = {
  dashboard: LayoutDashboard, jobs: Briefcase, post: Plus, proposals: FileText, notifications: Bell,
  profile: UserRound, freelancers: Users, password: KeyRound, data: Database, disputes: Gavel, reports: Flag,
};

interface Props {
  items: NavItem[]; current?: string; label: string; className?: string; max?: number;
  /** column = thanh bên; row = thanh trên; bottom = thanh dưới trên điện thoại. */
  orientation: 'row' | 'column' | 'bottom';
}

export function NavLinks({ items, current, orientation, label, className = '', max }: Props) {
  const [role, setRole] = useState<Role | null>(null);
  useEffect(() => setRole(currentRole()), []);
  // Mục có `roles` chỉ hiện khi biết vai trò khớp (trước khi nạp xong thì ẩn để không nháy).
  const visible = items.filter((it) => !it.roles || (role !== null && it.roles.includes(role))).slice(0, max ?? items.length);

  if (orientation === 'bottom') {
    return (
      <nav aria-label={label} className={className}>
        <ul className="flex items-stretch justify-around">
          {visible.map((it) => {
            const active = it.href === current;
            const Icon = it.icon ? ICONS[it.icon] : null;
            return (
              <li key={it.href} className="min-w-0 flex-1">
                <Link
                  href={it.href}
                  aria-current={active ? 'page' : undefined}
                  className={`flex min-h-14 flex-col items-center justify-center gap-1 rounded-lg px-1 text-xs font-medium transition-colors duration-fast ${
                    active ? 'text-primary' : 'text-text-secondary hover:text-text-primary'
                  }`}
                >
                  {Icon ? (
                    <span className={`flex h-7 w-12 items-center justify-center rounded-full ${active ? 'bg-primary-soft' : ''}`}>
                      <Icon aria-hidden="true" className="size-5" strokeWidth={active ? 2.25 : 1.75} />
                    </span>
                  ) : null}
                  <span className="max-w-full truncate">{it.short ?? it.label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    );
  }

  if (orientation === 'row') {
    return (
      <nav aria-label={label} className={className}>
        <ul className="flex flex-row items-center gap-1">
          {visible.map((it) => {
            const active = it.href === current;
            return (
              <li key={it.href}>
                <Link
                  href={it.href}
                  aria-current={active ? 'page' : undefined}
                  className={`flex min-h-11 items-center rounded-lg px-3 text-sm font-medium transition-colors duration-fast ${
                    active ? 'bg-primary-soft text-on-primary-soft' : 'text-text-secondary hover:bg-bg-subtle hover:text-text-primary'
                  }`}
                >
                  {it.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    );
  }

  // Thanh bên: gom theo nhóm, giữ thứ tự xuất hiện.
  const groups: Array<{ name?: string; items: NavItem[] }> = [];
  for (const it of visible) {
    const last = groups[groups.length - 1];
    if (last && last.name === it.group) last.items.push(it);
    else groups.push({ name: it.group, items: [it] });
  }
  return (
    <nav aria-label={label} className={`flex flex-col gap-5 ${className}`}>
      {groups.map((g, gi) => (
        <div key={g.name ?? `g${gi}`} className="flex flex-col gap-1">
          {g.name ? <p className="px-3 pb-1 text-xs font-semibold uppercase tracking-wide text-text-placeholder">{g.name}</p> : null}
          <ul className="flex flex-col gap-0.5">
            {g.items.map((it) => {
              const active = it.href === current;
              const Icon = it.icon ? ICONS[it.icon] : null;
              return (
                <li key={it.href}>
                  <Link
                    href={it.href}
                    aria-current={active ? 'page' : undefined}
                    className={`group flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors duration-fast ${
                      active ? 'bg-primary-soft text-on-primary-soft' : 'text-text-secondary hover:bg-bg-subtle hover:text-text-primary'
                    }`}
                  >
                    {Icon ? <Icon aria-hidden="true" className={`size-5 shrink-0 ${active ? 'text-primary' : 'text-text-placeholder group-hover:text-text-primary'}`} strokeWidth={1.75} /> : null}
                    <span className="truncate">{it.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}
