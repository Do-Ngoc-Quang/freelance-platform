'use client';
import { useEffect, useState, type FormEvent } from 'react';
import { ApiError, openFile, uploadFile, validateFile } from '@/lib/api';
import { call } from '@/lib/client';
import { MAX_PORTFOLIO_ITEMS, toPortfolioPayload, validatePortfolio, type PortfolioErrors } from '@/lib/portfolio';
import { currentRole, currentUserId } from '@/lib/session';
import type { FreelancerProfile, PortfolioItem } from '@/lib/types';
import { Button } from './Button';
import { Field, TextAreaField } from './Field';
import { Paperclip } from './icons';
import { Toast } from './Toast';

/** Freelancer quản lý danh sách sản phẩm đã làm (hiện trên hồ sơ công khai). */
export function PortfolioEditor() {
  const [items, setItems] = useState<PortfolioItem[] | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [errors, setErrors] = useState<PortfolioErrors>({});
  const [fileKey, setFileKey] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [fileErr, setFileErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: 'success' | 'danger'; text: string } | null>(null);

  const fail = (e: unknown) => setMsg({ kind: 'danger', text: e instanceof ApiError ? e.message : 'Không kết nối được máy chủ' });

  useEffect(() => {
    const id = currentUserId();
    if (!id || currentRole() !== 'freelancer') return;
    call<FreelancerProfile>('GET /freelancers/{id}', { params: { id } })
      .then((p) => setItems(p.portfolio ?? [])).catch(fail);
  }, []);

  if (items === null) return null;

  const reset = () => { setTitle(''); setDescription(''); setEditing(null); setErrors({}); setFile(null); setFileKey(null); setFileErr(null); };

  async function submit(e: FormEvent) {
    e.preventDefault();
    const v = { title, description };
    const errs = validatePortfolio(v);
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true); setMsg(null);
    try {
      let key = fileKey;
      if (file) key = (await uploadFile(file)).key;
      const payload = { ...toPortfolioPayload(v), ...(key ? { fileKey: key } : {}) };
      if (editing) {
        const it = await call<PortfolioItem>('PUT /freelancers/me/portfolio/{itemId}', { params: { itemId: editing }, body: payload });
        setItems((cur) => (cur ?? []).map((x) => (x.id === it.id ? it : x)));
        setMsg({ kind: 'success', text: 'Đã cập nhật sản phẩm.' });
      } else {
        const it = await call<PortfolioItem>('POST /freelancers/me/portfolio', { body: payload });
        setItems((cur) => [it, ...(cur ?? [])]);
        setMsg({ kind: 'success', text: 'Đã thêm sản phẩm.' });
      }
      reset();
    } catch (err) { fail(err); } finally { setBusy(false); }
  }

  async function remove(id: string) {
    setMsg(null);
    try {
      await call('DELETE /freelancers/me/portfolio/{itemId}', { params: { itemId: id } });
      setItems((cur) => (cur ?? []).filter((x) => x.id !== id));
      if (editing === id) reset();
      setMsg({ kind: 'success', text: 'Đã xoá sản phẩm.' });
    } catch (err) { fail(err); }
  }

  const full = items.length >= MAX_PORTFOLIO_ITEMS && !editing;
  return (
    <section aria-labelledby="portfolio-h" className="mt-8 flex max-w-2xl flex-col gap-4 rounded-xl border border-border-default bg-bg-surface p-5 shadow-sm sm:p-8">
      <h2 id="portfolio-h" className="text-lg font-semibold text-text-primary">Sản phẩm đã làm</h2>
      {items.length === 0 ? <p className="text-text-secondary">Chưa có sản phẩm nào. Thêm vài sản phẩm để khách hàng tin tưởng hơn.</p> : (
        <ul className="flex flex-col gap-3">
          {items.map((it) => (
            <li key={it.id} className="flex flex-wrap items-start justify-between gap-3 border-b border-border-default pb-3 last:border-b-0">
              <div className="min-w-0">
                <p className="font-medium text-text-primary">{it.title}</p>
                {it.description && <p className="mt-1 whitespace-pre-wrap text-sm text-text-secondary">{it.description}</p>}
                {it.file_key && <button type="button" onClick={() => openFile(it.file_key!).catch(() => {})} className="mt-1 inline-flex items-center gap-1 text-sm font-medium text-primary underline"><Paperclip aria-hidden="true" className="size-3.5" />Xem tệp đính kèm</button>}
              </div>
              <div className="flex gap-2">
                <Button size="sm" variant="secondary" onClick={() => { setEditing(it.id); setTitle(it.title); setDescription(it.description ?? ''); setErrors({}); setFile(null); setFileKey(it.file_key ?? null); setFileErr(null); }}>Sửa</Button>
                <Button size="sm" variant="secondary" onClick={() => remove(it.id)} aria-label={`Xoá sản phẩm ${it.title}`}>Xoá</Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={submit} noValidate className="flex flex-col gap-4" aria-label={editing ? 'Sửa sản phẩm' : 'Thêm sản phẩm'}>
        <Field label="Tên sản phẩm" value={title} error={errors.title} onChange={(e) => setTitle(e.target.value)} />
        <TextAreaField id="pf-desc" label="Mô tả" rows={4} value={description} error={errors.description} onChange={(e) => setDescription(e.target.value)} />
        <div className="flex flex-col gap-1">
          <label htmlFor="pf-file" className="text-sm font-medium text-text-primary">Tệp đính kèm (ảnh PNG/JPEG hoặc PDF, tối đa 5 MB)</label>
          <input id="pf-file" type="file" accept="image/png,image/jpeg,application/pdf" className="text-sm text-text-secondary"
            onChange={(e) => { const f = e.target.files?.[0] ?? null; const bad = f ? validateFile(f) : null; setFileErr(bad); setFile(bad ? null : f); }} />
          {fileKey && !file && <p className="text-sm text-text-secondary">Đang dùng tệp đã tải lên.</p>}
          {fileErr && <p role="alert" className="text-sm text-danger">{fileErr}</p>}
        </div>
        {full && <Toast kind="danger" message={`Đã đạt tối đa ${MAX_PORTFOLIO_ITEMS} sản phẩm. Xoá bớt để thêm mới.`} />}
        {msg && <Toast kind={msg.kind} message={msg.text} />}
        <div className="flex flex-wrap gap-3">
          <Button type="submit" loading={busy} disabled={full}>{editing ? 'Lưu thay đổi' : 'Thêm sản phẩm'}</Button>
          {editing && <Button type="button" variant="secondary" onClick={reset}>Hủy sửa</Button>}
        </div>
      </form>
    </section>
  );
}
