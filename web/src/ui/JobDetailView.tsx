'use client';
import { CompetitionBadge } from './CompetitionBadge';
import { JobMatches } from './JobMatches';
import { SimilarJobs } from './SimilarJobs';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ApiError } from '@/lib/api';
import { call } from '@/lib/client';
import { formatDate } from '@/lib/format';
import { currentRole, currentUserId, type Role } from '@/lib/session';
import type { JobDetail, MyProposal } from '@/lib/types';
import { Button, ButtonLink } from './Button';
import { Card, CardHeader } from './Card';
import { ChatPanel } from './ChatPanel';
import { Clock, Copy, ShieldCheck, Star, Wallet } from './icons';
import { MoneyAmount } from './MoneyAmount';
import { ProposalForm } from './ProposalForm';
import { ReportButton } from './ReportButton';
import { SaveButton } from './SaveButton';
import { ProposalsPanel } from './ProposalsPanel';
import { Skeleton } from './Skeleton';
import { StatusBadge } from './StatusBadge';
import { TagList } from './Tag';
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
    try { setJob(await call<JobDetail>('POST /jobs/{id}/close', { params: { id: job.id } })); setMsg({ kind: 'success', text: 'Đã đóng việc. Freelancer sẽ không gửi thêm báo giá.' }); }
    catch (e) { setMsg({ kind: 'danger', text: e instanceof ApiError ? e.message : 'Không kết nối được máy chủ' }); }
    finally { setClosing(false); }
  }

  async function cancelJob() {
    if (!job || !window.confirm('Hủy việc này? Các báo giá đang chờ sẽ bị từ chối và freelancer được báo. Không hoàn tác được.')) return;
    setClosing(true); setMsg(null);
    try { setJob(await call<JobDetail>('POST /jobs/{id}/cancel', { params: { id: job.id } })); setMsg({ kind: 'success', text: 'Đã hủy việc.' }); }
    catch (e) { setMsg({ kind: 'danger', text: e instanceof ApiError ? e.message : 'Không kết nối được máy chủ' }); }
    finally { setClosing(false); }
  }

  async function duplicateJob() {
    if (!job) return;
    setClosing(true); setMsg(null);
    try { const n = await call<JobDetail>('POST /jobs/{id}/duplicate', { params: { id: job.id } }); window.location.assign(`/jobs/${n.id}`); }
    catch (e) { setMsg({ kind: 'danger', text: e instanceof ApiError ? e.message : 'Không kết nối được máy chủ' }); setClosing(false); }
  }

  if (err) return <Toast kind="danger" message={err} />;
  if (!job) return (
    <div aria-busy="true" className="grid gap-6 lg:grid-cols-3">
      <div className="flex flex-col gap-4 lg:col-span-2"><Skeleton className="h-10 w-2/3" /><Skeleton className="h-56 w-full" /></div>
      <Skeleton className="h-48 w-full" />
    </div>
  );
  const owner = role === 'client' && uid === job.client_id;
  return (
    <div className="flex flex-col gap-6">
      <div>
        <p className="mb-3 text-sm"><Link href="/jobs" className="font-medium text-text-secondary hover:text-primary">← Việc làm</Link></p>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <h1 className="max-w-3xl text-2xl font-semibold text-text-primary sm:text-3xl">{job.title}</h1>
          <StatusBadge kind="job" value={job.status} />
        </div>
        <p className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-text-secondary">
          <span className="inline-flex items-center gap-1.5"><Clock aria-hidden="true" className="size-4" />Đăng ngày {formatDate(job.created_at)}</span>
          <Link href={`/users/${job.client_id}`} className="inline-flex min-h-8 items-center gap-1.5 font-medium text-primary hover:underline"><Star aria-hidden="true" className="size-4" />Xem đánh giá về chủ việc</Link>
          <Link href={`/clients/${job.client_id}`} className="inline-flex min-h-8 items-center gap-1.5 font-medium text-primary hover:underline">Hồ sơ chủ việc</Link>
          {job.proposal_count != null && <span>{job.proposal_count === 0 ? 'Chưa có báo giá' : `${job.proposal_count} báo giá`}</span>}
          {job.client_stats && <span>Chủ việc: {job.client_stats.jobsPosted} việc đã đăng · {job.client_stats.hires} lần thuê · {job.client_stats.completed} hợp đồng hoàn thành</span>}
        </p>
      </div>
      {msg && <Toast kind={msg.kind} message={msg.text} />}

      <div className="grid items-start gap-6 lg:grid-cols-3">
        <div className="flex min-w-0 flex-col gap-6 lg:col-span-2">
          <Card padding="lg">
            <h2 className="mb-3 text-base font-semibold text-text-primary">Mô tả</h2>
            <p className="whitespace-pre-wrap leading-relaxed text-text-primary">{job.description}</p>
            {job.skills.length > 0 && (
              <div className="mt-6 border-t border-border-default pt-5">
                <h3 className="mb-3 text-sm font-semibold text-text-primary">Kỹ năng</h3>
                <TagList items={job.skills} hrefFor={(s) => `/jobs?skill=${encodeURIComponent(s)}`} />
              </div>
            )}
          </Card>
          {role === 'freelancer' && mine && mine.status !== 'withdrawn' && (
            <Card>
              <CardHeader title="Báo giá của bạn" action={<StatusBadge kind="proposal" value={mine.status} />} />
              <p className="text-lg font-semibold text-text-primary"><MoneyAmount amount={Number(mine.bid_amount)} /></p>
              <p className="mt-2 whitespace-pre-wrap text-sm text-text-secondary">{mine.cover_letter}</p>
              <div className="mt-5 border-t border-border-default pt-5"><ChatPanel jobId={job.id} title="Trò chuyện với chủ việc" /></div>
            </Card>
          )}
          {job.status === 'open' && role === 'freelancer' && (!mine || mine.status === 'withdrawn') && (
            <Card padding="lg" id="gui-proposal"><CardHeader title="Gửi báo giá" description="Giới thiệu ngắn gọn kinh nghiệm liên quan và mức giá bạn đề xuất." /><ProposalForm jobId={job.id} /></Card>
          )}
          {owner && <ProposalsPanel jobId={job.id} onAccepted={(cid) => window.location.assign(`/contracts/${cid}`)} />}
        </div>

        <aside className="flex flex-col gap-4 lg:sticky lg:top-24">
          <Card>
            <p className="flex items-center gap-2 text-sm font-medium text-text-secondary"><Wallet aria-hidden="true" className="size-4 text-accent" />Ngân sách</p>
            <p className="mt-1 text-xl font-semibold text-text-primary">
              {job.budget_min != null && job.budget_max != null
                ? <><MoneyAmount amount={Number(job.budget_min)} /> – <MoneyAmount amount={Number(job.budget_max)} /></>
                : 'Thoả thuận'}
            </p>
            <div className="mt-5 flex flex-col gap-2">
              {job.status === 'open' && role === 'freelancer' && (!mine || mine.status === 'withdrawn') && <ButtonLink href="#gui-proposal">Viết báo giá</ButtonLink>}
              {owner && job.status === 'open' && <ButtonLink href={`/jobs/${job.id}/edit`} variant="secondary">Sửa việc</ButtonLink>}
              {owner && job.status === 'open' && <Button variant="secondary" loading={closing} onClick={closeJob}>Đóng việc này</Button>}
              {owner && job.status === 'open' && <Button variant="ghost" loading={closing} onClick={cancelJob}>Hủy việc</Button>}
              {owner && <Button variant={job.status === 'open' ? 'ghost' : 'secondary'} loading={closing} onClick={duplicateJob}><Copy aria-hidden="true" />Đăng lại việc này</Button>}
              {role && role !== 'admin' && !owner && <SaveButton kind="job" id={job.id} />}
              {role && role !== 'admin' && !owner && <ReportButton targetType="job" targetId={job.id} label="Báo cáo việc này" />}
              {job.status === 'open' && !role && (
                <p className="text-sm text-text-secondary"><Link href="/login" className="font-medium text-primary underline">Đăng nhập</Link> bằng tài khoản freelancer để gửi báo giá.</p>
              )}
            </div>
          </Card>
          <CompetitionBadge jobId={job.id} />
          {owner && <JobMatches jobId={job.id} />}
          <SimilarJobs jobId={job.id} />
          <div className="rounded-xl border border-border-default bg-accent-soft p-4 text-sm text-on-accent-soft">
            <p className="flex items-center gap-2 font-semibold"><ShieldCheck aria-hidden="true" className="size-4" />Thanh toán an toàn</p>
            <p className="mt-1">Tiền được nạp theo từng giai đoạn và chỉ chuyển cho freelancer khi khách hàng duyệt.</p>
          </div>
        </aside>
      </div>
    </div>
  );
}
