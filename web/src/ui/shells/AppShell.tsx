import Link from 'next/link';
import type { ReactNode } from 'react';
import { Logo } from '../Logo';
import { ThemeToggle } from '../ThemeToggle';
import { Search, ShieldAlert, ShieldCheck } from '../icons';
import { NavLinks } from './NavLinks';
import { SkipLink } from './SkipLink';
import type { NavItem } from './types';

interface Props {
  children: ReactNode;
  nav: NavItem[];
  current?: string;
  /** Khu vực tài khoản trên thanh trên (UserBadge). */
  userLabel: ReactNode;
  /** Dải cảnh báo hệ thống (dùng cho AdminShell). */
  banner?: ReactNode;
  /** compact = mật độ cao hơn cho quản trị. */
  density?: 'comfortable' | 'compact';
}

/** Khung ứng dụng: thanh bên (≥1024px), thanh dưới (điện thoại, tối đa 5 mục). */
export function AppShell({ children, nav, current, userLabel, banner, density = 'comfortable' }: Props) {
  const pad = density === 'compact' ? 'px-4 py-4 sm:px-6' : 'px-4 py-6 sm:px-8 sm:py-8';
  return (
    <div className="flex min-h-screen">
      <SkipLink />
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-border-default bg-bg-surface lg:flex">
        <div className="flex h-16 items-center px-5"><Logo /></div>
        <div className="flex-1 overflow-y-auto px-3 py-4">
          <NavLinks items={nav} current={current} orientation="column" label="Điều hướng chính" />
        </div>
        <div className="m-3 rounded-xl border border-border-default bg-bg-subtle p-4">
          <p className="flex items-center gap-2 text-sm font-semibold text-text-primary">
            <ShieldCheck aria-hidden="true" className="size-4 text-accent" />Thanh toán theo milestone
          </p>
          <p className="mt-1 text-xs text-text-secondary">Tiền chỉ chuyển cho freelancer khi bạn duyệt từng mốc.</p>
          <Link href="/terms" className="mt-2 inline-flex min-h-8 items-center text-xs font-medium text-primary hover:underline">Điều khoản sử dụng</Link>
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        {banner ? (
          <div role="status" className="flex items-center gap-2 border-b border-border-default bg-warning-soft px-4 py-2 text-sm font-medium text-on-warning-soft">
            <ShieldAlert aria-hidden="true" className="size-4 shrink-0" />{banner}
          </div>
        ) : null}
        <header className="sticky top-0 z-30 border-b border-border-default bg-bg-surface/85 backdrop-blur-md">
          <div className="flex h-16 items-center gap-3 px-4 sm:px-8">
            <div className="lg:hidden"><Logo /></div>
            <form action="/jobs" method="get" role="search" className="hidden min-w-0 flex-1 sm:block">
              <label className="relative block max-w-md">
                <span className="sr-only">Tìm việc</span>
                <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-text-placeholder" />
                <input
                  type="search"
                  name="q"
                  placeholder="Tìm việc theo tên, kỹ năng…"
                  className="h-10 w-full rounded-lg border border-border-default bg-bg-subtle pl-9 pr-3 text-sm text-text-primary transition-colors duration-fast placeholder:text-text-placeholder hover:border-border-control focus:border-primary focus:bg-bg-surface"
                />
              </label>
            </form>
            <div className="ml-auto flex shrink-0 items-center gap-1">
              <ThemeToggle className="hidden md:inline-flex" />
              <ThemeToggle variant="cycle" className="md:hidden" />
              {userLabel}
            </div>
          </div>
        </header>
        <main id="main" className={`mx-auto w-full max-w-6xl flex-1 pb-28 lg:pb-10 ${pad}`}>{children}</main>
      </div>
      <NavLinks
        items={nav}
        max={5}
        current={current}
        orientation="bottom"
        label="Điều hướng chính (điện thoại)"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-border-default bg-bg-surface/95 px-1 pb-1 pt-1 shadow-md backdrop-blur-md lg:hidden"
      />
    </div>
  );
}
