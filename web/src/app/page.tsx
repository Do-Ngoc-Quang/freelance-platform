import Link from 'next/link';
import { PublicShell } from '@/ui';

export default function Home() {
  return (
    <PublicShell>
      <section className="flex flex-col items-start gap-4 py-8">
        <h1 className="max-w-2xl text-3xl font-semibold text-text-primary sm:text-4xl">
          Kết nối freelancer IT và khách hàng tại Việt Nam
        </h1>
        <p className="max-w-prose text-base text-text-secondary">
          Đăng việc, nhận đề xuất, làm việc theo từng mốc rõ ràng.
        </p>
        <Link href="/jobs" className="flex min-h-11 items-center rounded-md bg-primary px-6 font-medium text-on-primary hover:bg-primary-hover">
          Xem việc làm
        </Link>
      </section>
    </PublicShell>
  );
}
