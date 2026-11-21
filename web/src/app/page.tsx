import Link from 'next/link';
import { ButtonLink, Icons, MarketLens, MarketPulse, PopularSkills, PublicShell, PublicStats } from '@/ui';

const { ArrowRight, BadgeCheck, Briefcase, CircleDollarSign, Handshake, MessageSquare, Search, ShieldCheck, Sparkles, Users } = Icons;

const popular = ['React', 'NestJS', 'Next.js', 'PostgreSQL', 'Flutter', 'DevOps', 'UI/UX', 'Python'];

const values = [
  { icon: ShieldCheck, title: 'Tiền giữ theo từng giai đoạn', text: 'Khách hàng nạp tiền trước cho từng mốc. Freelancer nhận tiền ngay khi mốc được duyệt.' },
  { icon: MessageSquare, title: 'Trao đổi minh bạch', text: 'Chat theo từng việc ngay trên nền tảng, mọi thoả thuận đều được lưu lại.' },
  { icon: BadgeCheck, title: 'Đánh giá từ hợp đồng thật', text: 'Chỉ hai bên đã hoàn thành hợp đồng mới đánh giá được nhau.' },
  { icon: Handshake, title: 'Xử lý tranh chấp công bằng', text: 'Có vướng mắc? Mở tranh chấp trên giai đoạn, quản trị viên xem xét và phân xử.' },
];

const steps = {
  client: [
    ['Đăng việc', 'Mô tả việc cần làm, kỹ năng và ngân sách.'],
    ['Chọn freelancer', 'So sánh báo giá, trò chuyện rồi nhận người phù hợp.'],
    ['Duyệt từng mốc', 'Nạp tiền theo giai đoạn, duyệt khi nhận sản phẩm.'],
  ],
  freelancer: [
    ['Tạo hồ sơ', 'Giới thiệu kỹ năng, kinh nghiệm và mức giá.'],
    ['Gửi báo giá', 'Tìm việc hợp với bạn và gửi đề xuất.'],
    ['Nhận tiền', 'Nộp sản phẩm từng mốc, nhận tiền khi được duyệt.'],
  ],
} as const;

export default function Home() {
  return (
    <PublicShell width="full">
      {/* Hero */}
      <section className="relative overflow-hidden border-b border-border-default bg-bg-surface">
        <div className="relative mx-auto flex max-w-6xl flex-col items-center px-4 pb-16 pt-14 text-center sm:pb-24 sm:pt-20">
          <p className="inline-flex items-center gap-2 rounded-full border border-border-default bg-bg-surface px-3 py-1 text-sm font-medium text-text-secondary shadow-sm">
            <Sparkles aria-hidden="true" className="size-4 text-primary" />Dành riêng cho ngành IT &amp; phần mềm
          </p>
          <h1 className="mt-6 max-w-3xl text-4xl font-bold leading-tight text-text-primary sm:text-6xl">
            Kết nối <span className="text-primary">freelancer IT</span> và khách hàng tại Việt Nam
          </h1>
          <p className="mt-5 max-w-xl text-lg text-text-secondary">
            Đăng việc, nhận đề xuất, làm việc theo từng mốc rõ ràng. Tiền chỉ được chuyển khi bạn duyệt.
          </p>
          <form action="/jobs" method="get" role="search" className="mt-8 flex w-full max-w-xl flex-col gap-2 rounded-2xl border border-border-default bg-bg-surface p-2 shadow-md sm:flex-row">
            <label className="relative flex-1">
              <span className="sr-only">Tìm việc theo tên hoặc kỹ năng</span>
              <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-5 -translate-y-1/2 text-text-placeholder" />
              <input type="search" name="q" placeholder="Ví dụ: API thanh toán, React Native…" className="h-12 w-full rounded-xl bg-bg-surface pl-11 pr-3 text-base text-text-primary placeholder:text-text-placeholder" />
            </label>
            <button type="submit" className="flex h-12 items-center justify-center gap-2 rounded-xl bg-primary px-6 font-medium text-on-primary hover:bg-primary-hover">Tìm việc</button>
          </form>
          <div className="mt-5 flex max-w-xl flex-wrap items-center justify-center gap-2 text-sm">
            <span className="text-text-secondary">Phổ biến:</span>
            {popular.map((s) => (
              <Link key={s} href={`/jobs?skill=${encodeURIComponent(s)}`} className="inline-flex min-h-8 items-center rounded-full border border-border-default bg-bg-surface px-3 font-medium text-text-secondary transition-colors duration-fast hover:border-primary hover:text-primary">{s}</Link>
            ))}
          </div>
          <PublicStats />
          <PopularSkills />
          <MarketPulse />
          <MarketLens />
          <p className="mx-auto max-w-5xl px-4 text-sm"><a className="text-primary underline" href="/market">Xem bản đồ thị trường</a>{" · "}<a className="text-primary underline" href="/market/radar">Radar thị trường</a>{" · "}<a className="text-primary underline" href="/market/tempo">Nhịp xử lý</a>{" · "}<a className="text-primary underline" href="/market/mosaic">Phân bổ thị trường</a>{" · "}<a className="text-primary underline" href="/market/ratio">Tỷ lệ chuyển đổi</a>{" · "}<a className="text-primary underline" href="/market/ratio">Tỷ lệ chuyển đổi</a></p>
          <div className="mt-10 flex flex-col gap-3 sm:flex-row">
            <ButtonLink href="/jobs" size="lg">Xem việc làm<ArrowRight aria-hidden="true" /></ButtonLink>
            <ButtonLink href="/freelancers" size="lg" variant="secondary"><Users aria-hidden="true" />Tìm freelancer</ButtonLink>
          </div>
        </div>
      </section>

      {/* Giá trị */}
      <section aria-labelledby="why" className="mx-auto max-w-6xl px-4 py-16 sm:py-20">
        <div className="max-w-2xl">
          <p className="text-sm font-semibold uppercase tracking-wider text-primary">Vì sao chọn chúng tôi</p>
          <h2 id="why" className="mt-2 text-3xl font-semibold text-text-primary">An tâm từ lúc đăng việc đến khi nhận tiền</h2>
        </div>
        <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {values.map(({ icon: Icon, title, text }) => (
            <li key={title} className="rounded-xl border border-border-default bg-bg-surface p-6 shadow-sm">
              <span aria-hidden="true" className="flex size-11 items-center justify-center rounded-lg bg-primary-soft text-on-primary-soft"><Icon className="size-5" /></span>
              <h3 className="mt-4 font-semibold text-text-primary">{title}</h3>
              <p className="mt-2 text-sm text-text-secondary">{text}</p>
            </li>
          ))}
        </ul>
      </section>

      {/* Cách hoạt động */}
      <section aria-labelledby="how" className="border-y border-border-default bg-bg-surface">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:py-20">
          <h2 id="how" className="text-3xl font-semibold text-text-primary">Cách hoạt động</h2>
          <div className="mt-10 grid gap-6 lg:grid-cols-2">
            {([['client', 'Cho khách hàng', Briefcase], ['freelancer', 'Cho freelancer', CircleDollarSign]] as const).map(([k, label, Icon]) => (
              <div key={k} className="rounded-2xl border border-border-default bg-bg-page p-6 sm:p-8">
                <h3 className="flex items-center gap-2 text-lg font-semibold text-text-primary"><Icon aria-hidden="true" className="size-5 text-primary" />{label}</h3>
                <ol className="mt-6 flex flex-col gap-5">
                  {steps[k].map(([t, d], i) => (
                    <li key={t} className="flex gap-4">
                      <span aria-hidden="true" className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-semibold text-on-primary">{i + 1}</span>
                      <span><span className="block font-semibold text-text-primary">{t}</span><span className="block text-sm text-text-secondary">{d}</span></span>
                    </li>
                  ))}
                </ol>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Kêu gọi */}
      <section className="mx-auto max-w-6xl px-4 py-16 sm:py-20">
        <div className="relative overflow-hidden rounded-2xl border border-border-default bg-primary-soft px-6 py-12 text-center sm:px-12">
          <div className="relative">
            <h2 className="text-3xl font-semibold text-text-primary">Sẵn sàng bắt đầu?</h2>
            <p className="mx-auto mt-3 max-w-lg text-text-secondary">Tạo tài khoản miễn phí trong một phút, đăng việc hoặc gửi báo giá ngay hôm nay.</p>
            <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
              <ButtonLink href="/register" size="lg">Tạo tài khoản miễn phí</ButtonLink>
              <Link href="/login" className="flex h-12 items-center justify-center rounded-lg px-6 border border-border-control bg-bg-surface font-medium text-text-primary hover:bg-bg-subtle">Tôi đã có tài khoản</Link>
            </div>
          </div>
        </div>
      </section>
    </PublicShell>
  );
}
