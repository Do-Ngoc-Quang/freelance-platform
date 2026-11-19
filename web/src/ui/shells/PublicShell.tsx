import Link from 'next/link';
import type { ReactNode } from 'react';
import { buttonClass } from '../Button';
import { Logo } from '../Logo';
import { ThemeToggle } from '../ThemeToggle';
import { NavLinks } from './NavLinks';
import { SkipLink } from './SkipLink';
import type { NavItem } from './types';

const defaultNav: NavItem[] = [
  { href: '/jobs', label: 'Việc làm' },
  { href: '/freelancers', label: 'Freelancer' },
];

const footerCols: Array<{ title: string; links: Array<[string, string]> }> = [
  { title: 'Khám phá', links: [['/jobs', 'Việc làm'], ['/freelancers', 'Freelancer']] },
  { title: 'Tài khoản', links: [['/register', 'Đăng ký'], ['/login', 'Đăng nhập'], ['/forgot-password', 'Quên mật khẩu']] },
  { title: 'Pháp lý', links: [['/terms', 'Điều khoản sử dụng'], ['/privacy', 'Chính sách bảo mật']] },
];

interface Props { children: ReactNode; nav?: NavItem[]; current?: string; /** full = nội dung tự quản lý bề rộng (trang chủ). */ width?: 'contained' | 'full' }

/** Khung công khai: trang chủ, danh sách job, hồ sơ công khai. */
export function PublicShell({ children, nav = defaultNav, current, width = 'contained' }: Props) {
  return (
    <div className="flex min-h-screen flex-col">
      <SkipLink />
      <header className="sticky top-0 z-40 border-b border-border-default bg-bg-surface/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-4">
          <div className="flex min-w-0 items-center gap-6">
            <Logo />
            <NavLinks items={nav} current={current} orientation="row" label="Điều hướng chính" className="hidden sm:block" />
          </div>
          <div className="flex shrink-0 items-center gap-1 sm:gap-2">
            <ThemeToggle className="hidden md:inline-flex" />
            <Link href="/login" className="flex min-h-11 items-center rounded-lg px-3 text-sm font-medium text-text-primary hover:bg-bg-subtle">Đăng nhập</Link>
            <Link href="/register" className={buttonClass('primary', 'md', 'px-4')}>Đăng ký</Link>
          </div>
        </div>
        <NavLinks items={nav} current={current} orientation="row" label="Điều hướng chính (điện thoại)" className="border-t border-border-default px-4 py-1 sm:hidden" />
      </header>
      <main id="main" className={width === 'full' ? 'flex-1' : 'mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:py-10'}>{children}</main>
      <footer className="border-t border-border-default bg-bg-surface text-text-secondary">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 sm:grid-cols-2 lg:grid-cols-5">
          <div className="lg:col-span-2">
            <Logo />
            <p className="mt-3 max-w-xs text-sm">Nền tảng kết nối freelancer IT và khách hàng tại Việt Nam. Làm việc theo từng mốc, thanh toán khi bạn duyệt.</p>
          </div>
          {footerCols.map((c) => (
            <div key={c.title}>
              <h2 className="text-sm font-semibold text-text-primary">{c.title}</h2>
              <ul className="mt-3 flex flex-col">
                {c.links.map(([href, label]) => (
                  <li key={href}><Link href={href} className="inline-flex min-h-9 items-center text-sm hover:text-primary">{label}</Link></li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="border-t border-border-default">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-4">
          <p className="text-xs">© Freelance IT VN. Bản thử nghiệm, chưa giao dịch tiền thật.</p>
          <ThemeToggle />
          </div>
        </div>
      </footer>
    </div>
  );
}
