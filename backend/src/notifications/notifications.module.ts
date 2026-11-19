import { Global, Inject, Injectable, Module, OnApplicationBootstrap, OnApplicationShutdown } from '@nestjs/common';
import { Pool } from 'pg';
import { PG } from '../db';
import { OutboxRow, OutboxService } from '../outbox';
import { FakeMailer, MAILER, Mailer } from './mailer';

/** Sự kiện miền → thư (nếu có). Mọi nhánh phải idempotent: key = `outbox:<id>`. */
@Injectable()
export class OutboxWorker implements OnApplicationBootstrap, OnApplicationShutdown {
  private timer?: NodeJS.Timeout;
  constructor(private outbox: OutboxService, @Inject(MAILER) private mailer: Mailer, @Inject(PG) private db: Pool) {}

  private async handle(e: OutboxRow) {
    console.log(JSON.stringify({ level: 'info', msg: 'outbox.event', id: e.id, type: e.type,
      aggregateType: e.aggregateType, aggregateId: e.aggregateId }));
    // Sự kiện có danh sách người nhận (`notify`): thư giao dịch, gửi mỗi người một lần (khoá theo sự kiện + người nhận).
    const notify = Array.isArray(e.payload?.notify) ? (e.payload!.notify as string[]) : [];
    if (notify.length) {
      const { rows } = await this.db.query('SELECT id, email FROM users WHERE id = ANY($1::uuid[]) AND is_active', [notify]);
      for (const u of rows) await this.mailer.send({ key: `outbox:${e.id}:${u.id}`, to: u.email, template: e.type, data: { aggregateId: e.aggregateId } });
    }
    if (e.type === 'job.created') {
      const { rows } = await this.db.query('SELECT email FROM users WHERE id=$1 AND is_active AND processing_restricted_at IS NULL', [e.payload?.clientId]);
      if (rows[0]) await this.mailer.send({ key: `outbox:${e.id}`, to: rows[0].email, template: 'job.created', data: { jobId: e.aggregateId } });
    }
  }

  /** Phát một lô sự kiện; trả về số sự kiện đã xử lý. */
  runOnce(limit = 50) {
    return this.outbox.dispatch(limit, (e) => this.handle(e));
  }

  /** Chỉ chạy nền khi đặt OUTBOX_WORKER_INTERVAL_MS (mặc định tắt, nên test không bị chạy ngầm). */
  onApplicationBootstrap() {
    const ms = Number(process.env.OUTBOX_WORKER_INTERVAL_MS);
    if (!ms) return;
    this.timer = setInterval(() => { this.runOnce().catch((err) =>
      console.error(JSON.stringify({ level: 'error', msg: 'outbox.worker.failed', error: String(err) }))); }, ms);
    this.timer.unref();
  }
  onApplicationShutdown() { if (this.timer) clearInterval(this.timer); }
}

@Global()
@Module({
  providers: [{ provide: MAILER, useClass: FakeMailer }, OutboxWorker],
  exports: [MAILER, OutboxWorker],
})
export class NotificationsModule {}
