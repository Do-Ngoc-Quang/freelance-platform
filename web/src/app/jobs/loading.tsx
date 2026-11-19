import { PublicShell, Skeleton } from '@/ui';

export default function Loading() {
  return (
    <PublicShell current="/jobs">
      <div aria-busy="true" aria-label="Đang tải việc làm" className="flex flex-col gap-4">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-11 w-full" />
        {[0, 1, 2].map((i) => <Skeleton key={i} className="h-28 w-full" />)}
      </div>
    </PublicShell>
  );
}
