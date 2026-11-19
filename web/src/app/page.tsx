import Link from 'next/link';
import { MOCK_JOBS } from '@/lib/jobs-mock';
import { JobCard, PublicShell } from '@/ui';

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
      <section aria-labelledby="latest" className="flex flex-col gap-4">
        <h2 id="latest" className="text-xl font-semibold text-text-primary">Việc mới nhất (dữ liệu mẫu)</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          {MOCK_JOBS.slice(0, 4).map((j) => <JobCard key={j.id} job={j} />)}
        </div>
      </section>
    </PublicShell>
  );
}
