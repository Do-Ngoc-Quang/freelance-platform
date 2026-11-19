import Link from 'next/link';
import type { ReactNode } from 'react';
import { NavLinks } from './NavLinks';
import { SkipLink } from './SkipLink';
import type { NavItem } from './types';

interface Props {
  children: ReactNode;
  nav: NavItem[];
  current?: string;
  /** Tên hiển thị của tài khoản trên thanh trên. */
  userLabel: ReactNode;
  /** Dải cảnh báo hệ thống (dùng cho AdminShell). */
  banner?: ReactNode;
  /** compact = mật độ cao hơn cho quản trị. */
  density?: 'comfortable' | 'compact';
}

/** Khung ứng dụng: thanh bên (≥1024px), thanh dưới (điện thoại, tối đa 5 mục). */
export function AppShell({ children, nav, current, userLabel, banner, density = 'comfortable' }: Props) {
  const pad = density === 'compact' ? 'p-3' : 'p-4 sm:p-6';
  return (
    <div className="flex min-h-screen">
      <SkipLink />
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col gap-4 border-r border-border-default bg-bg-surface p-4 lg:flex">
        <Link href="/" className="text-lg font-semibold text-text-primary">Freelance IT VN</Link>
        <NavLinks items={nav} current={current} orientation="column" label="Điều hướng chính" />
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        {banner ? <div role="status" className="border-b border-border-default bg-warning-soft px-4 py-2 text-sm text-on-warning-soft">{banner}</div> : null}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-4 border-b border-border-default bg-bg-surface px-4">
          <form action="/jobs" method="get" role="search" className="min-w-0 flex-1">
            <label>
              <span className="sr-only">Tìm việc</span>
              <input
                type="search"
                name="q"
                placeholder="Tìm việc…"
                className="h-10 w-full max-w-md rounded-md border border-border-control bg-bg-surface px-3 text-sm text-text-primary placeholder:text-text-placeholder"
              />
            </label>
          </form>
          <span className="shrink-0 text-sm font-medium text-text-secondary">{userLabel}</span>
        </header>
        <main id="main" className={`mx-auto w-full max-w-6xl flex-1 pb-24 lg:pb-6 ${pad}`}>{children}</main>
      </div>
      <NavLinks
        items={nav}
        max={5}
        current={current}
        orientation="row"
        label="Điều hướng chính (điện thoại)"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-border-default bg-bg-surface px-2 py-1 lg:hidden [&_ul]:justify-around"
      />
    </div>
  );
}
