'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ApiError } from '@/lib/api';
import { call } from '@/lib/client';
import { nextAction } from '@/lib/contract-actions';
import { formatDate } from '@/lib/format';
import { currentRole, type Role } from '@/lib/session';
import type { Contract } from '@/lib/types';
import { Card } from './Card';
import { EmptyState } from './EmptyState';
import { MoneyAmount } from './MoneyAmount';
import { Skeleton } from './Skeleton';
import { Toast } from './Toast';

/** Việc cần xử lý của vai trò hiện tại, gom từ các milestone của mọi hợp đồng. */
export function pendingTasks(role: Role | null, contracts: Contract[]) {
  return contracts.flatMap((c) => (c.milestones ?? []).flatMap((m) => {
    const a = nextAction(role, m.status);
    return a ? [{ contractId: c.id, milestoneId: m.id, title: m.title, amount: Number(m.amount), label: a.label }] : [];
  }));
}

export function DashboardView() {
  const [role, setRole] = useState<Role | null>(null);
  const [contracts, setContracts] = useState<Contract[] | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    const r = currentRole();
    setRole(r);
    if (!r) { setErr('Bạn cần đăng nhập để xem tổng quan.'); return; }
    call<Contract[]>('GET /contracts')
      .then((list) => Promise.all(list.map((c) => call<Contract>('GET /contracts/{id}', { params: { id: c.id } }))))
      .then(setContracts)
      .catch((e) => setErr(e instanceof ApiError ? e.message : 'Không kết nối được máy chủ'));
  }, []);

  if (err) return <div className="flex flex-col gap-3"><Toast kind="danger" message={err} /><Link href="/login" className="text-primary underline">Đăng nhập</Link></div>;
  if (!contracts) return <Skeleton className="h-40 w-full" />;
  const tasks = pendingTasks(role, contracts);
  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <section aria-labelledby="todo">
        <h2 id="todo" className="mb-3 text-lg font-semibold text-text-primary">Cần xử lý</h2>
        {tasks.length === 0 ? <EmptyState title="Không có việc cần xử lý" description="Khi có milestone cần bạn nạp, nộp hoặc duyệt, chúng sẽ hiện ở đây." /> : (
          <ul className="flex flex-col gap-2">
            {tasks.map((t) => (
              <li key={t.milestoneId}><Card>
                <Link href={`/contracts/${t.contractId}`} className="font-medium text-primary underline">{t.title}</Link>
                <span className="ml-2 text-sm text-text-secondary"><MoneyAmount amount={t.amount} /> · {t.label}</span>
              </Card></li>
            ))}
          </ul>
        )}
      </section>
      <section aria-labelledby="contracts">
        <h2 id="contracts" className="mb-3 text-lg font-semibold text-text-primary">Hợp đồng</h2>
        {contracts.length === 0 ? <EmptyState title="Chưa có hợp đồng" description="Hợp đồng được tạo khi client nhận một proposal." /> : (
          <ul className="flex flex-col gap-2">
            {contracts.map((c) => (
              <li key={c.id}><Card>
                <Link href={`/contracts/${c.id}`} className="font-medium text-primary underline">Hợp đồng {c.id.slice(0, 8)}</Link>
                <span className="ml-2 text-sm text-text-secondary">{c.milestones?.length ?? 0} milestone · tạo {formatDate(c.created_at)}</span>
              </Card></li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
