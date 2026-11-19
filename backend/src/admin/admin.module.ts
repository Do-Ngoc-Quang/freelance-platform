import { BadRequestException, ConflictException, Controller, ForbiddenException, Get, HttpCode, Query, Inject, Injectable, Module, NotFoundException, Param, ParseUUIDPipe, Post, UseGuards, Body } from '@nestjs/common';
import { IsString, MaxLength, MinLength } from 'class-validator';
import { Pool } from 'pg';
import { PG } from '../db';
import { AuthGuard, AuthUser, CurrentUser, Roles } from '../auth';

class LockDto { @IsString() @MinLength(3) @MaxLength(500) reason: string; }

/** Khóa/mở khóa người dùng. Khóa thu hồi mọi phiên ngay, nên token cũ hết hiệu lực tức thì. */
@Injectable()
export class AdminService {
  constructor(@Inject(PG) private db: Pool) {}

  private async setActive(id: string, adminId: string, active: boolean, reason: string) {
    if (id === adminId) throw new BadRequestException('Không thể tự khóa chính mình');
    const c = await this.db.connect();
    try {
      await c.query('BEGIN');
      const u = (await c.query('SELECT id, role, is_active, anonymized_at FROM users WHERE id=$1 FOR UPDATE', [id])).rows[0];
      if (!u) throw new NotFoundException();
      if (u.role === 'admin') throw new ForbiddenException('Không khóa được tài khoản quản trị');
      if (u.anonymized_at) throw new ConflictException('Tài khoản đã bị xóa dữ liệu');
      if (u.is_active === active) throw new ConflictException(active ? 'Tài khoản đang hoạt động' : 'Tài khoản đã bị khóa');
      await c.query('UPDATE users SET is_active=$2 WHERE id=$1', [id, active]);
      if (!active) await c.query('UPDATE sessions SET revoked_at=now() WHERE user_id=$1 AND revoked_at IS NULL', [id]);
      await c.query(`INSERT INTO audit_log(actor_id, action, entity, entity_id, detail) VALUES($1::uuid,$2,'user',$3::text,$4)`,
        [adminId, active ? 'user.unlocked' : 'user.locked', id, { reason }]);
      await c.query('COMMIT');
      return { id, is_active: active };
    } catch (e) { await c.query('ROLLBACK'); throw e; } finally { c.release(); }
  }
  /** Số liệu tổng quan cho quản trị: chỉ đọc, tính từ bảng nguồn và sổ cái (không có dữ liệu cá nhân). */
  async stats() {
    const one = async (sql: string) => (await this.db.query(sql)).rows[0];
    const group = async (sql: string) => Object.fromEntries((await this.db.query(sql)).rows.map((r) => [r.k, Number(r.n)]));
    const money = await one(`SELECT
        COALESCE(sum(-amount) FILTER (WHERE account='client'),0)::bigint AS funded,
        COALESCE(sum(amount)  FILTER (WHERE account='freelancer'),0)::bigint AS paid_out,
        COALESCE(sum(amount)  FILTER (WHERE account='platform_fee'),0)::bigint AS platform_fee,
        COALESCE(sum(amount)  FILTER (WHERE account='refund'),0)::bigint AS refunded,
        COALESCE(sum(amount)  FILTER (WHERE account='escrow'),0)::bigint AS in_escrow
      FROM ledger_entries`);
    return {
      users: await group(`SELECT role::text AS k, count(*) AS n FROM users WHERE is_active AND anonymized_at IS NULL GROUP BY 1`),
      newUsers30d: Number((await one(`SELECT count(*) AS n FROM users WHERE created_at > now() - interval '30 days'`)).n),
      jobs: await group(`SELECT status::text AS k, count(*) AS n FROM jobs GROUP BY 1`),
      contracts: await group(`SELECT status::text AS k, count(*) AS n FROM contracts GROUP BY 1`),
      queue: {
        openDisputes: Number((await one(`SELECT count(*) AS n FROM disputes WHERE status IN ('open','under_review')`)).n),
        openReports: Number((await one(`SELECT count(*) AS n FROM reports WHERE status='open'`)).n),
        kycPending: Number((await one(`SELECT count(*) AS n FROM users WHERE kyc_status='pending'`)).n),
      },
      money: { funded: Number(money.funded), paidOut: Number(money.paid_out), platformFee: Number(money.platform_fee),
               refunded: Number(money.refunded), inEscrow: Number(money.in_escrow) },
    };
  }

  /** Nhật ký kiểm toán (chỉ đọc), mới nhất trước, phân trang cursor theo id; lọc theo hành động/đối tượng. */
  async audit(action?: string, entity?: string, limit = 50, cursor?: string) {
    const n = Math.min(Math.max(limit, 1), 100);
    if (cursor && !/^\d{1,18}$/.test(cursor)) throw new BadRequestException('cursor không hợp lệ');
    const { rows } = await this.db.query(
      `SELECT a.id, a.action, a.entity, a.entity_id, a.detail, a.created_at, a.actor_id, u.full_name AS actor_name
         FROM audit_log a LEFT JOIN users u ON u.id=a.actor_id
        WHERE ($1::text IS NULL OR a.action = $1) AND ($2::text IS NULL OR a.entity = $2)
          AND ($3::bigint IS NULL OR a.id < $3::bigint)
        ORDER BY a.id DESC LIMIT $4`, [action || null, entity || null, cursor || null, n + 1]);
    const items = rows.slice(0, n);
    return { items, nextCursor: rows.length > n ? String(items[items.length - 1].id) : null };
  }

  lock(id: string, adminId: string, reason: string) { return this.setActive(id, adminId, false, reason); }
  unlock(id: string, adminId: string, reason: string) { return this.setActive(id, adminId, true, reason); }
}

@Controller('admin')
@UseGuards(AuthGuard)
@Roles('admin')
export class AdminController {
  constructor(private s: AdminService) {}
  @Get('stats') stats() { return this.s.stats(); }
  @Get('audit') audit(@Query('action') action?: string, @Query('entity') entity?: string, @Query('limit') limit?: string, @Query('cursor') cursor?: string) {
    return this.s.audit(action, entity, Number(limit) || 50, cursor);
  }
  @Post('users/:id/lock') @HttpCode(200) lock(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser, @Body() d: LockDto) { return this.s.lock(id, u.id, d.reason); }
  @Post('users/:id/unlock') @HttpCode(200) unlock(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser, @Body() d: LockDto) { return this.s.unlock(id, u.id, d.reason); }
}

@Module({ providers: [AdminService], controllers: [AdminController] })
export class AdminModule {}
