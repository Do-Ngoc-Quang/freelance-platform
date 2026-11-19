'use client';
import { useEffect, useState } from 'react';
import { api, ApiError, clearToken, getToken } from '@/lib/api';
import { Button } from './Button';
import { Card } from './Card';
import { Checkbox } from './Checkbox';
import { Modal } from './Modal';
import { Toast } from './Toast';

type Consent = { purpose: string; granted: boolean };

export function DataSettings() {
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [marketing, setMarketing] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [msg, setMsg] = useState<{ kind: 'success' | 'danger'; text: string } | null>(null);
  const fail = (e: unknown) => setMsg({ kind: 'danger', text: e instanceof ApiError ? e.message : 'Không kết nối được máy chủ' });

  useEffect(() => {
    if (!getToken()) { setAuthed(false); return; }
    api<Consent[]>('/me/consents')
      .then((c) => { setAuthed(true); setMarketing(!!c.find((x) => x.purpose === 'marketing')?.granted); })
      .catch(() => setAuthed(false));
  }, []);

  async function toggleMarketing(granted: boolean) {
    try { await api('/me/consents/marketing', { method: 'POST', body: JSON.stringify({ granted }) }); setMarketing(granted); }
    catch (e) { fail(e); }
  }

  async function exportData() {
    try {
      const data = await api('/me/data-export');
      const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
      const a = document.createElement('a'); a.href = url; a.download = 'du-lieu-cua-toi.json'; a.click();
      URL.revokeObjectURL(url);
      setMsg({ kind: 'success', text: 'Đã tải dữ liệu của bạn.' });
    } catch (e) { fail(e); }
  }

  async function deleteAccount() {
    setConfirm(false);
    try { await api('/me/delete-account', { method: 'POST' }); clearToken(); setAuthed(false); setMsg({ kind: 'success', text: 'Tài khoản đã được ẩn danh.' }); }
    catch (e) { fail(e); }
  }

  if (authed === false) return <p className="text-text-secondary">Bạn cần đăng nhập để quản lý dữ liệu cá nhân.</p>;
  return (
    <div className="flex max-w-2xl flex-col gap-4">
      {msg && <Toast kind={msg.kind} message={msg.text} />}
      <Card>
        <h2 className="mb-2 text-lg font-semibold text-text-primary">Email giới thiệu</h2>
        <Checkbox checked={marketing} onChange={(e) => toggleMarketing(e.target.checked)} label="Nhận email giới thiệu" />
      </Card>
      <Card>
        <h2 className="mb-2 text-lg font-semibold text-text-primary">Tải dữ liệu của tôi</h2>
        <p className="mb-3 text-sm text-text-secondary">Tải toàn bộ dữ liệu cá nhân bạn đã cung cấp, định dạng JSON.</p>
        <Button variant="secondary" onClick={exportData}>Tải dữ liệu</Button>
      </Card>
      <Card>
        <h2 className="mb-2 text-lg font-semibold text-text-primary">Xoá tài khoản</h2>
        <p className="mb-3 text-sm text-text-secondary">
          Tài khoản được ẩn danh và không thể khôi phục. Hợp đồng và giao dịch được giữ lại theo nghĩa vụ kế toán nhưng không còn gắn tên bạn.
          Không xoá được khi còn hợp đồng đang chạy hoặc tranh chấp.
        </p>
        <Button variant="danger" onClick={() => setConfirm(true)}>Xoá tài khoản</Button>
      </Card>
      <Modal open={confirm} title="Xoá tài khoản?" onClose={() => setConfirm(false)}
        footer={<><Button variant="secondary" onClick={() => setConfirm(false)}>Huỷ</Button><Button variant="danger" onClick={deleteAccount}>Xoá vĩnh viễn</Button></>}>
        Hành động này không thể hoàn tác.
      </Modal>
    </div>
  );
}
