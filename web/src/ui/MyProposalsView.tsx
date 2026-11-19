'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ApiError } from '@/lib/api';
import { call } from '@/lib/client';
import { formatDate } from '@/lib/format';
import { filterBy } from '@/lib/filters';
import { allStatuses } from '@/lib/status';
import { currentRole } from '@/lib/session';
import type { MyProposal } from '@/lib/types';
import { Card } from './Card';
import { EmptyState } from './EmptyState';
import { MoneyAmount } from './MoneyAmount';
import { Skeleton } from './Skeleton';
import { StatusBadge } from './StatusBadge';
import { Toast } from './Toast';
import { Button, ButtonLink } from './Button';
import { FilterBar } from './FilterBar';

/** Các báo giá freelancer đã gửi, kèm trạng thái. */
export function MyProposalsView() {
  const [items, setItems] = useState<MyProposal[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ kind: 'success' | 'danger'; text: string } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  useEffect(() => {
    if (currentRole() !== 'freelancer') { setErr('Chỉ tài khoản freelancer đã đăng nhập mới có danh sách báo giá.'); return; }
    call<MyProposal[]>('GET /proposals/mine').then(setItems)
      .catch((e) => setErr(e instanceof ApiError ? e.message : 'Không kết nối được máy chủ'));
  }, []);
  async function withdraw(p: MyProposal) {
    if (!window.confirm(`Rút báo giá cho việc "${p.job_title}"? Khách hàng sẽ được báo.`)) return;
    setBusyId(p.id); setMsg(null);
    try {
      await call('POST /proposals/{id}/withdraw', { params: { id: p.id } });
      setItems((cur) => (cur ?? []).map((x) => (x.id === p.id ? { ...x, status: 'withdrawn' } : x)));
      setMsg({ kind: 'success', text: 'Đã rút báo giá.' });
    } catch (e) { setMsg({ kind: 'danger', text: e instanceof ApiError ? e.message : 'Không kết nối được máy chủ' }); }
    finally { setBusyId(null); }
  }
  if (err) return <Toast kind="danger" message={err} />;
  if (!items) return <Skeleton className="h-32 w-full" />;
  if (items.length === 0) return <EmptyState title="Bạn chưa gửi báo giá nào" description="Vào danh sách việc làm và gửi đề xuất cho việc phù hợp." action={<ButtonLink href="/jobs" variant="soft">Xem việc làm</ButtonLink>} />;
  const shown = filterBy(items, { q, status }, { status: (x) => x.status, text: (x) => `${x.job_title} ${x.cover_letter}` });
  return (
    <div className="flex max-w-3xl flex-col gap-3">
    {msg && <Toast kind={msg.kind} message={msg.text} />}
    <FilterBar idPrefix="mp" q={q} onQ={setQ} status={status} onStatus={setStatus} label="Tìm theo tên việc"
      options={Object.fromEntries(Object.entries(allStatuses.proposal).map(([k, v]) => [k, v.label]))} />
    {shown.length === 0 && <EmptyState title="Không có báo giá phù hợp" description="Thử đổi từ khóa hoặc trạng thái." />}
    <ul className="flex flex-col gap-3">
      {shown.map((p) => (
        <li key={p.id}><Card interactive className="group">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <Link href={`/jobs/${p.job_id}`} className="font-semibold text-text-primary after:absolute after:inset-0 after:rounded-xl group-hover:text-primary">{p.job_title}</Link>
            <StatusBadge kind="proposal" value={p.status} />
          </div>
          <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-text-secondary">
            <span>Giá chào <MoneyAmount amount={Number(p.bid_amount)} className="font-semibold text-text-primary" /></span>
            <span>Gửi ngày {formatDate(p.created_at)}</span>
          </p>
          <p className="mt-3 line-clamp-3 whitespace-pre-wrap text-sm text-text-secondary">{p.cover_letter}</p>
          {['submitted', 'shortlisted'].includes(p.status) && (
            <div className="relative mt-3">
              <Button variant="secondary" size="sm" loading={busyId === p.id} onClick={() => withdraw(p)} aria-label={`Rút báo giá cho việc ${p.job_title}`}>Rút báo giá</Button>
            </div>
          )}
        </Card></li>
      ))}
    </ul>
    </div>
  );
}
