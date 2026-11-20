'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ApiError } from '@/lib/api';
import { call } from '@/lib/client';
import { nextAction } from '@/lib/contract-actions';
import { formatDate } from '@/lib/format';
import { filterBy } from '@/lib/filters';
import { currentRole, type Role } from '@/lib/session';
import type { Contract } from '@/lib/types';
import { ButtonLink } from './Button';
import { Card, CardHeader } from './Card';
import { PendingReviews } from './PendingReviews';
import { EmptyState } from './EmptyState';
import { FilterBar } from './FilterBar';
import { ChevronRight, CircleAlert, FolderKanban, Plus, Search, ShieldCheck, Wallet } from './icons';
import { MoneyAmount } from './MoneyAmount';
import { PageHeader } from './PageHeader';
import { Progress } from './Progress';
import { Skeleton } from './Skeleton';
import { StatCard } from './StatCard';
import { Toast } from './Toast';

/** Việc cần xử lý của vai trò hiện tại, gom từ các milestone của mọi hợp đồng. */
export function pendingTasks(role: Role | null, contracts: Contract[]) {
  return contracts.filter((c) => c.status === 'active').flatMap((c) => (c.milestones ?? []).flatMap((m) => {
    const a = nextAction(role, m.status);
    return a ? [{ contractId: c.id, milestoneId: m.id, title: m.title, amount: Number(m.amount), label: a.label }] : [];
  }));
}

/** Tổng tiền theo nhóm trạng thái milestone (chỉ để hiển thị). */
export function moneySummary(contracts: Contract[]) {
  let held = 0, released = 0;
  for (const c of contracts) for (const m of c.milestones ?? []) {
    const a = Number(m.amount);
    if (m.status === 'funded' || m.status === 'submitted' || m.status === 'disputed') held += a;
    if (m.status === 'released' || m.status === 'approved') released += a;
  }
  return { held, released, active: contracts.filter((c) => c.status === 'active').length };
}

export const CONTRACT_STATUS: Record<string, string> = { active: 'Đang thực hiện', completed: 'Đã hoàn thành', cancelled: 'Đã hủy', disputed: 'Đang tranh chấp' };

const done = (s: string) => s === 'released' || s === 'approved' || s === 'refunded';

export function DashboardView() {
  const [role, setRole] = useState<Role | null>(null);
  const [contracts, setContracts] = useState<Contract[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [cstatus, setCstatus] = useState('');

  useEffect(() => {
    const r = currentRole();
    setRole(r);
    if (!r) { setErr('Bạn cần đăng nhập để xem tổng quan.'); return; }
    call<Contract[]>('GET /contracts')
      .then((list) => Promise.all(list.map((c) => call<Contract>('GET /contracts/{id}', { params: { id: c.id } }))))
      .then(setContracts)
      .catch((e) => setErr(e instanceof ApiError ? e.message : 'Không kết nối được máy chủ'));
  }, []);

  const action = role === 'client'
    ? <ButtonLink href="/jobs/new"><Plus aria-hidden="true" />Đăng việc mới</ButtonLink>
    : role === 'freelancer' ? <ButtonLink href="/jobs"><Search aria-hidden="true" />Tìm việc</ButtonLink> : null;
  const header = <PageHeader title="Tổng quan" description="Việc cần làm và tình trạng các hợp đồng của bạn." actions={action} />;

  if (err) return <>{header}<div className="flex flex-col items-start gap-3"><Toast kind="danger" message={err} /><Link href="/login" className="font-medium text-primary underline">Đăng nhập</Link></div></>;
  if (!contracts) return (
    <>{header}
      <div aria-busy="true" className="flex flex-col gap-6">
        <div className="grid gap-4 sm:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-24" />)}</div>
        <Skeleton className="h-48 w-full" />
      </div>
    </>
  );
  const tasks = pendingTasks(role, contracts);
  const shown = filterBy(contracts, { q, status: cstatus }, { status: (c) => c.status, text: (c) => `${c.id.slice(0, 8)} ${(c.milestones ?? []).map((m) => m.title).join(' ')}` });
  const sum = moneySummary(contracts);
  return (
    <>
      {header}
      <div className="flex flex-col gap-6">
        <div className="grid gap-4 sm:grid-cols-3">
          <StatCard label="Hợp đồng đang chạy" value={sum.active} icon={<FolderKanban />} hint={`${contracts.length} hợp đồng tất cả`} />
          <StatCard label="Đang giữ an toàn" value={<MoneyAmount amount={sum.held} />} icon={<ShieldCheck />} tone="accent" hint="Đã nạp, chờ nộp hoặc duyệt" />
          <StatCard label={role === 'freelancer' ? 'Đã nhận' : 'Đã thanh toán'} value={<MoneyAmount amount={sum.released} />} icon={<Wallet />} tone="success" />
        </div>

        <div className="grid gap-6 lg:grid-cols-5">
          <section aria-labelledby="todo" className="lg:col-span-2">
            <Card>
              <CardHeader id="todo" title="Cần xử lý" description={tasks.length ? `${tasks.length} giai đoạn đang chờ bạn` : undefined} />
              {tasks.length === 0 ? <EmptyState title="Không có việc cần xử lý" description="Khi có giai đoạn cần bạn nạp, nộp hoặc duyệt, chúng sẽ hiện ở đây." /> : (
                <ul className="flex flex-col gap-2">
                  {tasks.map((t) => (
                    <li key={t.milestoneId}>
                      <Link href={`/contracts/${t.contractId}`} className="group flex items-center gap-3 rounded-lg border border-border-default p-3 transition-colors duration-fast hover:border-primary hover:bg-primary-soft">
                        <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-warning-soft text-on-warning-soft"><CircleAlert className="size-4" /></span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium text-text-primary">{t.title}</span>
                          <span className="block text-sm text-text-secondary"><MoneyAmount amount={t.amount} /> · {t.label}</span>
                        </span>
                        <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-text-placeholder group-hover:text-primary" />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
            <PendingReviews />
          </section>

          <section aria-labelledby="contracts" className="lg:col-span-3">
            <Card>
              <h2 id="contracts" className="mb-4 text-base font-semibold text-text-primary">Hợp đồng</h2>
              {contracts.length === 0 ? <EmptyState title="Chưa có hợp đồng" description="Hợp đồng được tạo khi khách hàng nhận một báo giá." /> : (<>
                <FilterBar idPrefix="ct" q={q} onQ={setQ} status={cstatus} onStatus={setCstatus} label="Tìm hợp đồng" options={CONTRACT_STATUS} />
                {shown.length === 0 && <EmptyState title="Không có hợp đồng phù hợp" description="Thử đổi từ khóa hoặc trạng thái." />}
                <ul className="flex flex-col divide-y divide-border-default">
                  {shown.map((c) => {
                    const ms = c.milestones ?? [];
                    const finished = ms.filter((m) => done(m.status)).length;
                    const total = ms.reduce((a, m) => a + Number(m.amount), 0);
                    return (
                      <li key={c.id} className="py-4 first:pt-0 last:pb-0">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <Link href={`/contracts/${c.id}`} className="font-semibold text-text-primary hover:text-primary hover:underline">Hợp đồng {c.id.slice(0, 8)}</Link>
                          <span className="text-sm font-semibold text-text-primary"><MoneyAmount amount={total} currency={c.currency} /></span>
                        </div>
                        <p className="mt-1 text-sm text-text-secondary">{ms.length} giai đoạn · tạo {formatDate(c.created_at)}</p>
                        <div className="mt-3 flex items-center gap-3">
                          <Progress value={finished} max={ms.length} label={`Tiến độ hợp đồng ${c.id.slice(0, 8)}`} />
                          <span className="shrink-0 text-xs font-medium tabular-nums text-text-secondary">{finished}/{ms.length} xong</span>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </>)}
            </Card>
          </section>
        </div>
      </div>
    </>
  );
}
