'use client';
import { useCallback, useEffect, useState } from 'react';
import { ApiError } from '@/lib/api';
import { call } from '@/lib/client';
import { canDispute, nextAction } from '@/lib/contract-actions';
import { currentRole, type Role } from '@/lib/session';
import type { Contract } from '@/lib/types';
import { formatDate } from '@/lib/format';
import { Button, ButtonLink } from './Button';
import { Card, CardHeader } from './Card';
import { Check, Gavel, MessageSquare, Star, UserRound } from './icons';
import { Progress } from './Progress';
import { Field } from './Field';
import { Modal } from './Modal';
import { ReviewForm } from './ReviewForm';
import { MoneyAmount } from './MoneyAmount';
import { Skeleton } from './Skeleton';
import { StatusBadge } from './StatusBadge';
import { Toast } from './Toast';

const ENDPOINT = { fund: 'POST /milestones/{id}/fund', submit: 'POST /milestones/{id}/submit', approve: 'POST /milestones/{id}/approve' } as const;

export function ContractView({ id }: { id: string }) {
  const [c, setC] = useState<Contract | null>(null);
  const [role, setRole] = useState<Role | null>(null);
  const [msg, setMsg] = useState<{ kind: 'success' | 'danger'; text: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [disputeFor, setDisputeFor] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const fail = (e: unknown) => setMsg({ kind: 'danger', text: e instanceof ApiError ? e.message : 'Không kết nối được máy chủ' });

  const load = useCallback(() => call<Contract>('GET /contracts/{id}', { params: { id } }).then(setC).catch(fail), [id]);
  useEffect(() => { setRole(currentRole()); load(); }, [load]);

  async function run(mid: string, action: keyof typeof ENDPOINT) {
    setBusy(mid); setMsg(null);
    try { await call(ENDPOINT[action], { params: { id: mid } }); await load(); setMsg({ kind: 'success', text: 'Đã cập nhật milestone.' }); }
    catch (e) { fail(e); } finally { setBusy(null); }
  }

  async function dispute() {
    if (!disputeFor) return;
    if (reason.trim().length < 10) { setMsg({ kind: 'danger', text: 'Lý do cần ít nhất 10 ký tự' }); return; }
    const mid = disputeFor; setDisputeFor(null);
    try { await call('POST /milestones/{id}/dispute', { params: { id: mid }, body: { reason: reason.trim() } }); setReason(''); await load(); setMsg({ kind: 'success', text: 'Đã mở tranh chấp. Quản trị viên sẽ xem xét.' }); }
    catch (e) { fail(e); }
  }

  if (!c) return msg ? <Toast kind="danger" message={msg.text} /> : <Skeleton className="h-64 w-full" />;
  const ms = c.milestones ?? [];
  const total = ms.reduce((a, m) => a + Number(m.amount), 0);
  const sumOf = (...st: string[]) => ms.filter((m) => st.includes(m.status)).reduce((a, m) => a + Number(m.amount), 0);
  const finished = ms.filter((m) => ['released', 'approved', 'refunded'].includes(m.status)).length;
  return (
    <div className="flex flex-col gap-6">
      <Toast kind="info" message="Thanh toán đang ở chế độ giả lập: không có tiền thật được chuyển." />
      {msg && <Toast kind={msg.kind} message={msg.text} />}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-medium text-text-secondary">Hợp đồng · tạo {formatDate(c.created_at)}</p>
          <h1 className="mt-1 text-2xl font-semibold text-text-primary sm:text-3xl">Hợp đồng {c.id.slice(0, 8)}</h1>
        </div>
        <p className="flex flex-wrap gap-2 text-sm">
          <ButtonLink href={`/jobs/${c.job_id}`} variant="secondary" size="sm"><MessageSquare aria-hidden="true" />Xem việc và trò chuyện</ButtonLink>
          {role === 'client' && <ButtonLink href={`/freelancers/${c.freelancer_id}`} variant="secondary" size="sm"><UserRound aria-hidden="true" />Hồ sơ freelancer</ButtonLink>}
          {role === 'freelancer' && <ButtonLink href={`/users/${c.client_id}`} variant="secondary" size="sm"><Star aria-hidden="true" />Đánh giá về khách hàng</ButtonLink>}
        </p>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-3">
        <section aria-labelledby="ms-title" className="lg:col-span-2">
          <Card padding="lg">
            <h2 id="ms-title" className="mb-6 text-base font-semibold text-text-primary">Milestone</h2>
            <ol className="flex flex-col">
              {ms.map((m, i) => {
                const a = nextAction(role, m.status);
                const isDone = ['released', 'approved'].includes(m.status);
                const last = i === ms.length - 1;
                return (
                  <li key={m.id} className="relative flex gap-4 pb-8 last:pb-0">
                    {!last && <span aria-hidden="true" className={`absolute left-4 top-9 -bottom-0 w-0.5 -translate-x-1/2 ${isDone ? 'bg-success' : 'bg-border-default'}`} />}
                    <span aria-hidden="true" className={`relative z-10 flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${
                      isDone ? 'bg-success text-on-primary' : a ? 'bg-primary text-on-primary ring-4 ring-primary-soft' : 'border border-border-control bg-bg-surface text-text-secondary'
                    }`}>{isDone ? <Check className="size-4" strokeWidth={3} /> : m.position}</span>
                    <div className="min-w-0 flex-1 pt-1">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <p className="font-semibold text-text-primary">{m.position}. {m.title}</p>
                          <p className="mt-0.5 text-sm text-text-secondary"><MoneyAmount amount={Number(m.amount)} currency={c.currency} className="font-medium text-text-primary" />{m.due_date ? ` · hạn ${formatDate(m.due_date)}` : ''}</p>
                        </div>
                        <StatusBadge kind="milestone" value={m.status} />
                      </div>
                      {(a || (canDispute(m.status) && role !== 'admin')) && (
                        <div className="mt-4 flex flex-wrap gap-2">
                          {a && <Button loading={busy === m.id} onClick={() => run(m.id, a.action)}>{a.label}</Button>}
                          {canDispute(m.status) && role !== 'admin' && <Button variant="secondary" onClick={() => setDisputeFor(m.id)}>Mở tranh chấp</Button>}
                        </div>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
          </Card>
        </section>

        <aside className="flex flex-col gap-4 lg:sticky lg:top-24">
          <Card>
            <h2 className="text-base font-semibold text-text-primary">Tóm tắt</h2>
            <div className="mt-4 flex items-center gap-3">
              <Progress value={finished} max={ms.length} label="Tiến độ hợp đồng" />
              <span className="shrink-0 text-xs font-medium tabular-nums text-text-secondary">{finished}/{ms.length}</span>
            </div>
            <dl className="mt-5 flex flex-col gap-3 text-sm">
              <div className="flex justify-between gap-3"><dt className="text-text-secondary">Tổng giá trị</dt><dd className="font-semibold text-text-primary"><MoneyAmount amount={total} currency={c.currency} /></dd></div>
              <div className="flex justify-between gap-3"><dt className="text-text-secondary">Đang giữ an toàn</dt><dd className="font-medium text-text-primary"><MoneyAmount amount={sumOf('funded', 'submitted', 'disputed')} currency={c.currency} /></dd></div>
              <div className="flex justify-between gap-3"><dt className="text-text-secondary">Đã thanh toán</dt><dd className="font-medium text-text-primary"><MoneyAmount amount={sumOf('released', 'approved')} currency={c.currency} /></dd></div>
              <div className="flex justify-between gap-3"><dt className="text-text-secondary">Chưa nạp</dt><dd className="font-medium text-text-primary"><MoneyAmount amount={sumOf('pending')} currency={c.currency} /></dd></div>
            </dl>
          </Card>
          <div className="rounded-xl border border-border-default bg-bg-subtle p-4 text-sm text-text-secondary">
            <p className="flex items-center gap-2 font-semibold text-text-primary"><Gavel aria-hidden="true" className="size-4" />Có vướng mắc?</p>
            <p className="mt-1">Mở tranh chấp trên milestone đã nạp tiền. Quản trị viên sẽ xem xét và phân xử.</p>
          </div>
        </aside>
      </div>

      {c.status === 'completed' && <Card padding="lg"><CardHeader title="Đánh giá đối tác" description="Đánh giá của bạn giúp cộng đồng chọn đúng người." /><ReviewForm contractId={c.id} /></Card>}
      <Modal open={!!disputeFor} title="Mở tranh chấp" onClose={() => setDisputeFor(null)}
        footer={<><Button variant="ghost" onClick={() => setDisputeFor(null)}>Huỷ</Button><Button variant="danger" onClick={dispute}>Gửi tranh chấp</Button></>}>
        <Field label="Lý do" value={reason} hint="Tối thiểu 10 ký tự" onChange={(e) => setReason(e.target.value)} />
      </Modal>
    </div>
  );
}
