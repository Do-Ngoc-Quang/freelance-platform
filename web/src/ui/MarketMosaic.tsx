'use client';
import { useEffect, useState } from 'react';
import { call } from '@/lib/client';
import { Lists, BAND, HOUR, DAY, type Spec } from './mosaicKit';

const SPECS: Spec[] = [
  { title: 'Việc đăng theo giờ (giờ Việt Nam)', key: 'jobHours', ...HOUR },
  { title: 'Báo giá gửi theo giờ', key: 'proposalHours', ...HOUR },
  { title: 'Tin nhắn theo giờ', key: 'messageHours', ...HOUR },
  { title: 'Việc đăng theo thứ', key: 'jobDays', ...DAY },
  { title: 'Hợp đồng mới theo thứ', key: 'contractDays', ...DAY },
  { title: 'Đánh giá theo thứ', key: 'reviewDays', ...DAY },
  { title: 'Phí nền tảng của hợp đồng', key: 'fee', ...BAND },
  { title: 'Giá trị hợp đồng', key: 'size', ...BAND },
  { title: 'Số mốc thanh toán mỗi hợp đồng', key: 'ms', ...BAND },
  { title: 'Độ dài tiêu đề việc', key: 'title', ...BAND },
  { title: 'Độ dài thư xin việc', key: 'cover', ...BAND },
];
const PATHS: Record<string, string> = {
  jobHours: 'job-hours', proposalHours: 'proposal-hours', messageHours: 'message-hours', jobDays: 'job-weekdays', contractDays: 'contract-weekdays', reviewDays: 'review-weekdays',
  fee: 'fee-bands', size: 'contract-size', ms: 'milestones-per-contract', title: 'job-title-length', cover: 'cover-length',
};

/** Bức tranh phân bổ công khai: giờ và thứ hoạt động, phí, giá trị hợp đồng, độ dài tiêu đề và thư xin việc. */
export function MarketMosaic() {
  const [d, setD] = useState<Record<string, unknown>>({});
  useEffect(() => {
    for (const [k, p] of Object.entries(PATHS)) call(`GET /market/mix/${p}` as 'GET /market/mix/job-hours').then((v) => setD((x) => ({ ...x, [k]: v }))).catch(() => undefined);
  }, []);
  return <div className="grid gap-4 md:grid-cols-2"><Lists specs={SPECS} data={d} /></div>;
}
