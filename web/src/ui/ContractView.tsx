'use client';
import { useCallback, useEffect, useState } from 'react';
import { ApiError } from '@/lib/api';
import { call } from '@/lib/client';
import { canDispute, nextAction } from '@/lib/contract-actions';
import { currentRole, type Role } from '@/lib/session';
import type { Contract } from '@/lib/types';
import Link from 'next/link';
import { Button } from './Button';
import { Card } from './Card';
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

  if (!c) return msg ? <Toast kind="danger" message={msg.text} /> : <Skeleton className="h-40 w-full" />;
  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <Toast kind="info" message="Thanh toán đang ở chế độ giả lập: không có tiền thật được chuyển." />
      {msg && <Toast kind={msg.kind} message={msg.text} />}
      <h1 className="text-2xl font-semibold text-text-primary">Hợp đồng {c.id.slice(0, 8)}</h1>
      <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
        <Link href={`/jobs/${c.job_id}`} className="text-primary underline">Xem việc và trò chuyện</Link>
        {role === 'client' && <Link href={`/freelancers/${c.freelancer_id}`} className="text-primary underline">Hồ sơ freelancer</Link>}
        {role === 'freelancer' && <Link href={`/users/${c.client_id}`} className="text-primary underline">Đánh giá về khách hàng</Link>}
      </p>
      <ul className="flex flex-col gap-3">
        {(c.milestones ?? []).map((m) => {
          const a = nextAction(role, m.status);
          return (
            <li key={m.id}><Card>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-medium text-text-primary">{m.position}. {m.title}</p>
                  <p className="text-sm text-text-secondary"><MoneyAmount amount={Number(m.amount)} currency={c.currency} /></p>
                </div>
                <StatusBadge kind="milestone" value={m.status} />
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {a && <Button loading={busy === m.id} onClick={() => run(m.id, a.action)}>{a.label}</Button>}
                {canDispute(m.status) && role !== 'admin' && <Button variant="secondary" onClick={() => setDisputeFor(m.id)}>Mở tranh chấp</Button>}
              </div>
            </Card></li>
          );
        })}
      </ul>
      {c.status === 'completed' && <Card><h2 className="mb-3 text-lg font-semibold text-text-primary">Đánh giá đối tác</h2><ReviewForm contractId={c.id} /></Card>}
      <Modal open={!!disputeFor} title="Mở tranh chấp" onClose={() => setDisputeFor(null)}
        footer={<><Button variant="ghost" onClick={() => setDisputeFor(null)}>Huỷ</Button><Button variant="danger" onClick={dispute}>Gửi tranh chấp</Button></>}>
        <Field label="Lý do" value={reason} hint="Tối thiểu 10 ký tự" onChange={(e) => setReason(e.target.value)} />
      </Modal>
    </div>
  );
}
