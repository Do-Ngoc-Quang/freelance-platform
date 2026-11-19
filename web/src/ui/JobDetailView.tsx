'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ApiError } from '@/lib/api';
import { call } from '@/lib/client';
import { currentRole, currentUserId, type Role } from '@/lib/session';
import type { JobDetail, MyProposal } from '@/lib/types';
import { Button } from './Button';
import { Card } from './Card';
import { ChatPanel } from './ChatPanel';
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
  const [mine, setMine] = useState<MyProposal | null>(null);
  const [msg, setMsg] = useState<{ kind: 'success' | 'danger'; text: string } | null>(null);
  const [closing, setClosing] = useState(false);

  useEffect(() => {
    const r = currentRole();
    setRole(r); setUid(currentUserId());
    if (r === 'freelancer') call<MyProposal[]>('GET /proposals/mine').then((l) => setMine(l.find((p) => p.job_id === id) ?? null)).catch(() => {});
    call<JobDetail>('GET /jobs/{id}', { params: { id } }).then(setJob)
      .catch((e) => setErr(e instanceof ApiError ? (e.status === 404 ? 'Không tìm thấy việc này' : e.message) : 'Không kết nối được máy chủ'));
  }, [id]);

  async function closeJob() {
    if (!job) return;
    setClosing(true); setMsg(null);
    try { setJob(await call<JobDetail>('POST /jobs/{id}/close', { params: { id: job.id } })); setMsg({ kind: 'success', text: 'Đã đóng việc. Freelancer sẽ không gửi thêm proposal.' }); }
    catch (e) { setMsg({ kind: 'danger', text: e instanceof ApiError ? e.message : 'Không kết nối được máy chủ' }); }
    finally { setClosing(false); }
  }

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
        <p className="mt-2 text-sm"><Link href={`/users/${job.client_id}`} className="text-primary underline">Xem đánh giá về chủ việc</Link></p>
      </div>
      {msg && <Toast kind={msg.kind} message={msg.text} />}
      {role === 'client' && uid === job.client_id && job.status === 'open' && (
        <div><Button variant="secondary" loading={closing} onClick={closeJob}>Đóng việc này</Button></div>
      )}
      <Card>
        <h2 className="mb-2 text-lg font-semibold text-text-primary">Mô tả</h2>
        <p className="whitespace-pre-wrap text-text-primary">{job.description}</p>
        {job.skills.length > 0 && <p className="mt-3 text-sm text-text-secondary">Kỹ năng: {job.skills.join(', ')}</p>}
      </Card>
      {role === 'freelancer' && mine && (
        <Card>
          <h2 className="mb-3 text-lg font-semibold text-text-primary">Proposal của bạn</h2>
          <p className="flex flex-wrap items-center gap-3"><MoneyAmount amount={Number(mine.bid_amount)} /><StatusBadge kind="proposal" value={mine.status} /></p>
          <p className="mt-2 whitespace-pre-wrap text-sm text-text-secondary">{mine.cover_letter}</p>
          <div className="mt-4"><ChatPanel jobId={job.id} title="Trò chuyện với chủ việc" /></div>
        </Card>
      )}
      {job.status === 'open' && role === 'freelancer' && !mine && (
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
