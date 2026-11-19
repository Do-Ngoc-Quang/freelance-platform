import Link from 'next/link';
import { Code2 } from './icons';

/** Nhận diện tạm thời (chưa có logo chính thức, xem 05-web-ui-spec mục 11). */
export function Logo({ tone = 'default', className = '' }: { tone?: 'default' | 'inverse'; className?: string }) {
  return (
    <Link href="/" className={`inline-flex min-h-11 items-center gap-2 rounded-lg ${className}`} aria-label="Freelance IT VN – trang chủ">
      <span aria-hidden="true" className="flex size-8 items-center justify-center rounded-lg bg-linear-to-br from-primary to-accent text-on-primary shadow-sm">
        <Code2 className="size-4" strokeWidth={2.5} />
      </span>
      <span className={`text-base font-bold tracking-tight ${tone === 'inverse' ? 'text-on-inverse' : 'text-text-primary'}`}>
        Freelance<span className={tone === 'inverse' ? 'text-on-inverse-muted' : 'text-primary'}>IT</span>
        <span className={`ml-1 rounded-sm px-1 text-xs font-semibold ${tone === 'inverse' ? 'bg-text-secondary text-on-inverse' : 'bg-primary-soft text-on-primary-soft'}`}>VN</span>
      </span>
    </Link>
  );
}
