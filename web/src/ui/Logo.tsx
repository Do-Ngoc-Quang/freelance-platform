import Link from 'next/link';
import { Code2 } from './icons';

/** Nhận diện tạm thời (chưa có logo chính thức, xem 05-web-ui-spec mục 11). */
export function Logo({ className = '' }: { className?: string }) {
  return (
    <Link href="/" className={`inline-flex min-h-11 items-center gap-2 rounded-lg ${className}`} aria-label="Freelance IT VN – trang chủ">
      <span aria-hidden="true" className="flex size-8 items-center justify-center rounded-lg bg-primary text-on-primary shadow-sm">
        <Code2 className="size-4" strokeWidth={2.5} />
      </span>
      <span className="text-base font-semibold tracking-tight text-text-primary">
        Freelance<span className="text-primary">IT</span>
        <span className="ml-1 rounded-sm bg-primary-soft px-1 text-xs font-semibold text-on-primary-soft">VN</span>
      </span>
    </Link>
  );
}
