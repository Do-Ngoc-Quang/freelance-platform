import { Inject, Injectable } from '@nestjs/common';
import { Pool, PoolClient } from 'pg';
import { PG } from '../db';

export type Account = 'client' | 'escrow' | 'freelancer' | 'platform_fee' | 'refund';
export interface Entry { account: Account; userId?: string | null; amount: number }

/** Tách tiền: phí làm tròn xuống, phần còn lại về freelancer, tổng luôn bằng amount. */
export function splitFee(amount: number, feeBps: number) {
  if (!Number.isInteger(amount) || amount <= 0) throw new Error('amount phải là số nguyên dương');
  if (!Number.isInteger(feeBps) || feeBps < 0 || feeBps > 5000) throw new Error('feeBps không hợp lệ');
  const fee = Math.floor((amount * feeBps) / 10000);
  return { fee, net: amount - fee };
}

/**
 * Sổ cái chỉ thêm. Mỗi sự kiện = một nhóm bút toán cùng idempotency prefix;
 * gọi lại cùng key không tạo bản ghi mới (ON CONFLICT DO NOTHING).
 */
@Injectable()
export class LedgerService {
  constructor(@Inject(PG) private db: Pool) {}

  private async post(c: PoolClient, key: string, milestoneId: string, currency: string, entries: Entry[], providerRef?: string) {
    if (entries.reduce((s, e) => s + e.amount, 0) !== 0) throw new Error('Bút toán không cân bằng');
    let n = 0;
    for (const e of entries) {
      const r = await c.query(
        `INSERT INTO ledger_entries(idempotency_key,milestone_id,account,user_id,amount,currency,provider_ref)
         VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT (idempotency_key) DO NOTHING`,
        [`${key}:${n++}`, milestoneId, e.account, e.userId ?? null, e.amount, currency, providerRef ?? null]);
      if (!r.rowCount && n === 1) return false; // sự kiện đã ghi trước đó
    }
    return true;
  }

  private async tx<T>(fn: (c: PoolClient) => Promise<T>) {
    const c = await this.db.connect();
    try { await c.query('BEGIN'); const r = await fn(c); await c.query('COMMIT'); return r; }
    catch (e) { await c.query('ROLLBACK'); throw e; } finally { c.release(); }
  }

  /** Client nạp tiền: client -X, escrow +X. */
  fund(key: string, milestoneId: string, clientId: string, amount: number, currency: string, providerRef?: string) {
    return this.tx((c) => this.post(c, key, milestoneId, currency,
      [{ account: 'client', userId: clientId, amount: -amount }, { account: 'escrow', amount }], providerRef));
  }

  /** Giải ngân: escrow -X, freelancer +net, platform_fee +fee. */
  release(key: string, milestoneId: string, freelancerId: string, amount: number, feeBps: number, currency: string, providerRef?: string) {
    const { fee, net } = splitFee(amount, feeBps);
    const entries: Entry[] = [{ account: 'escrow', amount: -amount }, { account: 'freelancer', userId: freelancerId, amount: net }];
    if (fee > 0) entries.push({ account: 'platform_fee', amount: fee });
    return this.tx((c) => this.post(c, key, milestoneId, currency, entries, providerRef));
  }

  /** Như refund nhưng chạy trong giao dịch của người gọi (để hủy hợp đồng nguyên tử). */
  refundIn(c: PoolClient, key: string, milestoneId: string, amount: number, currency: string, providerRef?: string) {
    return this.post(c, key, milestoneId, currency,
      [{ account: 'escrow', amount: -amount }, { account: 'refund', amount }], providerRef);
  }

  /** Hoàn tiền cho client: escrow -X, refund +X. */
  refund(key: string, milestoneId: string, amount: number, currency: string, providerRef?: string) {
    return this.tx((c) => this.post(c, key, milestoneId, currency,
      [{ account: 'escrow', amount: -amount }, { account: 'refund', amount }], providerRef));
  }
}
