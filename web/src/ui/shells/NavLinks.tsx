'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { currentRole, type Role } from '@/lib/session';
import type { NavItem } from './types';

interface Props { items: NavItem[]; current?: string; orientation: 'row' | 'column'; label: string; className?: string; max?: number }

export function NavLinks({ items, current, orientation, label, className = '', max }: Props) {
  const [role, setRole] = useState<Role | null>(null);
  useEffect(() => setRole(currentRole()), []);
  // Mục có `roles` chỉ hiện khi biết vai trò khớp (trước khi nạp xong thì ẩn để không nháy).
  const visible = items.filter((it) => !it.roles || (role !== null && it.roles.includes(role))).slice(0, max ?? items.length);
  const dir = orientation === 'row' ? 'flex-row items-center gap-1' : 'flex-col gap-1';
  return (
    <nav aria-label={label} className={className}>
      <ul className={`flex ${dir}`}>
        {visible.map((it) => {
          const active = it.href === current;
          return (
            <li key={it.href}>
              <Link
                href={it.href}
                aria-current={active ? 'page' : undefined}
                className={`flex min-h-11 items-center rounded-md px-3 text-sm font-medium transition-colors duration-fast ${
                  active ? 'bg-bg-subtle text-primary' : 'text-text-secondary hover:bg-bg-subtle hover:text-text-primary'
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
