'use client';
import { useState } from 'react';
import Link from 'next/link';
import { call } from '@/lib/client';
import { items } from '@/lib/safe';
import { formatDate } from '@/lib/format';
import { Button } from './Button';
import { Card, CardHeader } from './Card';

interface Hit { id: number; contract_id: string; job_title: string; snippet: string; created_at: string; mine: boolean }

/** Tìm trong mọi tin nhắn hợp đồng của mình. */
export function MessageSearch() {
  const [q, setQ] = useState(''); const [hits, setHits] = useState<Hit[] | null>(null);
  const search = (e: React.FormEvent) => { e.preventDefault(); call('GET /me/messages/search', { query: { q } }).then((r) => setHits(items(r))).catch(() => setHits([])); };
  return (
    <Card>
      <CardHeader title="Tìm trong tin nhắn" />
      <form onSubmit={search} className="flex flex-wrap items-end gap-3">
        <label className="flex flex-1 flex-col gap-1.5 text-sm font-medium text-text-primary">Từ khóa (ít nhất 2 ký tự)
          <input value={q} onChange={(e) => setQ(e.target.value)} minLength={2} maxLength={100} className="h-11 rounded-lg border border-border-default bg-bg-surface px-3" />
        </label>
        <Button type="submit" disabled={q.trim().length < 2}>Tìm</Button>
      </form>
      {hits && (hits.length === 0 ? <p role="status" className="mt-3 text-sm text-text-secondary">Không có tin nhắn khớp.</p> : (
        <ul className="mt-3 flex flex-col gap-2 text-sm">{hits.map((h) => <li key={h.id}><Link href={`/contracts/${h.contract_id}`} className="font-medium text-primary hover:underline">{h.job_title}</Link> <span className="text-text-secondary">· {h.mine ? 'Bạn' : 'Đối tác'} · {formatDate(h.created_at)}</span><br />{h.snippet}</li>)}</ul>
      ))}
    </Card>
  );
}
