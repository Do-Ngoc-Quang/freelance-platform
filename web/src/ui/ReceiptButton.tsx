'use client';
import { useState } from 'react';
import { ApiError } from '@/lib/api';
import { call } from '@/lib/client';
import { formatDate } from '@/lib/format';
import { Button } from './Button';
import { Modal } from './Modal';
import { MoneyAmount } from './MoneyAmount';
import { Toast } from './Toast';

interface Receipt { number: string; kind: 'fund' | 'release' | 'refund'; at: string; currency: string; gross: number; fee: number; net: number; refunded: number; feeBps: number | null; promoCode: string | null }
const KIND: Record<Receipt['kind'], string> = { fund: 'Biên nhận nạp tiền ký quỹ', release: 'Biên nhận giải ngân', refund: 'Biên nhận hoàn tiền' };

/** Biên nhận (giả lập) của một giai đoạn, lấy từ sổ cái; có nút in. */
export function ReceiptButton({ milestoneId, title }: { milestoneId: string; title: string }) {
  const [open, setOpen] = useState(false);
  const [list, setList] = useState<Receipt[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  async function show() {
    setOpen(true); setErr(null);
    try { setList((await call<{ receipts: Receipt[] }>('GET /milestones/{id}/receipts', { params: { id: milestoneId } })).receipts); }
    catch (e) { setErr(e instanceof ApiError ? e.message : 'Không kết nối được máy chủ'); }
  }
  return (
    <>
      <Button variant="ghost" size="sm" onClick={show}>Biên nhận</Button>
      <Modal open={open} title={`Biên nhận: ${title}`} onClose={() => setOpen(false)}
        footer={<><Button variant="ghost" onClick={() => setOpen(false)}>Đóng</Button><Button variant="secondary" onClick={() => window.print()}>In</Button></>}>
        {err && <Toast kind="danger" message={err} />}
        {list && list.length === 0 && <p className="text-sm text-text-secondary">Chưa có giao dịch nào cho giai đoạn này.</p>}
        <ul className="flex flex-col gap-4">
          {list?.map((r) => (
            <li key={r.number} className="rounded-lg border border-border-default p-3 text-sm">
              <p className="font-semibold text-text-primary">{KIND[r.kind]} · {r.number}</p>
              <p className="text-text-secondary">{formatDate(r.at)} · thanh toán giả lập</p>
              <dl className="mt-2 flex flex-col gap-1">
                <div className="flex justify-between"><dt>Tổng số tiền</dt><dd><MoneyAmount amount={r.gross} currency={r.currency} /></dd></div>
                {r.kind === 'release' && <>
                  <div className="flex justify-between"><dt>Phí nền tảng{r.feeBps != null ? ` (${r.feeBps / 100}%)` : ''}{r.promoCode ? ` · mã ${r.promoCode}` : ''}</dt><dd><MoneyAmount amount={r.fee} currency={r.currency} /></dd></div>
                  <div className="flex justify-between font-medium"><dt>Freelancer nhận</dt><dd><MoneyAmount amount={r.net} currency={r.currency} /></dd></div>
                </>}
                {r.kind === 'refund' && <div className="flex justify-between font-medium"><dt>Hoàn cho khách hàng</dt><dd><MoneyAmount amount={r.refunded} currency={r.currency} /></dd></div>}
              </dl>
            </li>
          ))}
        </ul>
      </Modal>
    </>
  );
}
