'use client';
import { useEffect, useState } from 'react';
import { call } from '@/lib/client';
import { Rates, type RateSpec } from './ratioKit';

const SPECS: (RateSpec & { path: string })[] = [
  { title: 'Việc nhận được ít nhất một báo giá', key: 'a', path: 'job-to-proposal' },
  { title: 'Việc chốt thành hợp đồng', key: 'b', path: 'job-to-contract' },
  { title: 'Báo giá được nhận', key: 'c', path: 'proposal-accept' },
  { title: 'Báo giá bị từ chối', key: 'd', path: 'proposal-reject' },
  { title: 'Báo giá được rút lại', key: 'e', path: 'proposal-withdraw' },
  { title: 'Hợp đồng hoàn thành', key: 'f', path: 'contract-completion' },
  { title: 'Hợp đồng bị huỷ', key: 'g', path: 'contract-cancel' },
  { title: 'Hợp đồng đang tranh chấp', key: 'h', path: 'contract-dispute' },
  { title: 'Mốc đã nạp tiền được giải ngân', key: 'i', path: 'milestone-release' },
  { title: 'Mốc đã được nạp tiền', key: 'j', path: 'milestone-funded' },
  { title: 'Hợp đồng hoàn thành có đánh giá', key: 'k', path: 'review-rate' },
  { title: 'Đánh giá 5 sao', key: 'l', path: 'five-star' },
  { title: 'Mốc phải sửa lại', key: 'm', path: 'revision-rate' },
  { title: 'Khách hàng thuê lại', key: 'n', path: 'repeat-client' },
  { title: 'Lời mời được hồi đáp bằng báo giá', key: 'o', path: 'invite-response' },
];

/** Tỷ lệ chuyển đổi công khai của thị trường: từ việc đăng đến hợp đồng, báo giá, mốc thanh toán, đánh giá. */
export function MarketRatio() {
  const [d, setD] = useState<Record<string, unknown>>({});
  useEffect(() => {
    for (const s of SPECS) call(`GET /market/ratio/${s.path}` as 'GET /market/ratio/job-to-proposal').then((v) => setD((x) => ({ ...x, [s.key]: v }))).catch(() => undefined);
  }, []);
  return <div className="grid gap-4"><Rates specs={SPECS} data={d} /></div>;
}
