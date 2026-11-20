'use client';
import { useEffect, useState } from 'react';
import { call } from '@/lib/client';
import { items, n } from '@/lib/safe';
import { currentRole, type Role } from '@/lib/session';
import { Card, CardHeader } from './Card';
import { MoneyAmount } from './MoneyAmount';

function Stat({ label, value }: { label: string; value: React.ReactNode }) {
  return <div className="flex flex-col"><dt className="text-sm text-text-secondary">{label}</dt><dd className="text-lg font-semibold text-text-primary tabular-nums">{value}</dd></div>;
}
type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : null);

/** Triển vọng: dự báo thu nhập và cơ hội (freelancer), phễu tuyển dụng và chi phí hợp đồng (khách hàng), kèm đánh giá nhận được. */
export function OutlookView() {
  const [role, setRole] = useState<Role | null>(null);
  const [fc, setFc] = useState<Obj | null>(null);
  const [opp, setOpp] = useState<Obj | null>(null);
  const [repeat, setRepeat] = useState<{ client_id: string; full_name: string; contracts: number }[]>([]);
  const [funnel, setFunnel] = useState<Obj | null>(null);
  const [tth, setTth] = useState<Obj | null>(null);
  const [cost, setCost] = useState<{ contract_id: string; title: string; percent: number; total: number }[]>([]);
  const [rating, setRating] = useState<{ total: number; avg: number; items: { stars: number; total: number }[] } | null>(null);
  const [quiet, setQuiet] = useState<{ contract_id: string; title: string }[]>([]);
  useEffect(() => {
    const r = currentRole(); setRole(r);
    const ok = (p: Promise<unknown>, f: (v: unknown) => void) => p.then(f).catch(() => undefined);
    ok(call('GET /me/reviews/breakdown'), (v) => { const o = obj(v); setRating(o && Array.isArray(o.items) ? (o as unknown as NonNullable<typeof rating>) : null); });
    ok(call('GET /me/messages/unanswered'), (v) => setQuiet(items(v)));
    if (r === 'freelancer') {
      ok(call('GET /me/earnings/forecast'), (v) => setFc(obj(v)));
      ok(call('GET /me/opportunities'), (v) => setOpp(obj(v)));
      ok(call('GET /me/clients/repeat'), (v) => setRepeat(items(v)));
    } else if (r === 'client') {
      ok(call('GET /me/hiring/funnel'), (v) => setFunnel(obj(v)));
      ok(call('GET /me/hiring/time-to-hire'), (v) => setTth(obj(v)));
      ok(call('GET /me/contracts/cost-overview'), (v) => setCost(items(v)));
    }
  }, []);
  if (role !== 'client' && role !== 'freelancer') return null;
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {fc && <Card><CardHeader title="Dự báo thu nhập" description="Thực nhận sau phí, theo hạn giai đoạn" /><dl className="grid grid-cols-2 gap-3"><Stat label="Trong 30 ngày" value={<MoneyAmount amount={n(fc.within30)} />} /><Stat label="31–60 ngày" value={<MoneyAmount amount={n(fc.within60)} />} /><Stat label="61–90 ngày" value={<MoneyAmount amount={n(fc.within90)} />} /><Stat label="Chưa có hạn" value={<MoneyAmount amount={n(fc.noDueDate)} />} /></dl></Card>}
      {opp && <Card><CardHeader title="Cơ hội" /><dl className="grid grid-cols-3 gap-3"><Stat label="Việc khớp kỹ năng" value={n(opp.matching)} /><Stat label="Mới trong tuần" value={n(opp.newThisWeek)} /><Stat label="Lời mời chờ" value={n(opp.pendingInvites)} /></dl></Card>}
      {repeat.length > 0 && <Card><CardHeader title="Khách hàng quay lại" /><ul className="flex flex-col gap-2 text-sm">{repeat.map((c) => <li key={c.client_id}>{c.full_name} <span className="text-text-secondary">({c.contracts} hợp đồng)</span></li>)}</ul></Card>}
      {funnel && <Card><CardHeader title="Phễu tuyển dụng" /><dl className="grid grid-cols-4 gap-3"><Stat label="Việc đã đăng" value={n(funnel.jobs)} /><Stat label="Báo giá" value={n(funnel.proposals)} /><Stat label="Vào danh sách" value={n(funnel.shortlisted)} /><Stat label="Đã thuê" value={n(funnel.hired)} /></dl></Card>}
      {tth && n(tth.hires) > 0 && <Card><CardHeader title="Thời gian chốt hợp đồng" /><p className="text-sm text-text-secondary">Trung bình {n(tth.avgDays)} ngày từ lúc đăng việc, qua {n(tth.hires)} hợp đồng.</p></Card>}
      {cost.length > 0 && (
        <Card>
          <CardHeader title="Chi phí theo hợp đồng" description="Đã giải ngân trên tổng giá trị" />
          <ul className="flex flex-col gap-2 text-sm">{cost.slice(0, 8).map((c) => <li key={c.contract_id} className="flex justify-between gap-2"><span>{c.title}</span><span className="tabular-nums">{n(c.percent)}% · <MoneyAmount amount={n(c.total)} /></span></li>)}</ul>
        </Card>
      )}
      {rating && rating.total > 0 && (
        <Card>
          <CardHeader title="Đánh giá nhận được" description={`${rating.total} đánh giá · trung bình ${n(rating.avg)}/5`} />
          <ul className="flex flex-col gap-1 text-sm">{rating.items.map((r) => <li key={r.stars} className="flex justify-between"><span>{r.stars} sao</span><span className="tabular-nums">{n(r.total)}</span></li>)}</ul>
        </Card>
      )}
      {quiet.length > 0 && <Card><CardHeader title="Tin nhắn chưa trả lời" description="Bên kia nhắn cuối, đã hơn 24 giờ" /><ul className="flex flex-col gap-2 text-sm">{quiet.slice(0, 8).map((q) => <li key={q.contract_id}><a className="text-primary underline" href={`/contracts/${q.contract_id}`}>{q.title}</a></li>)}</ul></Card>}
    </div>
  );
}
