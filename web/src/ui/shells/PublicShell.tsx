import Link from 'next/link';
import type { ReactNode } from 'react';
import { NavLinks } from './NavLinks';
import { SkipLink } from './SkipLink';
import type { NavItem } from './types';

const defaultNav: NavItem[] = [
  { href: '/jobs', label: 'Việc làm' },
  { href: '/freelancers', label: 'Freelancer' },
];

interface Props { children: ReactNode; nav?: NavItem[]; current?: string }

/** Khung công khai: trang chủ, danh sách job, hồ sơ công khai. */
export function PublicShell({ children, nav = defaultNav, current }: Props) {
  return (
    <div className="flex min-h-screen flex-col">
      <SkipLink />
      <header className="sticky top-0 z-40 border-b border-border-default bg-bg-surface">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4">
          <Link href="/" className="text-lg font-semibold text-text-primary">Freelance IT VN</Link>
          <NavLinks items={nav} current={current} orientation="row" label="Điều hướng chính" className="hidden sm:block" />
          <div className="flex items-center gap-2">
            <Link href="/login" className="flex min-h-11 items-center rounded-md px-3 text-sm font-medium text-primary hover:bg-bg-subtle">Đăng nhập</Link>
            <Link href="/register" className="flex min-h-11 items-center rounded-md bg-primary px-4 text-sm font-medium text-on-primary hover:bg-primary-hover">Đăng ký</Link>
          </div>
        </div>
        <NavLinks items={nav} current={current} orientation="row" label="Điều hướng chính (điện thoại)" className="border-t border-border-default px-4 py-1 sm:hidden" />
      </header>
      <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">{children}</main>
      <footer className="border-t border-border-default bg-bg-surface">
        <div className="mx-auto max-w-6xl px-4 py-6 text-sm text-text-secondary">
          © Freelance IT VN. Nền tảng kết nối freelancer IT và khách hàng tại Việt Nam.
        </div>
      </footer>
    </div>
  );
}
