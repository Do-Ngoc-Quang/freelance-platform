import type { ReactNode } from 'react';
import { BadgeCheck, MessageSquare, ShieldCheck } from './icons';

const points = [
  { icon: ShieldCheck, title: 'Tiền giữ theo từng milestone', text: 'Khách hàng nạp trước, freelancer nhận khi mốc được duyệt.' },
  { icon: MessageSquare, title: 'Trao đổi ngay trên nền tảng', text: 'Chat theo từng việc, lưu lại mọi thoả thuận.' },
  { icon: BadgeCheck, title: 'Đánh giá từ hợp đồng thật', text: 'Chỉ người đã làm việc cùng nhau mới đánh giá được.' },
];

/** Bố cục trang xác thực: thẻ biểu mẫu + cột giới thiệu (≥1024px). Dùng bên trong PublicShell. */
export function AuthLayout({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <div className="mx-auto grid w-full max-w-5xl items-stretch gap-8 lg:grid-cols-2">
      <section className="relative hidden overflow-hidden rounded-2xl bg-bg-inverse p-10 text-on-inverse lg:flex lg:flex-col lg:justify-between">
        <div aria-hidden="true" className="absolute -right-24 -top-24 size-72 rounded-full bg-primary opacity-40 blur-3xl" />
        <div aria-hidden="true" className="absolute -bottom-24 -left-16 size-64 rounded-full bg-accent opacity-30 blur-3xl" />
        <div className="relative">
          <p className="text-sm font-semibold uppercase tracking-wider text-on-inverse-muted">Freelance IT Việt Nam</p>
          <p className="mt-3 text-3xl font-bold leading-tight">Làm việc rõ ràng, thanh toán theo từng mốc.</p>
        </div>
        <ul className="relative mt-10 flex flex-col gap-6">
          {points.map(({ icon: Icon, title: t, text }) => (
            <li key={t} className="flex gap-4">
              <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-text-primary text-on-inverse ring-1 ring-text-secondary"><Icon className="size-5" /></span>
              <span>
                <span className="block font-semibold">{t}</span>
                <span className="block text-sm text-on-inverse-muted">{text}</span>
              </span>
            </li>
          ))}
        </ul>
      </section>
      <section className="flex flex-col justify-center rounded-2xl border border-border-default bg-bg-surface p-6 shadow-md sm:p-10">
        <h1 className="text-2xl font-bold text-text-primary sm:text-3xl">{title}</h1>
        {description ? <p className="mt-2 text-text-secondary">{description}</p> : null}
        <div className="mt-8">{children}</div>
      </section>
    </div>
  );
}
