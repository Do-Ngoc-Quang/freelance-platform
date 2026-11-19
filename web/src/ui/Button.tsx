import Link from 'next/link';
import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ComponentProps } from 'react';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'soft';
type Size = 'sm' | 'md' | 'lg';

const base =
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg font-medium transition-all duration-fast ' +
  'active:translate-y-px disabled:cursor-not-allowed disabled:opacity-50 disabled:active:translate-y-0 [&_svg]:size-4 [&_svg]:shrink-0';
const variants: Record<Variant, string> = {
  primary: 'bg-primary text-on-primary shadow-sm hover:bg-primary-hover hover:shadow-md',
  secondary: 'bg-bg-surface text-text-primary border border-border-control shadow-sm hover:bg-bg-subtle',
  ghost: 'text-primary hover:bg-primary-soft',
  soft: 'bg-primary-soft text-on-primary-soft hover:bg-primary hover:text-on-primary',
  danger: 'bg-danger text-on-danger shadow-sm hover:opacity-90',
};
// h-11 = 44px: mục tiêu chạm tối thiểu trên điện thoại
const sizes: Record<Size, string> = { sm: 'h-9 px-3 text-sm', md: 'h-11 px-5 text-sm', lg: 'h-12 px-6 text-base' };

/** Lớp CSS của nút, dùng chung cho <button> và liên kết trông như nút. */
export function buttonClass(variant: Variant = 'primary', size: Size = 'md', extra = '') {
  return `${base} ${variants[variant]} ${sizes[size]} ${extra}`;
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant; size?: Size; loading?: boolean;
}

export function Button({ variant = 'primary', size = 'md', loading, disabled, className = '', children, ...rest }: ButtonProps) {
  return (
    <button
      type="button"
      {...rest}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={buttonClass(variant, size, className)}
    >
      {loading ? (
        <>
          <span aria-hidden="true" className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
          Đang xử lý…
        </>
      ) : children}
    </button>
  );
}

type LinkProps = ComponentProps<typeof Link> & AnchorHTMLAttributes<HTMLAnchorElement> & { variant?: Variant; size?: Size };

/** Liên kết điều hướng có hình dạng nút (không dùng <button> để chuyển trang). */
export function ButtonLink({ variant = 'primary', size = 'md', className = '', ...rest }: LinkProps) {
  return <Link {...rest} className={buttonClass(variant, size, className)} />;
}
