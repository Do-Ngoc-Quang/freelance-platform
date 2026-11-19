'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ApiError } from '@/lib/api';
import { call } from '@/lib/client';
import { currentRole, currentUserId, type Role } from '@/lib/session';
import type { JobDetail } from '@/lib/types';
import { Card } from './Card';
import { MoneyAmount } from './MoneyAmount';
import { ProposalForm } from './ProposalForm';
import { ProposalsPanel } from './ProposalsPanel';
import { Skeleton } from './Skeleton';
import { StatusBadge } from './StatusBadge';
import { Toast } from './Toast';

export function JobDetailView({ id }: { id: string }) {
  const [job, setJob] = useState<JobDetail | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [role, setRole] = useState<Role | null>(null);
  const [uid, setUid] = useState<string | null>(null);

  useEffect(() => {
    setRole(currentRole()); setUid(currentUserId());
    call<JobDetail>('GET /jobs/{id}', { params: { id } }).then(setJob)
      .catch((e) => setErr(e instanceof ApiError ? (e.status === 404 ? 'Không tìm thấy việc này' : e.message) : 'Không kết nối được máy chủ'));
  }, [id]);

  if (err) return <Toast kind="danger" message={err} />;
  if (!job) return <Skeleton className="h-40 w-full" />;
  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <div>
        <h1 className="text-2xl font-semibold text-text-primary">{job.title}</h1>
        <div className="mt-2 flex flex-wrap items-center gap-3 text-sm text-text-secondary">
          <StatusBadge kind="job" value={job.status} />
          {job.budget_min != null && job.budget_max != null && (
            <span>Ngân sách <MoneyAmount amount={Number(job.budget_min)} /> – <MoneyAmount amount={Number(job.budget_max)} /></span>
          )}
        </div>
      </div>
      <Card>
        <h2 className="mb-2 text-lg font-semibold text-text-primary">Mô tả</h2>
        <p className="whitespace-pre-wrap text-text-primary">{job.description}</p>
        {job.skills.length > 0 && <p className="mt-3 text-sm text-text-secondary">Kỹ năng: {job.skills.join(', ')}</p>}
      </Card>
      {job.status === 'open' && role === 'freelancer' && (
        <Card><h2 className="mb-3 text-lg font-semibold text-text-primary">Gửi proposal</h2><ProposalForm jobId={job.id} /></Card>
      )}
      {role === 'client' && uid === job.client_id && (
        <ProposalsPanel jobId={job.id} onAccepted={(cid) => window.location.assign(`/contracts/${cid}`)} />
      )}
      {job.status === 'open' && !role && (
        <p className="text-text-secondary"><Link href="/login" className="text-primary underline">Đăng nhập</Link> bằng tài khoản freelancer để gửi proposal.</p>
      )}
    </div>
  );
}
