'use client';
import { useEffect, useState } from 'react';
import { call } from '@/lib/client';
import { items, n } from '@/lib/safe';
import { currentRole, type Role } from '@/lib/session';
import { Card, CardHeader } from './Card';
import { MoneyAmount } from './MoneyAmount';

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : null);

/** Chất lượng làm việc: giai đoạn quá hạn, đánh giá chờ trả lời, chỉnh sửa, đối tác; kèm số liệu riêng từng vai trò. */
export function QualityView() {
  const [role, setRole] = useState<Role | null>(null);
  const [overdue, setOverdue] = useState<{ milestone_id: string; contract_id: string; title: string; days_late: number; amount: number }[]>([]);
  const [awaiting, setAwaiting] = useState<{ id: string; rating: number; comment: string | null }[]>([]);
  const [rev, setRev] = useState<Obj | null>(null);
  const [peers, setPeers] = useState<{ id: string; full_name: string; contracts: number }[]>([]);
  const [bid, setBid] = useState<Obj | null>(null);
  const [speed, setSpeed] = useState<Obj | null>(null);
  const [bySkill, setBySkill] = useState<{ skill: string; gross: number }[]>([]);
  const [counts, setCounts] = useState<{ job_id: string; title: string; proposals: number }[]>([]);
  const [acc, setAcc] = useState<Obj | null>(null);
  const [hires, setHires] = useState<{ skill: string; contracts: number }[]>([]);
  useEffect(() => {
    const r = currentRole(); setRole(r);
    const ok = (p: Promise<unknown>, f: (v: unknown) => void) => p.then(f).catch(() => undefined);
    ok(call('GET /me/milestones/overdue'), (v) => setOverdue(items(v)));
    ok(call('GET /me/reviews/awaiting-reply'), (v) => setAwaiting(items(v)));
    ok(call('GET /me/revisions/summary'), (v) => setRev(obj(v)));
    ok(call('GET /me/counterparts'), (v) => setPeers(items(v)));
    if (r === 'freelancer') {
      ok(call('GET /me/proposals/bid-ratio'), (v) => setBid(obj(v)));
      ok(call('GET /me/proposals/speed'), (v) => setSpeed(obj(v)));
      ok(call('GET /me/earnings/by-skill'), (v) => setBySkill(items(v)));
    } else if (r === 'client') {
      ok(call('GET /me/jobs/proposal-counts'), (v) => setCounts(items(v)));
      ok(call('GET /me/budget/accuracy'), (v) => setAcc(obj(v)));
      ok(call('GET /me/hires/by-skill'), (v) => setHires(items(v)));
    }
  }, []);
  const Row = ({ k, v }: { k: string; v: React.ReactNode }) => <li className="flex justify-between gap-2"><span>{k}</span><span className="tabular-nums">{v}</span></li>;
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {overdue.length > 0 && <Card><CardHeader title="Giai đoạn quá hạn" /><ul className="flex flex-col gap-1 text-sm">{overdue.slice(0, 8).map((o) => <li key={o.milestone_id} className="flex justify-between gap-2"><a className="text-primary underline" href={`/contracts/${o.contract_id}`}>{o.title}</a><span className="tabular-nums">trễ {n(o.days_late)} ngày · <MoneyAmount amount={n(o.amount)} /></span></li>)}</ul></Card>}
      {awaiting.length > 0 && <Card><CardHeader title="Đánh giá chờ bạn trả lời" description={`${awaiting.length} đánh giá`} /><ul className="flex flex-col gap-1 text-sm">{awaiting.slice(0, 6).map((a) => <li key={a.id}>{n(a.rating)}★ {a.comment ?? ''}</li>)}</ul></Card>}
      {rev && n(rev.milestones) > 0 && <Card><CardHeader title="Yêu cầu chỉnh sửa" description={`${n(rev.withRevisions)}/${n(rev.milestones)} giai đoạn (${n(rev.rate)}%)`} /></Card>}
      {peers.length > 0 && <Card><CardHeader title="Người đã làm việc cùng" /><ul className="flex flex-col gap-1 text-sm">{peers.slice(0, 8).map((p) => <Row key={p.id} k={p.full_name} v={`${n(p.contracts)} hợp đồng`} />)}</ul></Card>}
      {role === 'freelancer' && bid && n(bid.total) > 0 && <Card><CardHeader title="Giá chào so với ngân sách" description={`Trung bình ${n(bid.avgRatioPercent)}% · thấp hơn ${n(bid.below)}, cao hơn ${n(bid.above)}`} /></Card>}
      {role === 'freelancer' && speed && n(speed.total) > 0 && <Card><CardHeader title="Tốc độ báo giá" description={`Trung bình ${n(speed.avgHours)} giờ · ${n(speed.within24h)} báo giá trong 24 giờ`} /></Card>}
      {role === 'freelancer' && bySkill.length > 0 && <Card><CardHeader title="Thu nhập gộp theo kỹ năng" /><ul className="flex flex-col gap-1 text-sm">{bySkill.slice(0, 8).map((s) => <Row key={s.skill} k={s.skill} v={<MoneyAmount amount={n(s.gross)} />} />)}</ul></Card>}
      {role === 'client' && counts.length > 0 && <Card><CardHeader title="Việc đang mở" /><ul className="flex flex-col gap-1 text-sm">{counts.slice(0, 8).map((c) => <Row key={c.job_id} k={c.title} v={`${n(c.proposals)} báo giá`} />)}</ul></Card>}
      {role === 'client' && acc && typeof acc.avgDiffPercent === 'number' && <Card><CardHeader title="Chi so với ngân sách" description={`Chênh lệch trung bình ${acc.avgDiffPercent}%`} /></Card>}
      {role === 'client' && hires.length > 0 && <Card><CardHeader title="Kỹ năng đã thuê" /><ul className="flex flex-col gap-1 text-sm">{hires.slice(0, 8).map((h) => <Row key={h.skill} k={h.skill} v={n(h.contracts)} />)}</ul></Card>}
    </div>
  );
}
