'use client';
import { useEffect, useState } from 'react';
import { call } from '@/lib/client';
import { currentRole, type Role } from '@/lib/session';
import { Rates, type RateSpec } from './ratioKit';

type S = RateSpec & { path: string };
const BOTH: S[] = [
  { title: 'Thông báo đã đọc', key: 'read', path: 'read-rate' },
  { title: 'Hợp đồng hoàn thành tôi đã đánh giá', key: 'review', path: 'review-rate' },
  { title: 'Đánh giá nhận được tôi đã phản hồi', key: 'reply', path: 'reply-rate' },
  { title: 'Hợp đồng hoàn thành', key: 'done', path: 'completion' },
  { title: 'Hợp đồng bị huỷ', key: 'cancel', path: 'cancel' },
  { title: 'Mốc có tranh chấp', key: 'dispute', path: 'dispute-rate' },
  { title: 'Mốc phải sửa lại', key: 'rev', path: 'revision-rate' },
  { title: 'Đối tác hợp tác lại', key: 'repeat', path: 'repeat-partners' },
];
const FREE: S[] = [
  { title: 'Báo giá được nhận', key: 'pa', path: 'proposal-accept' },
  { title: 'Báo giá lọt vào danh sách chọn', key: 'ps', path: 'proposal-shortlist' },
  { title: 'Báo giá tôi rút lại', key: 'pw', path: 'proposal-withdraw' },
  { title: 'Lời mời tôi hồi đáp bằng báo giá', key: 'inv', path: 'invite-conversion' },
  { title: 'Báo giá trong ngân sách', key: 'wb', path: 'within-budget' },
];
const CLIENT: S[] = [
  { title: 'Việc của tôi có báo giá', key: 'jr', path: 'job-response' },
  { title: 'Việc của tôi chốt thành hợp đồng', key: 'jf', path: 'job-fill' },
  { title: 'Việc tôi đã huỷ', key: 'jc', path: 'job-cancel' },
  { title: 'Báo giá nhận được tôi chấp nhận', key: 'ar', path: 'accept-received' },
  { title: 'Mốc đã nạp tiền được giải ngân', key: 'mr', path: 'milestone-release' },
];

/** Tỷ lệ chuyển đổi của tôi: hợp đồng, đánh giá, thông báo, kèm chỉ số riêng từng vai trò. */
export function RatioView() {
  const [role, setRole] = useState<Role | null>(null);
  const [d, setD] = useState<Record<string, unknown>>({});
  useEffect(() => {
    const r = currentRole(); setRole(r);
    for (const s of [...BOTH, ...(r === 'freelancer' ? FREE : r === 'client' ? CLIENT : [])]) call(`GET /me/ratio/${s.path}` as 'GET /me/ratio/read-rate').then((v) => setD((x) => ({ ...x, [s.key]: v }))).catch(() => undefined);
  }, []);
  return <div className="grid gap-4"><Rates specs={[...BOTH, ...(role === 'freelancer' ? FREE : role === 'client' ? CLIENT : [])]} data={d} /></div>;
}
