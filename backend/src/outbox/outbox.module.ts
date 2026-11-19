import { Global, Inject, Injectable, Module } from '@nestjs/common';
import { Pool, PoolClient } from 'pg';
import { PG } from '../db/db.module';

export interface DomainEvent {
  type: string;
  aggregateType: string;
  aggregateId: string;
  payload?: Record<string, unknown>;
}

export interface OutboxRow extends DomainEvent { id: string }

/** Ghi sự kiện bằng đúng client của giao dịch đang mở: rollback thì sự kiện cũng biến mất. */
export async function enqueueEvent(client: PoolClient, e: DomainEvent): Promise<void> {
  await client.query(
    `INSERT INTO outbox(event_type, aggregate_type, aggregate_id, payload) VALUES ($1,$2,$3,$4)`,
    [e.type, e.aggregateType, e.aggregateId, JSON.stringify(e.payload ?? {})]);
}

@Injectable()
export class OutboxService {
  constructor(@Inject(PG) private db: Pool) {}

  /**
   * Lấy tối đa `limit` sự kiện chưa phát (khoá hàng, bỏ qua hàng đang bị worker khác giữ),
   * gọi `handler`, và chỉ đánh dấu đã phát khi handler không ném lỗi. Trả về số sự kiện đã phát.
   * Giao hàng ít nhất một lần: handler phải idempotent.
   */
  async dispatch(limit: number, handler: (e: OutboxRow) => Promise<void>): Promise<number> {
    const c = await this.db.connect();
    try {
      await c.query('BEGIN');
      const { rows } = await c.query(
        `SELECT id, event_type, aggregate_type, aggregate_id, payload FROM outbox
         WHERE published_at IS NULL ORDER BY id LIMIT $1 FOR UPDATE SKIP LOCKED`, [limit]);
      let done = 0;
      for (const r of rows) {
        await handler({ id: r.id, type: r.event_type, aggregateType: r.aggregate_type, aggregateId: r.aggregate_id, payload: r.payload });
        await c.query('UPDATE outbox SET published_at = now() WHERE id = $1', [r.id]);
        done++;
      }
      await c.query('COMMIT');
      return done;
    } catch (e) {
      await c.query('ROLLBACK');
      throw e;
    } finally {
      c.release();
    }
  }
}

@Global()
@Module({ providers: [OutboxService], exports: [OutboxService] })
export class OutboxModule {}
