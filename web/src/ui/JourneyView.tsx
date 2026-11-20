'use client';
import { useEffect, useState } from 'react';
import { call } from '@/lib/client';
import { items, n } from '@/lib/safe';
import { currentRole, type Role } from '@/lib/session';
import { Card, CardHeader } from './Card';
import { MoneyAmount } from './MoneyAmount';

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : null);

/** Hành trình của tôi: giai đoạn sắp đến hạn, tiền theo tháng, đánh giá, tranh chấp; kèm số liệu riêng từng vai trò. */
export function JourneyView() {
  const [role, setRole] = useState<Role | null>(null);
  const [upcoming, setUpcoming] = useState<{ milestone_id: string; contract_id: string; title: string; due_date: string; amount: number }[]>([]);
  const [byMonth, setByMonth] = useState<{ month: string; amount: number }[]>([]);
  const [given, setGiven] = useState<Obj | null>(null);
  const [recent, setRecent] = useState<{ id: string; rating: number; comment: string | null }[]>([]);
  const [disputes, setDisputes] = useState<Obj | null>(null);
  const [longest, setLongest] = useState<{ contract_id: string; title: string; days: number }[]>([]);
  const [stale, setStale] = useState<{ proposal_id: string; title: string; days: number }[]>([]);
  const [rate, setRate] = useState<Obj | null>(null);
  const [openBySkill, setOpenBySkill] = useState<{ skill: string; open_jobs: number }[]>([]);
  const [waiting, setWaiting] = useState<{ job_id: string; title: string; waiting: number }[]>([]);
  const [conv, setConv] = useState<Obj | null>(null);
  const [quarters, setQuarters] = useState<{ quarter: string; funded?: number; net?: number }[]>([]);
  useEffect(() => {
    const r = currentRole(); setRole(r);
    const ok = (p: Promise<unknown>, f: (v: unknown) => void) => p.then(f).catch(() => undefined);
    ok(call('GET /me/milestones/upcoming'), (v) => setUpcoming(items(v)));
    ok(call('GET /me/milestones/amounts-by-month'), (v) => setByMonth(items(v)));
    ok(call('GET /me/reviews/given-summary'), (v) => setGiven(obj(v)));
    ok(call('GET /me/reviews/recent'), (v) => setRecent(items(v)));
    ok(call('GET /me/disputes/history'), (v) => setDisputes(obj(v)));
    ok(call('GET /me/contracts/longest'), (v) => setLongest(items(v)));
    if (r === 'freelancer') {
      ok(call('GET /me/proposals/stale'), (v) => setStale(items(v)));
      ok(call('GET /me/rate/position'), (v) => setRate(obj(v)));
      ok(call('GET /me/jobs/open-by-skill'), (v) => setOpenBySkill(items(v)));
      ok(call('GET /me/earnings/by-quarter'), (v) => setQuarters(items(v)));
    } else if (r === 'client') {
      ok(call('GET /me/proposals/unreviewed'), (v) => setWaiting(items(v)));
      ok(call('GET /me/jobs/conversion'), (v) => setConv(obj(v)));
      ok(call('GET /me/spending/by-quarter'), (v) => setQuarters(items(v)));
    }
  }, []);
  const Row = ({ k, v }: { k: string; v: React.ReactNode }) => <li className="flex justify-between gap-2"><span>{k}</span><span className="tabular-nums">{v}</span></li>;
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {upcoming.length > 0 && <Card><CardHeader title="Giai đoạn sắp đến hạn" description="30 ngày tới" /><ul className="flex flex-col gap-1 text-sm">{upcoming.slice(0, 8).map((m) => <li key={m.milestone_id} className="flex justify-between gap-2"><a className="text-primary underline" href={`/contracts/${m.contract_id}`}>{m.title}</a><span className="tabular-nums">{String(m.due_date).slice(0, 10)} · <MoneyAmount amount={n(m.amount)} /></span></li>)}</ul></Card>}
      {byMonth.length > 0 && <Card><CardHeader title="Tiền đến hạn theo tháng" /><ul className="flex flex-col gap-1 text-sm">{byMonth.map((m) => <Row key={m.month} k={m.month} v={<MoneyAmount amount={n(m.amount)} />} />)}</ul></Card>}
      {longest.length > 0 && <Card><CardHeader title="Hợp đồng chạy lâu nhất" /><ul className="flex flex-col gap-1 text-sm">{longest.map((c) => <Row key={c.contract_id} k={c.title} v={`${n(c.days)} ngày`} />)}</ul></Card>}
      {given && n(given.total) > 0 && <Card><CardHeader title="Đánh giá tôi đã cho" description={`${n(given.total)} đánh giá · trung bình ${n(given.avg)}★ · ${n(given.low)} đánh giá 1–2 sao`} /></Card>}
      {recent.length > 0 && <Card><CardHeader title="Đánh giá nhận gần đây" /><ul className="flex flex-col gap-1 text-sm">{recent.map((r) => <li key={r.id}>{n(r.rating)}★ {r.comment ?? ''}</li>)}</ul></Card>}
      {disputes && n(disputes.total) > 0 && <Card><CardHeader title="Lịch sử tranh chấp" description={`${n(disputes.total)} tranh chấp`} /></Card>}
      {role === 'freelancer' && stale.length > 0 && <Card><CardHeader title="Báo giá chưa có phản hồi" /><ul className="flex flex-col gap-1 text-sm">{stale.slice(0, 8).map((s) => <Row key={s.proposal_id} k={s.title} v={`${n(s.days)} ngày`} />)}</ul></Card>}
      {role === 'freelancer' && rate && typeof rate.percentile === 'number' && <Card><CardHeader title="Giá giờ so với người cùng kỹ năng" description={`Cao hơn ${rate.percentile}% trong ${n(rate.peers)} freelancer`} /></Card>}
      {role === 'freelancer' && openBySkill.length > 0 && <Card><CardHeader title="Việc đang mở theo kỹ năng của tôi" /><ul className="flex flex-col gap-1 text-sm">{openBySkill.slice(0, 8).map((s) => <Row key={s.skill} k={s.skill} v={n(s.open_jobs)} />)}</ul></Card>}
      {role === 'client' && waiting.length > 0 && <Card><CardHeader title="Báo giá đang chờ bạn" /><ul className="flex flex-col gap-1 text-sm">{waiting.slice(0, 8).map((w) => <li key={w.job_id}><a className="text-primary underline" href={`/jobs/${w.job_id}`}>{w.title}</a> · {n(w.waiting)}</li>)}</ul></Card>}
      {role === 'client' && conv && n(conv.jobs) > 0 && <Card><CardHeader title="Từ việc đến hợp đồng" description={`${n(conv.jobs)} việc · ${n(conv.proposalRate)}% có báo giá · ${n(conv.hireRate)}% đã thuê`} /></Card>}
      {quarters.length > 0 && <Card><CardHeader title={role === 'client' ? 'Nạp tiền theo quý' : 'Thực nhận theo quý'} /><ul className="flex flex-col gap-1 text-sm">{quarters.map((q) => <Row key={q.quarter} k={q.quarter} v={<MoneyAmount amount={n(q.funded ?? q.net)} />} />)}</ul></Card>}
    </div>
  );
}
