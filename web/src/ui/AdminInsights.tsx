'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { call } from '@/lib/client';
import { items } from '@/lib/safe';
import { formatDate } from '@/lib/format';
import { Card, CardHeader } from './Card';
import { MoneyAmount } from './MoneyAmount';

interface Ledger { balanced: boolean; items: { account: string; currency: string; balance: number }[] }
const ACC: Record<string, string> = { client: 'Khách hàng', escrow: 'Ký quỹ', freelancer: 'Freelancer', platform_fee: 'Phí nền tảng', refund: 'Hoàn tiền' };

/** Vận hành: đăng ký mới, sổ cái, giai đoạn kẹt, việc ế, người dùng lâu không đăng nhập, quốc gia. */
export function AdminInsights() {
  const [sign, setSign] = useState<{ day: string; clients: number; freelancers: number }[]>([]);
  const [led, setLed] = useState<Ledger | null>(null);
  const [stuck, setStuck] = useState<{ milestone_id: string; contract_id: string; job_title: string; title: string; days_overdue: number; amount: number }[]>([]);
  const [stale, setStale] = useState<{ id: string; title: string; client_name: string; created_at: string }[]>([]);
  const [inactive, setInactive] = useState<{ id: string; full_name: string; role: string }[]>([]);
  const [ctry, setCtry] = useState<{ country_code: string; total: number }[]>([]);
  useEffect(() => {
    const ok = (p: Promise<unknown>, f: (v: unknown) => void) => p.then(f).catch(() => undefined);
    ok(call('GET /admin/stats/signups'), (v) => setSign(items(v)));
    ok(call('GET /admin/ledger/summary'), (v) => setLed(Array.isArray((v as Ledger)?.items) ? (v as Ledger) : null));
    ok(call('GET /admin/milestones/stuck'), (v) => setStuck(items(v)));
    ok(call('GET /admin/stale-jobs'), (v) => setStale(items(v)));
    ok(call('GET /admin/inactive-users'), (v) => setInactive(items(v)));
    ok(call('GET /admin/countries'), (v) => setCtry(items(v)));
  }, []);
  const total = sign.reduce((a, d) => a + d.clients + d.freelancers, 0);
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Card><CardHeader title="Đăng ký 30 ngày qua" /><p className="text-2xl font-bold tabular-nums">{total}</p><p className="text-sm text-text-secondary">{sign.reduce((a, d) => a + d.clients, 0)} khách hàng · {sign.reduce((a, d) => a + d.freelancers, 0)} freelancer</p></Card>
      {led && (
        <Card>
          <CardHeader title="Sổ cái" description={led.balanced ? 'Cân bằng (tổng bằng 0)' : 'LỆCH — cần kiểm tra ngay'} />
          <ul className="flex flex-col gap-1 text-sm">{led.items.map((i) => <li key={`${i.account}${i.currency}`} className="flex justify-between"><span>{ACC[i.account] ?? i.account}</span><MoneyAmount amount={i.balance} currency={i.currency} /></li>)}</ul>
        </Card>
      )}
      <Card><CardHeader title="Giai đoạn quá hạn" description="Quá hạn hơn 7 ngày" />
        {stuck.length === 0 ? <p className="text-sm text-text-secondary">Không có.</p> : <ul className="flex flex-col gap-1 text-sm">{stuck.slice(0, 8).map((s) => <li key={s.milestone_id}><Link href={`/contracts/${s.contract_id}`} className="text-primary hover:underline">{s.job_title} — {s.title}</Link> <span className="text-text-secondary">· quá {s.days_overdue} ngày</span></li>)}</ul>}
      </Card>
      <Card><CardHeader title="Việc đăng lâu chưa có báo giá" description="Hơn 30 ngày" />
        {stale.length === 0 ? <p className="text-sm text-text-secondary">Không có.</p> : <ul className="flex flex-col gap-1 text-sm">{stale.slice(0, 8).map((j) => <li key={j.id}><Link href={`/jobs/${j.id}`} className="text-primary hover:underline">{j.title}</Link> <span className="text-text-secondary">· {j.client_name} · {formatDate(j.created_at)}</span></li>)}</ul>}
      </Card>
      <Card><CardHeader title="Lâu không đăng nhập" description="Hơn 30 ngày" />
        {inactive.length === 0 ? <p className="text-sm text-text-secondary">Không có.</p> : <ul className="flex flex-col gap-1 text-sm">{inactive.slice(0, 8).map((u) => <li key={u.id}><Link href={`/admin/users/${u.id}`} className="text-primary hover:underline">{u.full_name}</Link> <span className="text-text-secondary">· {u.role}</span></li>)}</ul>}
      </Card>
      <Card><CardHeader title="Theo quốc gia" />
        {ctry.length === 0 ? <p className="text-sm text-text-secondary">Chưa có dữ liệu.</p> : <ul className="flex flex-wrap gap-2 text-sm">{ctry.map((c) => <li key={c.country_code} className="rounded-full bg-bg-subtle px-3 py-1">{c.country_code} · {c.total}</li>)}</ul>}
      </Card>
    </div>
  );
}
