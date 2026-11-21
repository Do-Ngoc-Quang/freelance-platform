'use client';
import { n } from '@/lib/safe';
import { Card, CardHeader } from './Card';

export type RateSpec = { title: string; key: string };
type Rate = { rate?: unknown; numerator?: unknown; denominator?: unknown };

/** Hiển thị các tỷ lệ đã tải; chỉ vẽ chỉ số có mẫu số lớn hơn 0. */
export function Rates({ specs, data }: { specs: RateSpec[]; data: Record<string, unknown> }) {
  const shown = specs.filter((s) => n((data[s.key] as Rate | undefined)?.denominator) > 0);
  if (shown.length === 0) return null;
  return (
    <Card>
      <CardHeader title="Tỷ lệ" />
      <ul className="flex flex-col gap-1 text-sm">
        {shown.map((s) => {
          const r = data[s.key] as Rate;
          return <li key={s.key} className="flex justify-between gap-2"><span>{s.title}</span><span className="tabular-nums">{n(r.rate)}% ({n(r.numerator)}/{n(r.denominator)})</span></li>;
        })}
      </ul>
    </Card>
  );
}
