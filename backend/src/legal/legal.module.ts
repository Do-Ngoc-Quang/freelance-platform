import { BadRequestException, Body, ConflictException, Controller, Get, HttpCode, Inject, Injectable, Module, OnApplicationBootstrap, OnApplicationShutdown, Param, ParseUUIDPipe, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { IsBoolean, IsInt, IsOptional, IsString, Length, Min, MinLength } from 'class-validator';
import { Pool } from 'pg';
import { PG } from '../db';
import { AuthGuard, AuthUser, CurrentUser, Roles } from '../auth';
import { MAILER, Mailer } from '../notifications';
import { LEGAL_VERSIONS, legalConfirmed } from './versions';

class MarketingDto { @IsBoolean() granted: boolean; }
class RectifyDto {
  @IsOptional() @IsString() @MinLength(1) fullName?: string;
  @IsOptional() @IsString() @Length(2, 2) countryCode?: string;
}
class RestrictDto { @IsBoolean() restricted: boolean; }
class BreachDto {
  @IsString() @MinLength(10) description: string;
  @IsOptional() @IsInt() @Min(0) affectedCount?: number;
}

/** Thời hạn lưu trữ (ngày), cấu hình bằng biến môi trường. Sổ cái và nhật ký kiểm toán KHÔNG bị dọn (nghĩa vụ kế toán/kiểm toán). */
const days = (name: string, d: number) => { const v = Number(process.env[name] ?? d); return Number.isInteger(v) && v >= 1 ? v : d; };
export const retention = () => ({
  loginFailures: days('RETENTION_LOGIN_FAILURES_DAYS', 1),
  sessions: days('RETENTION_SESSIONS_DAYS', 30),
  passwordResets: days('RETENTION_PASSWORD_RESETS_DAYS', 7),
  outbox: days('RETENTION_OUTBOX_DAYS', 30),
});

@Injectable()
export class LegalService {
  constructor(@Inject(PG) private db: Pool, @Inject(MAILER) private mailer: Mailer) {}

  status() {
    return {
      versions: LEGAL_VERSIONS,
      confirmed: legalConfirmed(), // false = bản nháp, chưa luật sư xác nhận, không mở cho người dùng thật
      paymentsLive: false,
    };
  }

  /** Sửa dữ liệu không chính xác (quyền chỉnh sửa). */
  async rectify(userId: string, d: RectifyDto) {
    const r = await this.db.query(
      `UPDATE users SET full_name = COALESCE($2, full_name), country_code = COALESCE(upper($3), country_code)
       WHERE id=$1 AND is_active RETURNING id, email, full_name, country_code`, [userId, d.fullName ?? null, d.countryCode ?? null]);
    await this.db.query(`INSERT INTO data_requests(user_id,kind,status,completed_at) VALUES($1,'rectify','done',now())`, [userId]);
    await this.db.query(`INSERT INTO audit_log(actor_id,action,entity,entity_id) VALUES($1::uuid,'account.rectified','user',$1::text)`, [userId]);
    return r.rows[0];
  }

  /** Hạn chế xử lý: tắt tiếp thị và không gửi thông báo không thiết yếu cho tới khi bỏ hạn chế. */
  async restrict(userId: string, restricted: boolean, m: { ip?: string; ua?: string }) {
    await this.db.query(`UPDATE users SET processing_restricted_at = ${restricted ? 'now()' : 'NULL'} WHERE id=$1`, [userId]);
    if (restricted) await this.setMarketing(userId, false, m);
    await this.db.query(`INSERT INTO data_requests(user_id,kind,status,reason,completed_at) VALUES($1,'restrict','done',$2,now())`,
      [userId, restricted ? 'restricted' : 'unrestricted']);
    return { restricted };
  }

  /** Ghi nhận vi phạm dữ liệu; trả về hạn dự kiến thông báo (72 giờ là giả định, chưa xác nhận pháp lý). */
  async reportBreach(adminId: string, d: BreachDto) {
    const r = await this.db.query(
      `INSERT INTO data_breaches(description, affected_count, created_by) VALUES($1,$2,$3) RETURNING *`,
      [d.description, d.affectedCount ?? null, adminId]);
    await this.db.query(`INSERT INTO audit_log(actor_id,action,entity,entity_id) VALUES($1::uuid,'breach.reported','breach',$2::text)`, [adminId, r.rows[0].id]);
    return { ...r.rows[0], notifyBy: new Date(new Date(r.rows[0].detected_at).getTime() + 72 * 3600_000).toISOString() };
  }

  async markAuthorityNotified(id: string, adminId: string) {
    const r = await this.db.query(`UPDATE data_breaches SET authority_notified_at = COALESCE(authority_notified_at, now()) WHERE id=$1 RETURNING *`, [id]);
    if (!r.rows[0]) throw new BadRequestException('Không tìm thấy vụ việc');
    await this.db.query(`INSERT INTO audit_log(actor_id,action,entity,entity_id) VALUES($1::uuid,'breach.authority_notified','breach',$2::text)`, [adminId, id]);
    return r.rows[0];
  }

  /** Thông báo cho mọi người dùng còn hoạt động (thư giả lập, idempotent theo vụ việc + người dùng). */
  async notifyUsers(id: string, adminId: string) {
    const b = await this.db.query('SELECT 1 FROM data_breaches WHERE id=$1', [id]);
    if (!b.rowCount) throw new BadRequestException('Không tìm thấy vụ việc');
    const { rows } = await this.db.query('SELECT id, email FROM users WHERE is_active');
    for (const u of rows) await this.mailer.send({ key: `breach:${id}:${u.id}`, to: u.email, template: 'data.breach', data: { breachId: id } });
    await this.db.query(`UPDATE data_breaches SET users_notified_at = COALESCE(users_notified_at, now()) WHERE id=$1`, [id]);
    await this.db.query(`INSERT INTO audit_log(actor_id,action,entity,entity_id,detail) VALUES($1::uuid,'breach.users_notified','breach',$2::text,$3)`,
      [adminId, id, JSON.stringify({ recipients: rows.length })]);
    return { recipients: rows.length };
  }

  /** Dọn dữ liệu quá hạn lưu trữ. Idempotent; trả về số dòng đã xoá theo bảng. */
  async cleanup() {
    const r = retention();
    const del = async (sql: string, n: number) => (await this.db.query(sql, [n])).rowCount ?? 0;
    return {
      loginFailures: await del(`DELETE FROM login_failures WHERE created_at < now() - ($1 || ' days')::interval`, r.loginFailures),
      sessions: await del(`DELETE FROM sessions WHERE (revoked_at < now() - ($1 || ' days')::interval) OR (expires_at < now() - ($1 || ' days')::interval)`, r.sessions),
      passwordResets: await del(`DELETE FROM password_resets WHERE (used_at IS NOT NULL OR expires_at < now()) AND created_at < now() - ($1 || ' days')::interval`, r.passwordResets),
      outbox: await del(`DELETE FROM outbox WHERE published_at IS NOT NULL AND published_at < now() - ($1 || ' days')::interval`, r.outbox),
      notifications: await del(`DELETE FROM notifications WHERE read_at IS NOT NULL AND created_at < now() - ($1 || ' days')::interval`, r.outbox),
    };
  }

  /** Đồng ý hiện hành của người dùng cho từng mục đích (bản ghi mới nhất). */
  async consents(userId: string) {
    const { rows } = await this.db.query(
      `SELECT DISTINCT ON (purpose) purpose, version, granted, created_at
         FROM consents WHERE user_id=$1 ORDER BY purpose, id DESC`, [userId]);
    return rows;
  }

  /** Rút/cấp lại đồng ý tiếp thị bất kỳ lúc nào. Các mục terms/privacy không rút riêng lẻ (xoá tài khoản thay thế). */
  async setMarketing(userId: string, granted: boolean, meta: { ip?: string; ua?: string }) {
    await this.db.query(
      `INSERT INTO consents(user_id,purpose,version,granted,ip,user_agent) VALUES($1,'marketing',$2,$3,$4,$5)`,
      [userId, LEGAL_VERSIONS.marketing, granted, meta.ip ?? null, meta.ua ?? null]);
    return this.consents(userId);
  }
  /** Quyền truy cập/sao chép dữ liệu: trả toàn bộ dữ liệu của chính người dùng (JSON). */
  async exportData(userId: string) {
    const q = async (sql: string) => (await this.db.query(sql, [userId])).rows;
    const data = {
      generatedAt: new Date().toISOString(),
      user: (await q('SELECT id,email,role,full_name,country_code,kyc_status,age_confirmed_at,created_at FROM users WHERE id=$1'))[0],
      freelancerProfile: (await q('SELECT headline,bio,hourly_rate,currency,availability,tax_code FROM freelancer_profiles WHERE user_id=$1'))[0] ?? null,
      jobs: await q('SELECT id,title,status,created_at FROM jobs WHERE client_id=$1'),
      proposals: await q('SELECT id,job_id,cover_letter,status,created_at FROM proposals WHERE freelancer_id=$1'),
      contracts: await q('SELECT id,job_id,status FROM contracts WHERE client_id=$1 OR freelancer_id=$1'),
      messages: await q('SELECT id,job_id,contract_id,body,created_at FROM messages WHERE sender_id=$1'),
      ledger: await q('SELECT idempotency_key,milestone_id,account,amount,currency,created_at FROM ledger_entries WHERE user_id=$1'),
      consents: await q('SELECT purpose,version,granted,created_at FROM consents WHERE user_id=$1 ORDER BY id'),
    };
    await this.db.query(`INSERT INTO data_requests(user_id,kind,status,completed_at) VALUES($1,'export','done',now())`, [userId]);
    return data;
  }

  /**
   * Quyền xoá dữ liệu: ẩn danh tài khoản. Từ chối nếu còn hợp đồng đang chạy/tranh chấp.
   * Sổ cái, hợp đồng và nhật ký được GIỮ lại (nghĩa vụ kế toán/thuế; thời hạn lưu: chưa xác nhận) nhưng không còn gắn danh tính.
   */
  async deleteAccount(userId: string) {
    const c = await this.db.connect();
    try {
      await c.query('BEGIN');
      const open = await c.query(
        `SELECT 1 FROM contracts WHERE (client_id=$1 OR freelancer_id=$1) AND status IN ('active','disputed') LIMIT 1`, [userId]);
      if (open.rowCount) {
        await c.query(`INSERT INTO data_requests(user_id,kind,status,reason,completed_at) VALUES($1,'delete','rejected','Còn hợp đồng đang chạy hoặc tranh chấp',now())`, [userId]);
        await c.query('COMMIT');
        throw new ConflictException('Còn hợp đồng đang chạy hoặc tranh chấp, hoàn tất trước khi xoá tài khoản');
      }
      await c.query(
        `UPDATE users SET email = 'deleted-' || id || '@anonymized.invalid', full_name = 'Người dùng đã xoá',
           password_hash = NULL, is_active = false, anonymized_at = now() WHERE id=$1`, [userId]);
      await c.query('UPDATE sessions SET revoked_at = now() WHERE user_id=$1 AND revoked_at IS NULL', [userId]);
      await c.query('DELETE FROM freelancer_profiles WHERE user_id=$1', [userId]); // cascade portfolio, kỹ năng
      await c.query('DELETE FROM files WHERE owner_id=$1', [userId]); // tệp tải lên cũng bị xoá theo yêu cầu xoá dữ liệu
      await c.query('DELETE FROM proposal_templates WHERE freelancer_id=$1', [userId]);
      await c.query('DELETE FROM saved_items WHERE user_id=$1', [userId]);
      await c.query('DELETE FROM job_invites WHERE freelancer_id=$1', [userId]);
      await c.query(`UPDATE reviews SET comment = '[đã xoá]', reply = CASE WHEN reply IS NULL THEN NULL ELSE '[đã xoá]' END WHERE author_id=$1`, [userId]);
      await c.query(`UPDATE messages SET body = '[đã xoá]' WHERE sender_id=$1`, [userId]);
      await c.query(`UPDATE proposals SET cover_letter = '[đã xoá]' WHERE freelancer_id=$1`, [userId]);
      await c.query(`UPDATE jobs SET status='cancelled' WHERE client_id=$1 AND status IN ('draft','open')`, [userId]);
      await c.query(`INSERT INTO data_requests(user_id,kind,status,completed_at) VALUES($1,'delete','done',now())`, [userId]);
      await c.query(`INSERT INTO audit_log(actor_id,action,entity,entity_id) VALUES($1::uuid,'account.anonymized','user',$1::text)`, [userId]);
      await c.query('COMMIT');
    } catch (e) {
      await c.query('ROLLBACK').catch(() => undefined);
      throw e;
    } finally { c.release(); }
  }
}

const meta = (req: any) => ({ ip: req.ip, ua: req.headers?.['user-agent'] });

@Controller()
export class LegalController {
  constructor(private s: LegalService) {}
  @Get('legal/status') status() { return this.s.status(); }
  @Get('me/consents') @UseGuards(AuthGuard) consents(@CurrentUser() u: AuthUser) { return this.s.consents(u.id); }
  @Get('me/data-export') @UseGuards(AuthGuard) exportData(@CurrentUser() u: AuthUser) { return this.s.exportData(u.id); }
  @Post('me/delete-account') @HttpCode(204) @UseGuards(AuthGuard) deleteAccount(@CurrentUser() u: AuthUser) { return this.s.deleteAccount(u.id); }
  @Patch('me') @UseGuards(AuthGuard) rectify(@CurrentUser() u: AuthUser, @Body() d: RectifyDto) { return this.s.rectify(u.id, d); }
  @Post('me/restrict-processing') @HttpCode(200) @UseGuards(AuthGuard)
  restrict(@CurrentUser() u: AuthUser, @Body() d: RestrictDto, @Req() req: any) { return this.s.restrict(u.id, d.restricted, meta(req)); }
  @Post('admin/breaches') @UseGuards(AuthGuard) @Roles('admin') breach(@CurrentUser() u: AuthUser, @Body() d: BreachDto) { return this.s.reportBreach(u.id, d); }
  @Post('admin/breaches/:id/authority-notified') @HttpCode(200) @UseGuards(AuthGuard) @Roles('admin')
  authority(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) { return this.s.markAuthorityNotified(id, u.id); }
  @Post('admin/breaches/:id/notify-users') @HttpCode(200) @UseGuards(AuthGuard) @Roles('admin')
  notify(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) { return this.s.notifyUsers(id, u.id); }
  @Post('admin/maintenance/cleanup') @HttpCode(200) @UseGuards(AuthGuard) @Roles('admin') cleanup() { return this.s.cleanup(); }
  @Post('me/consents/marketing') @HttpCode(200) @UseGuards(AuthGuard)
  marketing(@CurrentUser() u: AuthUser, @Body() d: MarketingDto, @Req() req: any) {
    if (typeof d.granted !== 'boolean') throw new BadRequestException();
    return this.s.setMarketing(u.id, d.granted, meta(req));
  }
}

/** Chạy dọn dữ liệu định kỳ khi đặt CLEANUP_INTERVAL_MINUTES (mặc định tắt). */
@Injectable()
export class CleanupScheduler implements OnApplicationBootstrap, OnApplicationShutdown {
  private timer?: NodeJS.Timeout;
  constructor(private legal: LegalService) {}
  onApplicationBootstrap() {
    const min = Number(process.env.CLEANUP_INTERVAL_MINUTES);
    if (!min || min < 1) return;
    this.timer = setInterval(() => {
      this.legal.cleanup().then((r) => console.log(JSON.stringify({ level: 'info', msg: 'cleanup.done', ...r })))
        .catch((e) => console.error(JSON.stringify({ level: 'error', msg: 'cleanup.failed', error: String(e) })));
    }, min * 60_000);
    this.timer.unref();
  }
  onApplicationShutdown() { if (this.timer) clearInterval(this.timer); }
}

@Module({ controllers: [LegalController], providers: [LegalService, CleanupScheduler], exports: [LegalService] })
export class LegalModule {}
