'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { downloadFile } from '@/lib/api';
import { call } from '@/lib/client';
import { Button } from './Button';
import { Card, CardHeader } from './Card';
import { Download } from './icons';

interface Sec { activeSessions: number; kycStatus: string; hasPassword: boolean; ageConfirmed: boolean; tips: string[] }
const KYC: Record<string, string> = { none: 'Chưa xác minh', pending: 'Đang chờ duyệt', verified: 'Đã xác minh', rejected: 'Bị từ chối' };

/** Tình trạng bảo mật tài khoản kèm gợi ý và xuất nhật ký thao tác. */
export function SecurityCard() {
  const [s, setS] = useState<Sec | null>(null);
  useEffect(() => { call('GET /me/security').then((r) => setS(Array.isArray((r as Sec)?.tips) ? (r as Sec) : null)).catch(() => setS(null)); }, []);
  if (!s) return null;
  return (
    <Card>
      <CardHeader title="Bảo mật tài khoản" />
      <dl className="grid gap-2 text-sm sm:grid-cols-2">
        <div><dt className="text-text-secondary">Thiết bị đang đăng nhập</dt><dd className="font-medium">{s.activeSessions} (<Link href="/settings/sessions" className="text-primary hover:underline">quản lý</Link>)</dd></div>
        <div><dt className="text-text-secondary">Xác minh danh tính</dt><dd className="font-medium">{KYC[s.kycStatus] ?? s.kycStatus}</dd></div>
        <div><dt className="text-text-secondary">Mật khẩu</dt><dd className="font-medium">{s.hasPassword ? 'Đã đặt' : 'Chưa đặt'}</dd></div>
        <div><dt className="text-text-secondary">Xác nhận đủ 18 tuổi</dt><dd className="font-medium">{s.ageConfirmed ? 'Đã xác nhận' : 'Chưa'}</dd></div>
      </dl>
      {s.tips.length > 0 && <ul className="mt-3 list-disc pl-5 text-sm text-text-secondary">{s.tips.map((t) => <li key={t}>{t}</li>)}</ul>}
      <div className="mt-4"><Button variant="secondary" onClick={() => downloadFile('/me/activity/export', 'nhat-ky-cua-toi.csv').catch(() => undefined)}><Download aria-hidden="true" />Tải nhật ký thao tác</Button></div>
    </Card>
  );
}
