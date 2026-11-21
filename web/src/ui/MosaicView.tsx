'use client';
import { useEffect, useState } from 'react';
import { call } from '@/lib/client';
import { currentRole, type Role } from '@/lib/session';
import { n } from '@/lib/safe';
import { Card, CardHeader } from './Card';
import { Lists, BAND, HOUR, DAY, MONTH, STAR, type Spec } from './mosaicKit';

const BOTH: Spec[] = [
  { title: 'Giờ tôi nhắn tin', key: 'hours', ...HOUR },
  { title: 'Thứ tôi nhắn tin', key: 'weekdays', ...DAY },
  { title: 'Tin nhắn theo tháng', key: 'msgMonthly', ...MONTH },
  { title: 'Giá trị hợp đồng của tôi', key: 'value', ...BAND },
  { title: 'Số mốc mỗi hợp đồng', key: 'ms', ...BAND },
  { title: 'Kích cỡ tệp của tôi', key: 'files', ...BAND },
  { title: 'Đánh giá tôi đã viết', key: 'given', ...STAR },
  { title: 'Đánh giá tôi nhận được', key: 'received', ...STAR },
  { title: 'Loại thông báo nhận nhiều nhất', key: 'notif', label: (r) => String(r.type), value: (r) => `${n(r.total)} (chưa đọc ${n(r.unread)})` },
];
const FREE: Spec[] = [
  { title: 'Giá báo so với ngân sách', key: 'bid', ...BAND },
  { title: 'Độ dài thư xin việc và số lần được nhận', key: 'cover', ...BAND, value: (r) => `${n(r.total)} (nhận ${n(r.accepted)})` },
  { title: 'Báo giá theo trạng thái', key: 'pstatus', ...BAND },
  { title: 'Giờ tôi gửi báo giá', key: 'phours', ...HOUR },
  { title: 'Thứ tôi gửi báo giá', key: 'pdays', ...DAY },
  { title: 'Lời mời theo tháng', key: 'invites', ...MONTH },
];
const CLIENT: Spec[] = [
  { title: 'Ngân sách các việc của tôi', key: 'budget', ...BAND },
  { title: 'Số báo giá mỗi việc', key: 'ppj', ...BAND },
  { title: 'Việc đăng theo tháng', key: 'jobsM', ...MONTH },
  { title: 'Việc đăng theo thứ', key: 'jdays', ...DAY },
  { title: 'Hợp đồng mới theo tháng', key: 'contractsM', ...MONTH },
  { title: 'Kỹ năng tôi đăng nhiều nhất', key: 'skills', label: (r) => String(r.skill), value: (r) => n(r.jobs) },
];
const PATHS: Record<string, string> = {
  hours: 'hours', weekdays: 'weekdays', msgMonthly: 'messages-monthly', value: 'contract-value', ms: 'milestones-per-contract', files: 'file-sizes', given: 'stars-given', received: 'stars-received', notif: 'notification-types',
  bid: 'bid-vs-budget', cover: 'cover-outcome', pstatus: 'proposal-status', phours: 'proposal-hours', pdays: 'proposal-weekdays', invites: 'invites-monthly',
  budget: 'budget-bands', ppj: 'proposals-per-job', jobsM: 'jobs-monthly', jdays: 'job-weekdays', contractsM: 'contracts-monthly', skills: 'top-skills',
};

/** Phân bổ hoạt động của tôi: giờ và thứ làm việc, kích cỡ hợp đồng và tệp, đánh giá; kèm số liệu riêng từng vai trò. */
export function MosaicView() {
  const [role, setRole] = useState<Role | null>(null);
  const [d, setD] = useState<Record<string, unknown>>({});
  const [partners, setPartners] = useState<{ partners: number; repeat: number } | null>(null);
  useEffect(() => {
    const r = currentRole(); setRole(r);
    const keys = ['hours', 'weekdays', 'msgMonthly', 'value', 'ms', 'files', 'given', 'received', 'notif', ...(r === 'freelancer' ? ['bid', 'cover', 'pstatus', 'phours', 'pdays', 'invites'] : r === 'client' ? ['budget', 'ppj', 'jobsM', 'jdays', 'contractsM', 'skills'] : [])];
    for (const k of keys) call(`GET /me/mix/${PATHS[k]}` as 'GET /me/mix/hours').then((v) => setD((x) => ({ ...x, [k]: v }))).catch(() => undefined);
    call('GET /me/mix/counterparties').then((v) => { const o = v as { partners?: unknown; repeat?: unknown }; setPartners({ partners: n(o?.partners), repeat: n(o?.repeat) }); }).catch(() => undefined);
  }, []);
  const specs = [...BOTH, ...(role === 'freelancer' ? FREE : role === 'client' ? CLIENT : [])];
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {partners && partners.partners > 0 && <Card><CardHeader title="Đối tác" /><p className="text-sm">{partners.partners} đối tác, trong đó {partners.repeat} đã hợp tác từ 2 hợp đồng trở lên.</p></Card>}
      <Lists specs={specs} data={d} />
    </div>
  );
}
