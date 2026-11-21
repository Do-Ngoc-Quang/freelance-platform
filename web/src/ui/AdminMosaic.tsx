'use client';
import { useEffect, useState } from 'react';
import { call } from '@/lib/client';
import { n } from '@/lib/safe';
import { Card, CardHeader } from './Card';
import { Lists, BAND, HOUR, DAY, type Spec } from './mosaicKit';

const SPECS: Spec[] = [
  { title: 'Đăng ký theo giờ', key: 'hours', ...HOUR },
  { title: 'Đăng ký theo thứ', key: 'days', ...DAY },
  { title: 'Đăng ký theo quốc gia', key: 'countries', label: (r) => String(r.country).toUpperCase() },
  { title: 'Người dùng theo vai trò', key: 'roles', ...BAND },
  { title: 'Phí nền tảng của hợp đồng', key: 'fee', ...BAND },
  { title: 'Hành động ghi nhật ký nhiều nhất', key: 'audit', label: (r) => String(r.action) },
  { title: 'Độ trễ phát sự kiện', key: 'outbox', ...BAND },
  { title: 'Kích cỡ tệp', key: 'files', ...BAND },
  { title: 'Thông báo theo tháng (đã đọc)', key: 'notif', label: (r) => String(r.month), value: (r) => `${n(r.total)} (đã đọc ${n(r.read)})` },
];
const PATHS: Record<string, string> = { hours: 'signup-hours', days: 'signup-weekdays', countries: 'signup-countries', roles: 'roles', fee: 'fee-bands', audit: 'audit-actions', outbox: 'outbox-lag', files: 'file-sizes', notif: 'notification-read-monthly' };

/** Phân bổ vận hành: đăng ký theo giờ/thứ/quốc gia, vai trò, phí, nhật ký, độ trễ outbox, tệp, thông báo. */
export function AdminMosaic() {
  const [d, setD] = useState<Record<string, unknown>>({});
  const [pending, setPending] = useState(0);
  useEffect(() => {
    for (const [k, p] of Object.entries(PATHS)) call(`GET /admin/mix/${p}` as 'GET /admin/mix/roles').then((v) => { setD((x) => ({ ...x, [k]: v })); if (k === 'outbox') setPending(n((v as { pending?: unknown })?.pending)); }).catch(() => undefined);
  }, []);
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {pending > 0 && <Card><CardHeader title="Sự kiện chờ phát" /><p className="text-sm">{pending} sự kiện outbox chưa được phát.</p></Card>}
      <Lists specs={SPECS} data={d} />
    </div>
  );
}
