'use client';
import { useEffect, useState } from 'react';
import { call } from '@/lib/client';
import { items, n } from '@/lib/safe';
import { currentRole, type Role } from '@/lib/session';
import { Card, CardHeader } from './Card';

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : null);
const WEEKDAY = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
const STATUS: Record<string, string> = { active: 'Đang chạy', completed: 'Hoàn thành', cancelled: 'Đã huỷ', disputed: 'Tranh chấp' };
const BID: Record<string, string> = { under_5m: 'Dưới 5 triệu', '5m_20m': '5–20 triệu', '20m_50m': '20–50 triệu', over_50m: 'Từ 50 triệu' };

/** Nhịp làm việc của tôi: trạng thái hợp đồng, tin nhắn theo giờ/thứ, cân bằng trò chuyện; kèm số liệu riêng từng vai trò. */
export function RhythmView() {
  const [role, setRole] = useState<Role | null>(null);
  const [status, setStatus] = useState<{ status: string; total: number }[]>([]);
  const [hours, setHours] = useState<{ hour: number; total: number }[]>([]);
  const [days, setDays] = useState<{ weekday: number; total: number }[]>([]);
  const [balance, setBalance] = useState<Obj | null>(null);
  const [comment, setComment] = useState<Obj | null>(null);
  const [wins, setWins] = useState<{ band: string; total: number; accepted: number; percent: number }[]>([]);
  const [match, setMatch] = useState<Obj | null>(null);
  const [repeat, setRepeat] = useState<Obj | null>(null);
  const [bvb, setBvb] = useState<Obj | null>(null);
  const [fee, setFee] = useState<Obj | null>(null);
  const [mix, setMix] = useState<Obj | null>(null);
  const [skills, setSkills] = useState<{ name: string; jobs: number }[]>([]);
  useEffect(() => {
    const r = currentRole(); setRole(r);
    const ok = (p: Promise<unknown>, f: (v: unknown) => void) => p.then(f).catch(() => undefined);
    ok(call('GET /me/contracts/status-mix'), (v) => setStatus(items(v)));
    ok(call('GET /me/messages/hourly'), (v) => setHours(items(v)));
    ok(call('GET /me/messages/weekday'), (v) => setDays(items(v)));
    ok(call('GET /me/messages/balance'), (v) => setBalance(obj(v)));
    ok(call('GET /me/reviews/comment-rate'), (v) => setComment(obj(v)));
    if (r === 'freelancer') {
      ok(call('GET /me/proposals/win-by-band'), (v) => setWins(items(v)));
      ok(call('GET /me/jobs/skill-match'), (v) => setMatch(obj(v)));
      ok(call('GET /me/clients/new-vs-returning'), (v) => setRepeat(obj(v)));
    } else if (r === 'client') {
      ok(call('GET /me/proposals/bid-vs-budget'), (v) => setBvb(obj(v)));
      ok(call('GET /me/contracts/fee-summary'), (v) => setFee(obj(v)));
      ok(call('GET /me/freelancers/rating-mix'), (v) => setMix(obj(v)));
      ok(call('GET /me/jobs/skills-used'), (v) => setSkills(items(v)));
    }
  }, []);
  const Row = ({ k, v }: { k: string; v: React.ReactNode }) => <li className="flex justify-between gap-2"><span>{k}</span><span className="tabular-nums">{v}</span></li>;
  const busiestHour = hours.reduce<{ hour: number; total: number } | null>((b, h) => (n(h.total) > n(b?.total) ? h : b), null);
  const busiestDay = days.reduce<{ weekday: number; total: number } | null>((b, h) => (n(h.total) > n(b?.total) ? h : b), null);
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {status.some((s) => n(s.total) > 0) && <Card><CardHeader title="Hợp đồng theo trạng thái" /><ul className="flex flex-col gap-1 text-sm">{status.map((s) => <Row key={s.status} k={STATUS[s.status] ?? s.status} v={n(s.total)} />)}</ul></Card>}
      {(busiestHour || busiestDay) && <Card><CardHeader title="Nhịp trò chuyện" /><ul className="flex flex-col gap-1 text-sm">
        {busiestHour && <Row k="Giờ nhắn nhiều nhất" v={`${n(busiestHour.hour)}h`} />}
        {busiestDay && <Row k="Ngày nhắn nhiều nhất" v={WEEKDAY[n(busiestDay.weekday)] ?? '—'} />}
        {balance && <Row k="Đã gửi / nhận" v={`${n(balance.sent)} / ${n(balance.received)}`} />}
      </ul></Card>}
      {comment && n(comment.total) > 0 && <Card><CardHeader title="Đánh giá nhận được" /><ul className="flex flex-col gap-1 text-sm"><Row k="Có nhận xét" v={`${n(comment.withComment)} / ${n(comment.total)} (${n(comment.percent)}%)`} /></ul></Card>}
      {role === 'freelancer' && wins.some((w) => n(w.total) > 0) && <Card><CardHeader title="Báo giá được nhận theo mức chào" /><ul className="flex flex-col gap-1 text-sm">{wins.map((w) => <Row key={w.band} k={BID[w.band] ?? w.band} v={`${n(w.accepted)} / ${n(w.total)} (${n(w.percent)}%)`} />)}</ul></Card>}
      {role === 'freelancer' && match && <Card><CardHeader title="Việc khớp kỹ năng" /><ul className="flex flex-col gap-1 text-sm"><Row k="Đang mở khớp" v={n(match.matching)} /><Row k="Chưa báo giá" v={n(match.notBid)} /></ul></Card>}
      {role === 'freelancer' && repeat && n(repeat.firstTime) + n(repeat.returning) > 0 && <Card><CardHeader title="Khách hàng" /><ul className="flex flex-col gap-1 text-sm"><Row k="Lần đầu" v={n(repeat.firstTime)} /><Row k="Quay lại" v={`${n(repeat.returning)} (${n(repeat.returningPercent)}%)`} /></ul></Card>}
      {role === 'client' && bvb && n(bvb.proposals) > 0 && <Card><CardHeader title="Giá chào so với ngân sách" /><ul className="flex flex-col gap-1 text-sm"><Row k="Báo giá" v={n(bvb.proposals)} /><Row k="Tỷ lệ" v={bvb.ratioPercent == null ? '—' : `${n(bvb.ratioPercent)}%`} /></ul></Card>}
      {role === 'client' && fee && n(fee.contracts) > 0 && <Card><CardHeader title="Phí nền tảng" /><ul className="flex flex-col gap-1 text-sm"><Row k="Trung bình" v={`${(n(fee.avgBps) / 100).toFixed(1)}%`} /><Row k="Hợp đồng dùng mã giảm" v={n(fee.withPromo)} /></ul></Card>}
      {role === 'client' && mix && n(mix.freelancers) > 0 && <Card><CardHeader title="Freelancer đã thuê" /><ul className="flex flex-col gap-1 text-sm"><Row k="Số người" v={n(mix.freelancers)} /><Row k="Điểm trung bình" v={mix.avgRating == null ? '—' : n(mix.avgRating)} /></ul></Card>}
      {role === 'client' && skills.length > 0 && <Card><CardHeader title="Kỹ năng tôi tuyển nhiều nhất" /><ul className="flex flex-col gap-1 text-sm">{skills.map((s) => <Row key={s.name} k={s.name} v={n(s.jobs)} />)}</ul></Card>}
    </div>
  );
}
