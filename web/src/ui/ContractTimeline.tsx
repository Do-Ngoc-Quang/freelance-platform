'use client';
import { useEffect, useState } from 'react';
import { call } from '@/lib/client';
import { formatDate } from '@/lib/format';
import { Card } from './Card';
import { MoneyAmount } from './MoneyAmount';
import { Progress } from './Progress';

interface Timeline {
  progress: { total: number; released: number; funded: number; milestones: number; done: number; percent: number };
  events: { id: number | string; type: string; label: string; at: string }[];
}

/** Tiến độ theo tiền và dòng thời gian hoạt động của hợp đồng (tải lại khi `version` đổi). */
export function ContractTimeline({ contractId, currency, version }: { contractId: string; currency: string; version?: unknown }) {
  const [t, setT] = useState<Timeline | null>(null);
  useEffect(() => { call<Timeline>('GET /contracts/{id}/timeline', { params: { id: contractId } }).then(setT).catch(() => setT(null)); }, [contractId, version]);
  if (!t?.progress || !Array.isArray(t.events)) return null;
  return (
    <Card>
      <h2 className="text-base font-semibold text-text-primary">Tiến độ và hoạt động</h2>
      <div className="mt-3 flex items-center gap-3">
        <Progress value={t.progress.released} max={t.progress.total || 1} label="Đã giải ngân theo giá trị hợp đồng" />
        <span className="shrink-0 text-xs font-medium tabular-nums text-text-secondary">{t.progress.percent}%</span>
      </div>
      <p className="mt-2 text-sm text-text-secondary">Đã giải ngân <MoneyAmount amount={t.progress.released} currency={currency} /> trên <MoneyAmount amount={t.progress.total} currency={currency} /></p>
      <ol aria-label="Hoạt động" className="mt-4 flex flex-col gap-2 border-l-2 border-border-default pl-4">
        {t.events.map((e) => (
          <li key={e.id} className="text-sm"><span className="text-text-primary">{e.label}</span><span className="text-text-secondary"> · {formatDate(e.at)}</span></li>
        ))}
      </ol>
    </Card>
  );
}
