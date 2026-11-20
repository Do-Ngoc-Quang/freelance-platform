'use client';
import { useEffect, useState } from 'react';
import { call } from '@/lib/client';
import { formatDate } from '@/lib/format';
import { Card, CardHeader } from './Card';
import { MoneyAmount } from './MoneyAmount';
import { Progress } from './Progress';

interface S { milestones: number; released: number; progressPercent: number; paid: number; remaining: number; inEscrow: number; nextDue: { title: string; due_date: string } | null }

/** Tiến độ hợp đồng: phần trăm giai đoạn đã giải ngân, tiền đã trả/còn lại và hạn gần nhất. */
export function ContractSummary({ contractId, version }: { contractId: string; version?: string }) {
  const [s, setS] = useState<S | null>(null);
  useEffect(() => { call<S>('GET /contracts/{id}/summary', { params: { id: contractId } }).then((r) => setS(typeof r?.milestones === 'number' ? r : null)).catch(() => setS(null)); }, [contractId, version]);
  if (!s) return null;
  return (
    <Card>
      <CardHeader title="Tiến độ" description={`${s.released}/${s.milestones} giai đoạn đã hoàn tất`} />
      <Progress value={s.progressPercent} max={100} label="Tiến độ hợp đồng" />
      <dl className="mt-3 grid gap-1 text-sm">
        <div className="flex justify-between"><dt className="text-text-secondary">Đã thanh toán</dt><dd className="font-semibold"><MoneyAmount amount={s.paid} /></dd></div>
        <div className="flex justify-between"><dt className="text-text-secondary">Còn lại</dt><dd className="font-semibold"><MoneyAmount amount={s.remaining} /></dd></div>
        {s.nextDue && <div className="flex justify-between"><dt className="text-text-secondary">Hạn gần nhất</dt><dd className="font-semibold">{s.nextDue.title} · {formatDate(s.nextDue.due_date)}</dd></div>}
      </dl>
    </Card>
  );
}
