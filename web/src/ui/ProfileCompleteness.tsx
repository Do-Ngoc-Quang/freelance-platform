'use client';
import { useEffect, useState } from 'react';
import { call } from '@/lib/client';
import { Card, CardHeader } from './Card';
import { CheckCircle2, CircleDashed } from './icons';
import { Progress } from './Progress';

interface Result { score: number; checks: { key: string; label: string; done: boolean }[] }

/** Độ hoàn thiện hồ sơ freelancer kèm danh sách việc còn thiếu. */
export function ProfileCompleteness() {
  const [r, setR] = useState<Result | null>(null);
  useEffect(() => { call<Result>('GET /me/profile-completeness').then(setR).catch(() => setR(null)); }, []);
  if (!r) return null;
  return (
    <Card>
      <CardHeader title={`Hồ sơ hoàn thiện ${r.score}%`} description={r.score === 100 ? 'Hồ sơ của bạn đã đầy đủ.' : 'Bổ sung các mục còn thiếu để khách hàng tin tưởng hơn.'} />
      <Progress value={r.score} max={100} label="Độ hoàn thiện hồ sơ" />
      <ul className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
        {r.checks.map((c) => (
          <li key={c.key} className={`flex items-center gap-2 ${c.done ? 'text-text-secondary' : 'font-medium text-text-primary'}`}>
            {c.done ? <CheckCircle2 aria-hidden="true" className="size-4 text-success" /> : <CircleDashed aria-hidden="true" className="size-4 text-text-secondary" />}
            <span>{c.label}{c.done ? ' (xong)' : ''}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}
