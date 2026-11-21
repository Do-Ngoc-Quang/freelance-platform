'use client';
import { useEffect, useState } from 'react';
import { call } from '@/lib/client';
import { Rates, type RateSpec } from './ratioKit';

const SPECS: (RateSpec & { path: string })[] = [
  { title: 'Người dùng đã xác minh danh tính', key: 'a', path: 'kyc-verified' },
  { title: 'Hồ sơ xác minh bị từ chối', key: 'b', path: 'kyc-rejected' },
  { title: 'Tài khoản đang hoạt động', key: 'c', path: 'active' },
  { title: 'Tài khoản đã ẩn danh hoá', key: 'd', path: 'anonymized' },
  { title: 'Khách hàng đã đăng việc', key: 'e', path: 'clients-posted' },
  { title: 'Người làm tự do đã gửi báo giá', key: 'f', path: 'freelancers-proposed' },
  { title: 'Mốc có tranh chấp', key: 'g', path: 'dispute-rate' },
  { title: 'Tranh chấp đã xử lý', key: 'h', path: 'dispute-resolved' },
  { title: 'Báo cáo đã xử lý', key: 'i', path: 'report-resolved' },
  { title: 'Thông báo đã đọc', key: 'j', path: 'notification-read' },
  { title: 'Sự kiện outbox đã phát', key: 'k', path: 'outbox-published' },
];

/** Tỷ lệ vận hành: xác minh, hoạt động, tranh chấp, báo cáo, thông báo, outbox. */
export function AdminRatio() {
  const [d, setD] = useState<Record<string, unknown>>({});
  useEffect(() => {
    for (const s of SPECS) call(`GET /admin/ratio/${s.path}` as 'GET /admin/ratio/active').then((v) => setD((x) => ({ ...x, [s.key]: v }))).catch(() => undefined);
  }, []);
  return <div className="grid gap-4"><Rates specs={SPECS} data={d} /></div>;
}
