'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { call } from '@/lib/client';
import { items } from '@/lib/safe';

/** Kỹ năng phổ biến trên trang chủ; ẩn khi chưa có dữ liệu. */
export function PopularSkills() {
  const [s, setS] = useState<{ name: string; freelancers: number; open_jobs: number }[]>([]);
  useEffect(() => { call('GET /skills/popular', { query: { limit: 8 } }).then((r) => setS(items(r))).catch(() => setS([])); }, []);
  if (!s.length) return null;
  return (
    <ul aria-label="Kỹ năng phổ biến" className="mt-6 flex max-w-2xl flex-wrap justify-center gap-2 text-sm">
      {s.map((k) => <li key={k.name}><Link href={`/skills/${encodeURIComponent(k.name)}`} className="inline-flex min-h-11 items-center rounded-full bg-bg-subtle px-4 text-text-primary hover:bg-bg-surface">{k.name} <span className="ml-1 text-text-secondary">· {k.open_jobs} việc</span></Link></li>)}
    </ul>
  );
}
