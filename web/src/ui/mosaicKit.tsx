'use client';
import { items, n } from '@/lib/safe';
import { Card, CardHeader } from './Card';

export type Item = Record<string, unknown>;
export const WEEK = ['Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy', 'Chủ nhật'];
export const LBL: Record<string, string> = {
  under_5m: 'Dưới 5 triệu', '5m_20m': '5–20 triệu', '20m_50m': '20–50 triệu', over_50m: 'Từ 50 triệu',
  zero: 'Không phí', under_5pct: 'Dưới 5%', '5_10pct': '5–10%', over_10pct: 'Trên 10%',
  one: '1 mốc', two: '2 mốc', three_four: '3–4 mốc', five_plus: 'Từ 5 mốc',
  under_20: 'Dưới 20 ký tự', '20_50': '20–50 ký tự', '50_100': '50–100 ký tự', over_100: 'Trên 100 ký tự',
  under_200: 'Dưới 200 ký tự', '200_500': '200–500 ký tự', '500_1000': '500–1000 ký tự', over_1000: 'Trên 1000 ký tự',
  under_100kb: 'Dưới 100 KB', '100kb_1mb': '100 KB – 1 MB', '1mb_5mb': '1–5 MB', over_5mb: 'Trên 5 MB',
  under_50pct: 'Dưới 50% ngân sách', '50_80pct': '50–80%', '80_100pct': '80–100%', over_100pct: 'Vượt ngân sách',
  none: 'Chưa có báo giá', '1_4': '1–4 báo giá', '5_9': '5–9 báo giá', '10_plus': 'Từ 10 báo giá',
  under_1s: 'Dưới 1 giây', '1s_1m': '1 giây – 1 phút', '1m_1h': '1 phút – 1 giờ', over_1h: 'Trên 1 giờ',
  client: 'Khách hàng', freelancer: 'Người làm tự do', admin: 'Quản trị',
  submitted: 'Đã gửi', shortlisted: 'Được chọn', accepted: 'Được nhận', rejected: 'Bị từ chối', withdrawn: 'Đã rút',
  available: 'Sẵn sàng', busy: 'Bận', away: 'Vắng mặt',
};
export type Spec = { title: string; key: string; label?: (r: Item) => string; value?: (r: Item) => React.ReactNode };
const bandLabel = (r: Item) => LBL[String(r.band ?? r.status ?? r.role ?? r.availability)] ?? String(r.band ?? r.status ?? r.role ?? r.availability);
export const BAND: Pick<Spec, 'label'> = { label: bandLabel };
export const HOUR: Pick<Spec, 'label'> = { label: (r) => `${String(n(r.hour)).padStart(2, '0')}h` };
export const DAY: Pick<Spec, 'label'> = { label: (r) => WEEK[n(r.weekday) - 1] ?? String(r.weekday) };
export const MONTH: Pick<Spec, 'label'> = { label: (r) => String(r.month) };
export const STAR: Pick<Spec, 'label'> = { label: (r) => `${n(r.rating)} sao` };

/** Hiển thị các danh sách đã tải; chỉ vẽ thẻ có ít nhất một giá trị khác 0. */
export function Lists({ specs, data }: { specs: Spec[]; data: Record<string, unknown> }) {
  return (
    <>
      {specs.map((s) => {
        const rows = items<Item>(data[s.key]);
        if (!rows.some((r) => n(r.total) > 0)) return null;
        return (
          <Card key={s.key}>
            <CardHeader title={s.title} />
            <ul className="flex flex-col gap-1 text-sm">
              {rows.map((r, i) => <li key={i} className="flex justify-between gap-2"><span>{(s.label ?? bandLabel)(r)}</span><span className="tabular-nums">{s.value ? s.value(r) : n(r.total)}</span></li>)}
            </ul>
          </Card>
        );
      })}
    </>
  );
}
