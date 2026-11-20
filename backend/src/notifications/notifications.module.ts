import { Body, BadRequestException, Controller, Delete, Get, Put, Global, Query, HttpCode, Inject, Injectable, Module, NotFoundException, OnApplicationBootstrap, OnApplicationShutdown, Param, ParseIntPipe, Post, UseGuards } from '@nestjs/common';
import { IsBoolean } from 'class-validator';
import { Pool } from 'pg';
import { PG } from '../db';
import { AuthGuard, AuthUser, CurrentUser } from '../auth';
import { OutboxRow, OutboxService } from '../outbox';
import { FakeMailer, MAILER, Mailer } from './mailer';

/** Tiêu đề thông báo trong ứng dụng theo loại sự kiện (người nhận đã được chọn khi ghi sự kiện). */
export const NOTIFICATION_TITLES: Record<string, string> = {
  'proposal.submitted': 'Có báo giá mới cho việc của bạn',
  'proposal.withdrawn': 'Một freelancer đã rút báo giá khỏi việc của bạn',
  'milestone.changes_requested': 'Khách hàng yêu cầu chỉnh sửa bài nộp của bạn',
  'milestone.due_soon': 'Một giai đoạn sắp đến hạn',
  'kyc.decided': 'Kết quả xác minh danh tính của bạn đã có',
  'contract.cancelled': 'Hợp đồng đã bị hủy',
  'job.cancelled': 'Một việc bạn đã gửi báo giá đã bị hủy',
  'contract.created': 'Báo giá của bạn được nhận, hợp đồng đã tạo',
  'milestone.funded': 'Giai đoạn đã được nạp tiền',
  'milestone.submitted': 'Freelancer đã nộp giai đoạn, chờ bạn duyệt',
  'milestone.released': 'Giai đoạn đã được duyệt, tiền chuyển cho bạn (giả lập)',
  'dispute.opened': 'Một tranh chấp đã được mở trên giai đoạn của bạn',
  'dispute.resolved': 'Tranh chấp đã được phân xử',
  'job.invited': 'Bạn được mời báo giá cho một việc',
  'review.replied': 'Có người trả lời đánh giá của bạn',
  'message.sent': 'Bạn có tin nhắn mới',
};

/** Sự kiện miền → thư và thông báo trong ứng dụng (nếu có). Mọi nhánh phải idempotent: key = `outbox:<id>`. */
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
      for (const u of rows) {
        await this.mailer.send({ key: `outbox:${e.id}:${u.id}`, to: u.email, template: e.type, data: { aggregateId: e.aggregateId } });
        const title = NOTIFICATION_TITLES[e.type];
        const muted = await this.db.query('SELECT 1 FROM notification_prefs WHERE user_id=$1 AND type=$2 AND NOT enabled', [u.id, e.type]);
        if (title && !muted.rowCount) {
          const link = typeof e.payload?.link === 'string' && e.payload.link.startsWith('/') ? e.payload.link : null;
          await this.db.query(
            `INSERT INTO notifications(user_id, event_id, type, title, link) VALUES($1,$2,$3,$4,$5) ON CONFLICT (event_id, user_id) DO NOTHING`,
            [u.id, e.id, e.type, title, link]);
        }
      }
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

class PrefDto { @IsBoolean() enabled: boolean; }

@Controller('notifications')
@UseGuards(AuthGuard)
export class NotificationsController {
  constructor(@Inject(PG) private db: Pool) {}

  /** 50 thông báo mới nhất của chính người dùng, kèm số chưa đọc; lọc theo `type` và `unread=1`. */
  @Get() async list(@CurrentUser() u: AuthUser, @Query('type') type?: string, @Query('unread') unread?: string) {
    const { rows } = await this.db.query(
      `SELECT id, type, title, link, read_at, created_at FROM notifications
       WHERE user_id=$1 AND ($2::text IS NULL OR type=$2) AND ($3::boolean IS NOT TRUE OR read_at IS NULL) ORDER BY id DESC LIMIT 50`,
      [u.id, type || null, unread === '1' || unread === 'true']);
    const c = await this.db.query('SELECT count(*)::int AS n FROM notifications WHERE user_id=$1 AND read_at IS NULL', [u.id]);
    return { unread: c.rows[0].n, items: rows };
  }

  @Get('unread-count') async unreadCount(@CurrentUser() u: AuthUser) {
    const c = await this.db.query('SELECT count(*)::int AS n FROM notifications WHERE user_id=$1 AND read_at IS NULL', [u.id]);
    return { unread: c.rows[0].n };
  }

  /** Xóa mọi thông báo đã đọc của mình. */
  @Post('clear-read') @HttpCode(200) async clearRead(@CurrentUser() u: AuthUser) {
    const r = await this.db.query('DELETE FROM notifications WHERE user_id=$1 AND read_at IS NOT NULL', [u.id]);
    return { deleted: r.rowCount ?? 0 };
  }

  @Delete(':id') @HttpCode(200) async remove(@Param('id', ParseIntPipe) id: number, @CurrentUser() u: AuthUser) {
    const r = await this.db.query('DELETE FROM notifications WHERE id=$1 AND user_id=$2', [id, u.id]);
    if (!r.rowCount) throw new NotFoundException();
    return { id };
  }

  /** Tùy chọn thông báo trong ứng dụng theo loại; mặc định bật. Thư giao dịch không bị ảnh hưởng. */
  @Get('preferences') async prefs(@CurrentUser() u: AuthUser) {
    const { rows } = await this.db.query('SELECT type, enabled FROM notification_prefs WHERE user_id=$1', [u.id]);
    const off = new Map(rows.map((r) => [r.type as string, r.enabled as boolean]));
    return { items: Object.entries(NOTIFICATION_TITLES).map(([type, title]) => ({ type, title, enabled: off.get(type) ?? true })) };
  }

  @Put('preferences/:type') async setPref(@Param('type') type: string, @Body() d: PrefDto, @CurrentUser() u: AuthUser) {
    if (!(type in NOTIFICATION_TITLES)) throw new BadRequestException('Loại thông báo không hợp lệ');
    if (d.enabled) await this.db.query('DELETE FROM notification_prefs WHERE user_id=$1 AND type=$2', [u.id, type]);
    else await this.db.query(
      `INSERT INTO notification_prefs(user_id,type,enabled) VALUES($1,$2,false) ON CONFLICT (user_id,type) DO UPDATE SET enabled=false`, [u.id, type]);
    return { type, enabled: d.enabled };
  }

  @Post('read-all') @HttpCode(200) async readAll(@CurrentUser() u: AuthUser) {
    const r = await this.db.query('UPDATE notifications SET read_at=now() WHERE user_id=$1 AND read_at IS NULL', [u.id]);
    return { updated: r.rowCount ?? 0 };
  }

  @Post(':id/read') @HttpCode(200) async read(@Param('id', ParseIntPipe) id: number, @CurrentUser() u: AuthUser) {
    const r = await this.db.query('UPDATE notifications SET read_at=COALESCE(read_at, now()) WHERE id=$1 AND user_id=$2 RETURNING id', [id, u.id]);
    if (!r.rowCount) throw new NotFoundException();
    return { id };
  }
}

@Global()
@Module({
  controllers: [NotificationsController],
  providers: [{ provide: MAILER, useClass: FakeMailer }, OutboxWorker],
  exports: [MAILER, OutboxWorker],
})
export class NotificationsModule {}
