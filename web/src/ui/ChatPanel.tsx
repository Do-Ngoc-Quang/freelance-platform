'use client';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ApiError } from '@/lib/api';
import { call } from '@/lib/client';
import { currentUserId } from '@/lib/session';
import type { ChatMessage } from '@/lib/types';
import { Button } from './Button';
import { EmptyState } from './EmptyState';
import { Toast } from './Toast';

/** Chat theo job giữa chủ job và một freelancer. Chủ job phải truyền `freelancerId`; freelancer thì không. */
export function ChatPanel({ jobId, freelancerId, title = 'Trò chuyện' }: { jobId: string; freelancerId?: string; title?: string }) {
  const [items, setItems] = useState<ChatMessage[] | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [me, setMe] = useState<string | null>(null);
  const fail = (e: unknown) => setErr(e instanceof ApiError ? e.message : 'Không kết nối được máy chủ');

  const load = useCallback(() => call<ChatMessage[]>('GET /jobs/{id}/messages', { params: { id: jobId }, query: { freelancerId } })
    .then((m) => { setItems(m); setErr(null); }).catch(fail), [jobId, freelancerId]);
  useEffect(() => { setMe(currentUserId()); load(); }, [load]);

  async function send(e: FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    setBusy(true);
    try { await call('POST /jobs/{id}/messages', { params: { id: jobId }, body: { body: text.trim(), ...(freelancerId ? { freelancerId } : {}) } }); setText(''); await load(); }
    catch (e2) { fail(e2); } finally { setBusy(false); }
  }

  return (
    <section aria-label={title} className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h3 className="text-base font-semibold text-text-primary">{title}</h3>
        <Button variant="ghost" size="sm" onClick={() => load()}>Làm mới</Button>
      </div>
      {err && <Toast kind="danger" message={err} />}
      {items && items.length === 0 && <EmptyState title="Chưa có tin nhắn" description="Gửi tin nhắn đầu tiên để bắt đầu trao đổi." />}
      {items && items.length > 0 && (
        <ul className="flex max-h-72 flex-col gap-2 overflow-y-auto" aria-live="polite">
          {items.map((m) => (
            <li key={m.id} className={`max-w-[85%] rounded-md px-3 py-2 text-sm ${m.sender_id === me ? 'self-end bg-info-soft text-on-info-soft' : 'self-start bg-bg-subtle text-text-primary'}`}>
              <span className="sr-only">{m.sender_id === me ? 'Bạn: ' : 'Đối tác: '}</span>
              <span className="whitespace-pre-wrap">{m.body}</span>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={send} className="flex items-end gap-2" aria-label="Soạn tin nhắn">
        <div className="flex flex-1 flex-col gap-1">
          <label htmlFor={`msg-${freelancerId ?? 'me'}`} className="text-sm font-medium text-text-primary">Tin nhắn</label>
          <textarea id={`msg-${freelancerId ?? 'me'}`} rows={2} maxLength={5000} value={text} onChange={(e) => setText(e.target.value)} className="rounded-md border border-border-control bg-bg-surface p-3 text-base text-text-primary" />
        </div>
        <Button type="submit" loading={busy}>Gửi</Button>
      </form>
    </section>
  );
}
