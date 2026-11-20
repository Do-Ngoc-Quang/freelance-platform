'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { call } from '@/lib/client';
import { items } from '@/lib/safe';
import { Card, CardHeader } from './Card';
import { MoneyAmount } from './MoneyAmount';
import { Toast } from './Toast';

interface F { id: string; full_name: string; headline: string; hourly_rate: string | null; rating_avg: string }
interface J { id: string; title: string; budget_max: string | null }

/** Trang công khai của một kỹ năng: freelancer giỏi nhất và việc đang mở. */
export function SkillView({ name }: { name: string }) {
  const [fl, setFl] = useState<F[]>([]); const [jobs, setJobs] = useState<J[]>([]); const [missing, setMissing] = useState(false);
  useEffect(() => {
    call('GET /skills/{name}/freelancers', { params: { name } }).then((r) => setFl(items(r))).catch(() => setMissing(true));
    call('GET /skills/{name}/jobs', { params: { name } }).then((r) => setJobs(items(r))).catch(() => undefined);
  }, [name]);
  if (missing) return <Toast kind="danger" message="Không tìm thấy kỹ năng này." />;
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Card>
        <CardHeader title="Freelancer nổi bật" />
        {fl.length === 0 ? <p className="text-sm text-text-secondary">Chưa có freelancer nào.</p> : (
          <ul className="flex flex-col gap-2 text-sm">{fl.map((f) => <li key={f.id}><Link href={`/freelancers/${f.id}`} className="font-medium text-primary hover:underline">{f.full_name}</Link> <span className="text-text-secondary">· {f.headline} · {Number(f.rating_avg).toFixed(1)}★</span></li>)}</ul>
        )}
      </Card>
      <Card>
        <CardHeader title="Việc đang mở" />
        {jobs.length === 0 ? <p className="text-sm text-text-secondary">Chưa có việc nào.</p> : (
          <ul className="flex flex-col gap-2 text-sm">{jobs.map((j) => <li key={j.id}><Link href={`/jobs/${j.id}`} className="font-medium text-primary hover:underline">{j.title}</Link>{j.budget_max && <> <span className="text-text-secondary">· đến </span><MoneyAmount amount={Number(j.budget_max)} /></>}</li>)}</ul>
        )}
      </Card>
    </div>
  );
}
