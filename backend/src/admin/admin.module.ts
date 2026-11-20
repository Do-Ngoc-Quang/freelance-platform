import { BadRequestException, ConflictException, Controller, ForbiddenException, Get, Header, HttpCode, Query, Inject, Injectable, Module, NotFoundException, Param, ParseUUIDPipe, Post, UseGuards, Body } from '@nestjs/common';
import { IsString, MaxLength, MinLength } from 'class-validator';
import { Pool } from 'pg';
import { PG } from '../db';
import { AuthGuard, AuthUser, CurrentUser, Roles } from '../auth';
import { csvCell } from '../contracts';
import { enqueueEvent } from '../outbox';

class RemoveDto { @IsString() @MinLength(3) @MaxLength(500) reason: string; }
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

  private csv(head: string[], rows: unknown[][]) {
    return '﻿' + [head, ...rows].map((l) => l.map(csvCell).join(',')).join('\r\n') + '\r\n';
  }

  private cursorOf(cursor?: string): [string | null, string | null] {
    if (!cursor) return [null, null];
    const [at, id] = Buffer.from(cursor, 'base64url').toString().split('|');
    if (!at || isNaN(Date.parse(at)) || !/^[0-9a-f-]{36}$/.test(id ?? '')) throw new BadRequestException('cursor không hợp lệ');
    return [at, id];
  }

  /** Danh sách người dùng (không gồm mật khẩu), lọc theo từ khóa/vai trò/trạng thái, mới nhất trước, cursor. */
  async users(q?: string, role?: string, active?: string, limit = 30, cursor?: string) {
    if (role && !['client', 'freelancer', 'admin'].includes(role)) throw new BadRequestException('role không hợp lệ');
    if (active && !['true', 'false'].includes(active)) throw new BadRequestException('active phải là true hoặc false');
    const n = Math.min(Math.max(limit, 1), 100);
    const [at, id] = this.cursorOf(cursor);
    const { rows } = await this.db.query(
      `SELECT id, email, role, full_name, country_code, kyc_status, is_active, created_at FROM users
       WHERE anonymized_at IS NULL
         AND ($1::text IS NULL OR strpos(lower(email::text), lower($1)) > 0 OR strpos(lower(full_name), lower($1)) > 0)
         AND ($2::text IS NULL OR role::text = $2) AND ($3::boolean IS NULL OR is_active = $3::boolean)
         AND ($4::timestamptz IS NULL OR (created_at, id) < ($4::timestamptz, $5::uuid))
       ORDER BY created_at DESC, id DESC LIMIT $6`, [q?.trim() || null, role || null, active || null, at, id, n + 1]);
    const items = rows.slice(0, n);
    const last = items[items.length - 1];
    return { items, nextCursor: rows.length > n && last ? Buffer.from(`${(last.created_at as Date).toISOString()}|${last.id}`).toString('base64url') : null };
  }

  async usersCsv(q?: string, role?: string, active?: string) {
    const { items } = await this.users(q, role, active, 100);
    return this.csv(['Mã', 'Email', 'Vai trò', 'Họ tên', 'Quốc gia', 'KYC', 'Hoạt động', 'Ngày tạo'],
      items.map((u) => [u.id, u.email, u.role, u.full_name, u.country_code, u.kyc_status, u.is_active ? 'có' : 'không', new Date(u.created_at).toISOString()]));
  }

  /** Chi tiết một người dùng cho quản trị: số đếm hoạt động và lý do khóa gần nhất. */
  async userDetail(id: string) {
    const u = (await this.db.query(
      `SELECT id, email, role, full_name, country_code, kyc_status, is_active, anonymized_at, created_at FROM users WHERE id=$1`, [id])).rows[0];
    if (!u) throw new NotFoundException();
    const n = async (sql: string) => Number((await this.db.query(sql, [id])).rows[0].n);
    const lock = (await this.db.query(
      `SELECT action, detail, created_at FROM audit_log WHERE entity='user' AND entity_id=$1 AND action IN ('user.locked','user.unlocked') ORDER BY id DESC LIMIT 1`, [id])).rows[0];
    return { ...u,
      counts: {
        jobs: await n(`SELECT count(*) AS n FROM jobs WHERE client_id=$1`),
        proposals: await n(`SELECT count(*) AS n FROM proposals WHERE freelancer_id=$1`),
        contracts: await n(`SELECT count(*) AS n FROM contracts WHERE client_id=$1 OR freelancer_id=$1`),
        reportsAgainst: await n(`SELECT count(*) AS n FROM reports WHERE target_type='user' AND target_id=$1::text`),
      },
      lastLock: lock ? { action: lock.action, reason: lock.detail?.reason ?? null, at: lock.created_at } : null };
  }

  /** Danh sách việc để kiểm duyệt: lọc theo trạng thái và từ khóa tiêu đề, cursor. */
  async jobs(status?: string, q?: string, limit = 30, cursor?: string) {
    if (status && !['open', 'in_progress', 'closed', 'cancelled'].includes(status)) throw new BadRequestException('status không hợp lệ');
    const n = Math.min(Math.max(limit, 1), 100);
    const [at, id] = this.cursorOf(cursor);
    const { rows } = await this.db.query(
      `SELECT j.id, j.title, j.status, j.budget_min, j.budget_max, j.created_at, j.client_id, u.full_name AS client_name,
              (SELECT count(*)::int FROM reports r WHERE r.target_type='job' AND r.target_id=j.id::text AND r.status='open') AS open_reports
       FROM jobs j JOIN users u ON u.id=j.client_id
       WHERE j.status <> 'draft' AND ($1::text IS NULL OR j.status::text = $1)
         AND ($2::text IS NULL OR strpos(lower(j.title), lower($2)) > 0)
         AND ($3::timestamptz IS NULL OR (j.created_at, j.id) < ($3::timestamptz, $4::uuid))
       ORDER BY j.created_at DESC, j.id DESC LIMIT $5`, [status || null, q?.trim() || null, at, id, n + 1]);
    const items = rows.slice(0, n);
    const last = items[items.length - 1];
    return { items, nextCursor: rows.length > n && last ? Buffer.from(`${(last.created_at as Date).toISOString()}|${last.id}`).toString('base64url') : null };
  }

  /** Gỡ việc vi phạm: chuyển sang đã hủy, từ chối báo giá chưa xử lý, ghi nhật ký kiểm toán; không đụng việc đã có hợp đồng đang chạy. */
  async removeJob(id: string, adminId: string, reason: string) {
    const c = await this.db.connect();
    try {
      await c.query('BEGIN');
      const j = (await c.query('SELECT status FROM jobs WHERE id=$1 FOR UPDATE', [id])).rows[0];
      if (!j) throw new NotFoundException();
      if (!['open', 'closed'].includes(j.status)) throw new ConflictException('Chỉ gỡ được việc đang mở hoặc đã đóng');
      const live = await c.query(`SELECT 1 FROM contracts WHERE job_id=$1 AND status <> 'cancelled'`, [id]);
      if (live.rowCount) throw new ConflictException('Việc đã có hợp đồng, xử lý qua hợp đồng');
      await c.query(`UPDATE jobs SET status='cancelled' WHERE id=$1`, [id]);
      const rej = await c.query(`UPDATE proposals SET status='rejected' WHERE job_id=$1 AND status IN ('submitted','shortlisted') RETURNING freelancer_id`, [id]);
      if (rej.rows.length) await enqueueEvent(c, { type: 'job.cancelled', aggregateType: 'job', aggregateId: id,
        payload: { notify: rej.rows.map((r) => r.freelancer_id), link: `/jobs/${id}` } });
      await c.query(`INSERT INTO audit_log(actor_id, action, entity, entity_id, detail) VALUES($1::uuid,'job.removed','job',$2::text,$3)`, [adminId, id, { reason }]);
      await c.query('COMMIT');
      return { id, status: 'cancelled' };
    } catch (e) { await c.query('ROLLBACK'); throw e; } finally { c.release(); }
  }

  /** Chuỗi thời gian theo ngày (người dùng mới, việc mới, hợp đồng mới), đủ mọi ngày kể cả ngày không có số liệu. */
  async timeseries(days = 30) {
    const d = Math.min(Math.max(days, 1), 90);
    const { rows } = await this.db.query(
      `SELECT to_char(g.day, 'YYYY-MM-DD') AS day,
              (SELECT count(*)::int FROM users WHERE created_at >= g.day AND created_at < g.day + 1) AS users,
              (SELECT count(*)::int FROM jobs WHERE created_at >= g.day AND created_at < g.day + 1) AS jobs,
              (SELECT count(*)::int FROM contracts WHERE created_at >= g.day AND created_at < g.day + 1) AS contracts
       FROM (SELECT d::date AS day FROM generate_series(current_date - ($1::int - 1), current_date, interval '1 day') d) g ORDER BY g.day`, [d]);
    return { days: d, items: rows };
  }

  /**
   * Đối soát sổ cái (chỉ đọc): tổng mọi bút toán phải bằng 0, mỗi giai đoạn cũng cân bằng,
   * và số dư ký quỹ khớp trạng thái giai đoạn (đang ký quỹ = số tiền, còn lại = 0).
   */
  async reconcile() {
    const total = Number((await this.db.query('SELECT COALESCE(sum(amount),0)::bigint AS s FROM ledger_entries')).rows[0].s);
    const unbalanced = (await this.db.query(
      `SELECT milestone_id AS id, sum(amount)::bigint AS balance FROM ledger_entries WHERE milestone_id IS NOT NULL
       GROUP BY milestone_id HAVING sum(amount) <> 0 LIMIT 100`)).rows.map((r) => ({ id: r.id, balance: Number(r.balance) }));
    const mism = (await this.db.query(
      `SELECT m.id, m.status, m.amount::bigint AS amount, COALESCE(e.bal,0)::bigint AS escrow
       FROM milestones m LEFT JOIN (SELECT milestone_id, sum(amount) AS bal FROM ledger_entries WHERE account='escrow' GROUP BY milestone_id) e ON e.milestone_id=m.id
       WHERE COALESCE(e.bal,0) <> CASE WHEN m.status IN ('funded','submitted','disputed') THEN m.amount ELSE 0 END
         AND m.status IN ('pending','funded','submitted','disputed','released','refunded') LIMIT 100`)).rows
      .map((r) => ({ id: r.id, status: r.status, expected: ['funded', 'submitted', 'disputed'].includes(r.status) ? Number(r.amount) : 0, actual: Number(r.escrow) }));
    return { ok: total === 0 && !unbalanced.length && !mism.length, total, unbalancedMilestones: unbalanced, escrowMismatches: mism };
  }

  async auditCsv(action?: string, entity?: string) {
    const { items } = await this.audit(action, entity, 100);
    return this.csv(['Số', 'Thời điểm', 'Người thực hiện', 'Hành động', 'Đối tượng', 'Mã đối tượng', 'Chi tiết'],
      items.map((r) => [r.id, new Date(r.created_at).toISOString(), r.actor_name ?? '', r.action, r.entity, r.entity_id, r.detail ? JSON.stringify(r.detail) : '']));
  }

  /** Hàng đợi xác minh danh tính (đang chờ), cũ nhất trước. */
  async kycQueue() {
    const { rows } = await this.db.query(
      `SELECT id, email, full_name, country_code, created_at FROM users WHERE kyc_status='pending' AND is_active ORDER BY created_at, id LIMIT 100`);
    return { items: rows };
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
  @Get('users') users(@Query('q') q?: string, @Query('role') role?: string, @Query('active') active?: string, @Query('limit') limit?: string, @Query('cursor') cursor?: string) {
    return this.s.users(q, role || undefined, active || undefined, Number(limit) || 30, cursor || undefined);
  }
  @Get('users/export') @Header('Content-Type', 'text/csv; charset=utf-8') @Header('Content-Disposition', 'attachment; filename="nguoi-dung.csv"')
  usersCsv(@Query('q') q?: string, @Query('role') role?: string, @Query('active') active?: string) { return this.s.usersCsv(q, role || undefined, active || undefined); }
  @Get('users/:id') userDetail(@Param('id', ParseUUIDPipe) id: string) { return this.s.userDetail(id); }
  @Get('jobs') jobs(@Query('status') status?: string, @Query('q') q?: string, @Query('limit') limit?: string, @Query('cursor') cursor?: string) {
    return this.s.jobs(status || undefined, q, Number(limit) || 30, cursor || undefined);
  }
  @Post('jobs/:id/remove') @HttpCode(200) removeJob(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser, @Body() d: RemoveDto) { return this.s.removeJob(id, u.id, d.reason); }
  @Get('stats/timeseries') timeseries(@Query('days') days?: string) { return this.s.timeseries(Number(days) || 30); }
  @Get('ledger/reconcile') reconcile() { return this.s.reconcile(); }
  @Get('audit/export') @Header('Content-Type', 'text/csv; charset=utf-8') @Header('Content-Disposition', 'attachment; filename="nhat-ky-kiem-toan.csv"')
  auditCsv(@Query('action') action?: string, @Query('entity') entity?: string) { return this.s.auditCsv(action, entity); }
  @Get('kyc') kycQueue() { return this.s.kycQueue(); }
  @Post('users/:id/lock') @HttpCode(200) lock(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser, @Body() d: LockDto) { return this.s.lock(id, u.id, d.reason); }
  @Post('users/:id/unlock') @HttpCode(200) unlock(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser, @Body() d: LockDto) { return this.s.unlock(id, u.id, d.reason); }
}

@Module({ providers: [AdminService], controllers: [AdminController] })
export class AdminModule {}
