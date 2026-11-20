'use client';
import { useEffect, useState } from 'react';
import { call } from '@/lib/client';
import { items, n } from '@/lib/safe';
import { Card, CardHeader } from './Card';

const WEEKDAY = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'];
const SKILLS: Record<string, string> = { none: 'Không có', '1_2': '1–2 kỹ năng', '3_5': '3–5 kỹ năng', '6_plus': 'Từ 6 kỹ năng' };
const PROPS: Record<string, string> = { none: 'Chưa có báo giá', '1_4': '1–4 báo giá', '5_9': '5–9 báo giá', '10_plus': 'Từ 10 báo giá' };
const SPREAD: Record<string, string> = { fixed: 'Giá cố định', narrow: 'Khoảng hẹp (≤ 2×)', wide: 'Khoảng rộng (> 2×)', unstated: 'Chưa nêu' };
const STATUS: Record<string, string> = { active: 'Đang chạy', completed: 'Hoàn thành', cancelled: 'Đã huỷ', disputed: 'Tranh chấp' };
type Band = { band: string; total: number };

/** Radar thị trường công khai: độ phức tạp của việc, mức cạnh tranh, độ rộng ngân sách, nhịp đăng ký, trạng thái hợp đồng. */
export function MarketRadar() {
  const [skills, setSkills] = useState<Band[]>([]);
  const [props, setProps] = useState<Band[]>([]);
  const [spread, setSpread] = useState<Band[]>([]);
  const [days, setDays] = useState<{ weekday: number; total: number }[]>([]);
  const [status, setStatus] = useState<{ status: string; total: number }[]>([]);
  const [rates, setRates] = useState<{ month: string; avgRate: number | null }[]>([]);
  useEffect(() => {
    const ok = (p: Promise<unknown>, f: (v: unknown) => void) => p.then(f).catch(() => undefined);
    ok(call('GET /market/job-skill-counts'), (v) => setSkills(items(v)));
    ok(call('GET /market/proposal-counts'), (v) => setProps(items(v)));
    ok(call('GET /market/budget-spread'), (v) => setSpread(items(v)));
    ok(call('GET /market/signup-weekdays'), (v) => setDays(items(v)));
    ok(call('GET /market/contract-status'), (v) => setStatus(items(v)));
    ok(call('GET /market/new-rates-monthly'), (v) => setRates(items(v)));
  }, []);
  const Row = ({ k, v }: { k: string; v: React.ReactNode }) => <li className="flex justify-between gap-2"><span>{k}</span><span className="tabular-nums">{v}</span></li>;
  const list = (title: string, rows: Band[], map: Record<string, string>) => rows.some((r) => n(r.total) > 0) && <Card><CardHeader title={title} /><ul className="flex flex-col gap-1 text-sm">{rows.map((r) => <Row key={r.band} k={map[r.band] ?? r.band} v={n(r.total)} />)}</ul></Card>;
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {list('Số kỹ năng yêu cầu mỗi việc', skills, SKILLS)}
      {list('Số báo giá trên việc đang mở', props, PROPS)}
      {list('Độ rộng khoảng ngân sách', spread, SPREAD)}
      {days.some((d) => n(d.total) > 0) && <Card><CardHeader title="Đăng ký theo thứ trong tuần" /><ul className="flex flex-col gap-1 text-sm">{days.map((d) => <Row key={d.weekday} k={WEEKDAY[n(d.weekday)] ?? String(d.weekday)} v={n(d.total)} />)}</ul></Card>}
      {status.some((s) => n(s.total) > 0) && <Card><CardHeader title="Hợp đồng theo trạng thái" /><ul className="flex flex-col gap-1 text-sm">{status.map((s) => <Row key={s.status} k={STATUS[s.status] ?? s.status} v={n(s.total)} />)}</ul></Card>}
      {rates.length > 0 && <Card><CardHeader title="Giá theo giờ của freelancer mới" /><ul className="flex flex-col gap-1 text-sm">{rates.map((r) => <Row key={r.month} k={r.month} v={r.avgRate == null ? '—' : `${n(r.avgRate).toLocaleString('vi-VN')} ₫`} />)}</ul></Card>}
    </div>
  );
}
