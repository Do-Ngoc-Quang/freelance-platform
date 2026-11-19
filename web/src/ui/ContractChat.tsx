'use client';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ApiError } from '@/lib/api';
import { call } from '@/lib/client';
import { currentUserId } from '@/lib/session';
import type { ContractChatPage } from '@/lib/types';
import { Button } from './Button';
import { EmptyState } from './EmptyState';
import { TextAreaField } from './Field';
import { MessageSquare, Send } from './icons';
import { ReportButton } from './ReportButton';
import { Toast } from './Toast';

/** Chat riêng của hợp đồng giữa hai bên: tải tin mới nhất, "xem tin cũ hơn" theo cursor, đánh dấu đã đọc. */
export function ContractChat({ contractId }: { contractId: string }) {
  const [page, setPage] = useState<ContractChatPage | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [me, setMe] = useState<string | null>(null);
  const fail = (e: unknown) => setErr(e instanceof ApiError ? e.message : 'Không kết nối được máy chủ');

  const load = useCallback(async () => {
    try {
      const p = await call<ContractChatPage>('GET /contracts/{id}/messages', { params: { id: contractId }, query: { limit: 30 } });
      setPage({ ...p, items: Array.isArray(p.items) ? p.items : [], unread: p.unread ?? 0 }); setErr(null);
      if ((p.unread ?? 0) > 0) { await call('POST /contracts/{id}/messages/read', { params: { id: contractId } }); }
    } catch (e) { fail(e); }
  }, [contractId]);
  useEffect(() => { setMe(currentUserId()); load(); }, [load]);

  async function older() {
    if (!page?.nextCursor) return;
    try {
      const p = await call<ContractChatPage>('GET /contracts/{id}/messages', { params: { id: contractId }, query: { limit: 30, before: page.nextCursor } });
      setPage({ ...page, items: [...p.items, ...page.items], nextCursor: p.nextCursor });
    } catch (e) { fail(e); }
  }

  async function send(e: FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    setBusy(true);
    try { await call('POST /contracts/{id}/messages', { params: { id: contractId }, body: { body: text.trim() } }); setText(''); await load(); }
    catch (e2) { fail(e2); } finally { setBusy(false); }
  }

  const unread = page?.unread ?? 0;
  return (
    <section aria-label="Trò chuyện về hợp đồng" className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-base font-semibold text-text-primary">
          <MessageSquare aria-hidden="true" className="size-4 text-primary" />Trò chuyện
          {unread > 0 && <span className="rounded-full bg-primary px-2 py-0.5 text-xs font-semibold text-on-primary">{unread} tin mới</span>}
        </h2>
        <Button variant="ghost" size="sm" onClick={() => load()}>Làm mới</Button>
      </div>
      {err && <Toast kind="danger" message={err} />}
      {page && page.items.length === 0 && <EmptyState icon={<MessageSquare />} title="Chưa có tin nhắn" description="Trao đổi về tiến độ và yêu cầu của hợp đồng tại đây." />}
      {page && page.items.length > 0 && (
        <div className="flex flex-col gap-2">
          {page.nextCursor && <Button variant="secondary" size="sm" onClick={older}>Xem tin cũ hơn</Button>}
          <ul className="flex max-h-96 flex-col gap-2 overflow-y-auto rounded-xl bg-bg-subtle p-3" aria-live="polite">
            {page.items.map((m) => (
              <li key={m.id} className={`max-w-[85%] px-4 py-2 text-sm shadow-sm ${m.sender_id === me ? 'self-end rounded-2xl rounded-br-sm bg-primary text-on-primary' : 'self-start rounded-2xl rounded-bl-sm bg-bg-surface text-text-primary'}`}>
                <span className="sr-only">{m.sender_id === me ? 'Bạn: ' : 'Đối tác: '}</span>
                <span className="whitespace-pre-wrap">{m.body}</span>
                {m.sender_id !== me && <span className="mt-1 block text-xs"><ReportButton targetType="message" targetId={String(m.id)} label="Báo cáo tin nhắn" compact /></span>}
              </li>
            ))}
          </ul>
        </div>
      )}
      <form onSubmit={send} className="flex items-end gap-2" aria-label="Soạn tin nhắn hợp đồng">
        <div className="flex-1"><TextAreaField id="contract-msg" label="Tin nhắn" rows={2} maxLength={5000} value={text} onChange={(e) => setText(e.target.value)} /></div>
        <Button type="submit" loading={busy}><Send aria-hidden="true" />Gửi</Button>
      </form>
    </section>
  );
}
