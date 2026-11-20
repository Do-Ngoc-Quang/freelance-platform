'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { call } from '@/lib/client';
import { items } from '@/lib/safe';
import { formatDate } from '@/lib/format';
import { currentRole, type Role } from '@/lib/session';
import { Card, CardHeader } from './Card';
import { EmptyState } from './EmptyState';
import { MoneyAmount } from './MoneyAmount';

interface MRow { milestone_id: string; title: string; amount: number; due_date: string | null; contract_id: string; job_title: string }
interface JRow { id: string; title: string; created_at: string }
interface PRow { id: string; job_id: string; job_title: string; bid_amount: number; created_at: string }

function Section({ title, rows, empty }: { title: string; rows: { key: string; href: string; label: string; extra?: React.ReactNode }[]; empty: string }) {
  return (
    <Card>
      <CardHeader title={title} description={rows.length ? `${rows.length} mục` : undefined} />
      {rows.length === 0 ? <p className="text-sm text-text-secondary">{empty}</p> : (
        <ul className="flex flex-col gap-2 text-sm">
          {rows.map((r) => <li key={r.key} className="flex flex-wrap items-center justify-between gap-2"><Link href={r.href} className="font-medium text-primary hover:underline">{r.label}</Link>{r.extra}</li>)}
        </ul>
      )}
    </Card>
  );
}

/** Việc cần làm ngay, theo vai trò: khách hàng duyệt/nạp tiền/việc chưa có báo giá; freelancer báo giá treo và lời mời. */
export function TasksView() {
  const [role, setRole] = useState<Role | null>(null);
  useEffect(() => setRole(currentRole()), []);
  const [a, setA] = useState<MRow[]>([]); const [f, setF] = useState<MRow[]>([]); const [s, setS] = useState<JRow[]>([]);
  const [ag, setAg] = useState<PRow[]>([]); const [inv, setInv] = useState(0); const [done, setDone] = useState(false);
  useEffect(() => {
    if (!role) return;
    const fin = () => setDone(true);
    if (role === 'client') {
      Promise.all([call('GET /me/milestones/awaiting-approval'), call('GET /me/milestones/awaiting-funding'), call('GET /me/jobs/stale')])
        .then(([x, y, z]) => { setA(items(x)); setF(items(y)); setS(items(z)); }).catch(() => undefined).finally(fin);
    } else if (role === 'freelancer') {
      Promise.all([call('GET /me/proposals/aging'), call('GET /me/invites/summary')])
        .then(([x, y]) => { setAg(items(x)); setInv(typeof (y as { pending?: unknown })?.pending === 'number' ? (y as { pending: number }).pending : 0); }).catch(() => undefined).finally(fin);
    } else fin();
  }, [role]);
  if (!done) return null;
  if (role !== 'client' && role !== 'freelancer') return <EmptyState title="Không có việc cần làm" description="Mục này dành cho khách hàng và freelancer." />;
  const mrow = (m: MRow) => ({ key: m.milestone_id, href: `/contracts/${m.contract_id}`, label: `${m.job_title} — ${m.title}`,
    extra: <span className="text-text-secondary"><MoneyAmount amount={m.amount} />{m.due_date ? ` · hạn ${formatDate(m.due_date)}` : ''}</span> });
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {role === 'client' ? (
        <>
          <Section title="Chờ bạn duyệt" rows={a.map(mrow)} empty="Không có bài nộp nào đang chờ duyệt." />
          <Section title="Chờ bạn nạp tiền" rows={f.map(mrow)} empty="Không có giai đoạn nào chờ nạp tiền." />
          <Section title="Việc chưa có báo giá" rows={s.map((j) => ({ key: j.id, href: `/jobs/${j.id}`, label: j.title, extra: <span className="text-text-secondary">đăng {formatDate(j.created_at)}</span> }))} empty="Mọi việc đang mở đều đã có báo giá." />
        </>
      ) : (
        <>
          <Section title="Báo giá chưa có phản hồi" rows={ag.map((p) => ({ key: p.id, href: `/jobs/${p.job_id}`, label: p.job_title, extra: <span className="text-text-secondary"><MoneyAmount amount={p.bid_amount} /> · gửi {formatDate(p.created_at)}</span> }))} empty="Không có báo giá nào đang chờ lâu." />
          <Section title="Lời mời báo giá" rows={inv ? [{ key: 'inv', href: '/invites', label: `${inv} lời mời đang chờ bạn` }] : []} empty="Không có lời mời nào đang chờ." />
        </>
      )}
    </div>
  );
}
