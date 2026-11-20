'use client';
import { useEffect, useState } from 'react';
import { call } from '@/lib/client';
import { items, n } from '@/lib/safe';
import { currentRole, type Role } from '@/lib/session';
import { Card, CardHeader } from './Card';
import { MoneyAmount } from './MoneyAmount';

interface Person { id: string; name: string; amount: number; contracts: number }
const YEAR = new Date().getFullYear();

function Stat({ label, value }: { label: string; value: React.ReactNode }) {
  return <div className="flex flex-col"><dt className="text-sm text-text-secondary">{label}</dt><dd className="text-lg font-semibold text-text-primary tabular-nums">{value}</dd></div>;
}

/** Thu chi chi tiết theo vai trò: theo tháng, theo đối tác, thuế năm, tiền dự kiến, so giá và kỹ năng cần học. */
export function InsightsView() {
  const [role, setRole] = useState<Role | null>(null);
  const [months, setMonths] = useState<{ month: string; amount: number }[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [tax, setTax] = useState<Record<string, number> | null>(null);
  const [exp, setExp] = useState<{ total: number; expectedNet: number } | null>(null);
  const [bud, setBud] = useState<{ pendingFunding: number; inEscrow: number; released: number } | null>(null);
  const [rate, setRate] = useState<{ myRate: number | null; peers: number; average: number | null; percentile: number | null } | null>(null);
  const [gaps, setGaps] = useState<{ name: string; open_jobs: number }[]>([]);
  useEffect(() => {
    const r = currentRole(); setRole(r);
    const ok = <T,>(p: Promise<unknown>, f: (v: T) => void) => p.then((v) => f(v as T)).catch(() => undefined);
    ok(call('GET /me/tax-summary', { query: { year: YEAR } }), (v: Record<string, number>) => setTax(typeof v?.year === 'number' ? v : null));
    if (r === 'freelancer') {
      ok(call('GET /me/earnings/monthly'), (v) => setMonths(items(v)));
      ok(call('GET /me/earnings/by-client'), (v) => setPeople(items<{ client_id: string; full_name: string; amount: number; contracts: number }>(v).map((x) => ({ id: x.client_id, name: x.full_name, amount: x.amount, contracts: x.contracts }))));
      ok(call('GET /me/payments/expected'), (v: { total: number; expectedNet: number }) => setExp(typeof v?.total === 'number' ? v : null));
      ok(call('GET /me/rate-benchmark'), (v: NonNullable<typeof rate>) => setRate(typeof v?.peers === 'number' ? v : null));
      ok(call('GET /me/skills/gaps'), (v) => setGaps(items(v)));
    } else if (r === 'client') {
      ok(call('GET /me/spending/by-freelancer'), (v) => setPeople(items<{ freelancer_id: string; full_name: string; amount: number; contracts: number }>(v).map((x) => ({ id: x.freelancer_id, name: x.full_name, amount: x.amount, contracts: x.contracts }))));
      ok(call('GET /me/budget-summary'), (v: NonNullable<typeof bud>) => setBud(typeof v?.inEscrow === 'number' ? v : null));
    }
  }, []);
  if (role !== 'client' && role !== 'freelancer') return null;
  const peak = Math.max(1, ...months.map((m) => m.amount));
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {tax && (
        <Card>
          <CardHeader title={`Tổng hợp năm ${YEAR}`} description="Dùng để kê khai thuế" />
          <dl className="grid grid-cols-3 gap-3">
            {role === 'freelancer'
              ? <><Stat label="Thu nhập gộp" value={<MoneyAmount amount={n(tax.gross)} />} /><Stat label="Phí nền tảng" value={<MoneyAmount amount={n(tax.fees)} />} /><Stat label="Thực nhận" value={<MoneyAmount amount={n(tax.net)} />} /></>
              : <><Stat label="Đã nạp" value={<MoneyAmount amount={n(tax.funded)} />} /><Stat label="Đã hoàn" value={<MoneyAmount amount={n(tax.refunded)} />} /><Stat label="Chi thực" value={<MoneyAmount amount={n(tax.netSpent)} />} /></>}
          </dl>
        </Card>
      )}
      {exp && <Card><CardHeader title="Tiền dự kiến nhận" description="Từ giai đoạn đang làm và chờ duyệt" /><dl className="grid grid-cols-2 gap-3"><Stat label="Tổng giá trị" value={<MoneyAmount amount={exp.total} />} /><Stat label="Ước tính sau phí" value={<MoneyAmount amount={exp.expectedNet} />} /></dl></Card>}
      {bud && <Card><CardHeader title="Ngân sách hợp đồng" /><dl className="grid grid-cols-3 gap-3"><Stat label="Chờ nạp" value={<MoneyAmount amount={bud.pendingFunding} />} /><Stat label="Đang ký quỹ" value={<MoneyAmount amount={bud.inEscrow} />} /><Stat label="Đã giải ngân" value={<MoneyAmount amount={bud.released} />} /></dl></Card>}
      {months.length > 0 && (
        <Card>
          <CardHeader title="Thu nhập theo tháng" />
          <ul className="flex flex-col gap-2 text-sm">
            {months.map((m) => (
              <li key={m.month} className="flex items-center gap-3"><span className="w-20 text-text-secondary">{m.month}</span>
                <span aria-hidden="true" className="h-2 rounded bg-primary" style={{ width: `${Math.round((m.amount / peak) * 100)}%`, minWidth: 4 }} /><MoneyAmount amount={m.amount} /></li>
            ))}
          </ul>
        </Card>
      )}
      {people.length > 0 && (
        <Card>
          <CardHeader title={role === 'freelancer' ? 'Thu nhập theo khách hàng' : 'Chi theo freelancer'} />
          <ul className="flex flex-col gap-2 text-sm">{people.slice(0, 10).map((p) => <li key={p.id} className="flex justify-between gap-2"><span>{p.name} <span className="text-text-secondary">({p.contracts} hợp đồng)</span></span><MoneyAmount amount={p.amount} /></li>)}</ul>
        </Card>
      )}
      {rate && rate.myRate !== null && rate.peers > 0 && (
        <Card>
          <CardHeader title="Giá theo giờ so với thị trường" description={`${rate.peers} freelancer cùng kỹ năng`} />
          <p className="text-sm text-text-secondary">Giá của bạn <MoneyAmount amount={rate.myRate} /> · trung bình <MoneyAmount amount={n(rate.average)} /> · cao hơn {n(rate.percentile)}% đồng nghiệp.</p>
        </Card>
      )}
      {gaps.length > 0 && (
        <Card>
          <CardHeader title="Kỹ năng đang được tìm" description="Việc đang mở cần mà hồ sơ bạn chưa có" />
          <ul className="flex flex-wrap gap-2 text-sm">{gaps.map((g) => <li key={g.name} className="rounded-full bg-bg-subtle px-3 py-1">{g.name} · {g.open_jobs} việc</li>)}</ul>
        </Card>
      )}
    </div>
  );
}
