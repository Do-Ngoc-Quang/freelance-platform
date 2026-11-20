import { BadRequestException, Controller, Delete, Get, HttpCode, Inject, Injectable, Module, NotFoundException, Param, ParseUUIDPipe, Query, UseGuards } from '@nestjs/common';
import { Pool } from 'pg';
import { PG } from '../db';
import { AuthGuard, AuthUser, CurrentUser, Roles } from '../auth';

/** Tài khoản của chính người dùng: hồ sơ, số huy hiệu, phiên đăng nhập, hoạt động, người đã thuê, độ hoàn thiện hồ sơ. */
@Injectable()
export class AccountService {
  constructor(@Inject(PG) private db: Pool) {}

  async me(u: AuthUser) {
    const { rows } = await this.db.query(
      `SELECT id, email, role, full_name, country_code, kyc_status, created_at FROM users WHERE id=$1`, [u.id]);
    return rows[0];
  }

  /** Số đếm cho huy hiệu điều hướng: một lần gọi thay cho nhiều lần. */
  async summary(u: AuthUser) {
    const one = async (sql: string) => Number((await this.db.query(sql, [u.id])).rows[0].n);
    const unreadNotifications = await one(`SELECT count(*) AS n FROM notifications WHERE user_id=$1 AND read_at IS NULL`);
    const unreadMessages = await one(
      `SELECT count(*) AS n FROM messages m JOIN contracts c ON c.id=m.contract_id
       WHERE (c.client_id=$1 OR c.freelancer_id=$1) AND m.sender_id <> $1
         AND m.id > COALESCE((SELECT last_message_id FROM message_reads r WHERE r.user_id=$1 AND r.contract_id=m.contract_id), 0)`);
    const activeContracts = await one(`SELECT count(*) AS n FROM contracts WHERE (client_id=$1 OR freelancer_id=$1) AND status IN ('active','disputed')`);
    const out: Record<string, number | string> = { role: u.role, unreadNotifications, unreadMessages, activeContracts };
    if (u.role === 'freelancer') {
      out.pendingInvites = await one(`SELECT count(*) AS n FROM job_invites i JOIN jobs j ON j.id=i.job_id
        WHERE i.freelancer_id=$1 AND j.status='open'
          AND NOT EXISTS (SELECT 1 FROM proposals p WHERE p.job_id=i.job_id AND p.freelancer_id=$1)`);
      out.pendingProposals = await one(`SELECT count(*) AS n FROM proposals WHERE freelancer_id=$1 AND status IN ('submitted','shortlisted')`);
    } else if (u.role === 'client') {
      out.proposalsToReview = await one(`SELECT count(*) AS n FROM proposals p JOIN jobs j ON j.id=p.job_id
        WHERE j.client_id=$1 AND j.status='open' AND p.status='submitted'`);
      out.milestonesToApprove = await one(`SELECT count(*) AS n FROM milestones m JOIN contracts c ON c.id=m.contract_id
        WHERE c.client_id=$1 AND m.status='submitted'`);
    }
    return out;
  }

  /** Phiên còn hiệu lực của chính mình (đánh dấu phiên hiện tại). */
  async sessions(u: AuthUser) {
    const { rows } = await this.db.query(
      `SELECT id, created_at, expires_at FROM sessions WHERE user_id=$1 AND revoked_at IS NULL AND expires_at > now() ORDER BY created_at DESC`, [u.id]);
    return { items: rows.map((r) => ({ ...r, current: r.id === u.sid })) };
  }

  async revokeSession(u: AuthUser, id: string) {
    const { rowCount } = await this.db.query(
      `UPDATE sessions SET revoked_at=now() WHERE id=$1 AND user_id=$2 AND revoked_at IS NULL`, [id, u.id]);
    if (!rowCount) throw new NotFoundException();
    return { id, current: id === u.sid };
  }

  /** Hoạt động do chính mình thực hiện (từ nhật ký kiểm toán), mới nhất trước, cursor theo id. */
  async activity(u: AuthUser, limit = 30, cursor?: string) {
    const n = Math.min(Math.max(limit, 1), 100);
    if (cursor && !/^\d{1,18}$/.test(cursor)) throw new BadRequestException('cursor không hợp lệ');
    const { rows } = await this.db.query(
      `SELECT id, action, entity, entity_id, created_at FROM audit_log
       WHERE actor_id=$1 AND ($2::bigint IS NULL OR id < $2::bigint) ORDER BY id DESC LIMIT $3`, [u.id, cursor || null, n + 1]);
    const items = rows.slice(0, n);
    return { items, nextCursor: rows.length > n ? String(items[items.length - 1].id) : null };
  }

  /** Freelancer mà khách hàng đã từng thuê: số hợp đồng, số hoàn thành và tổng đã giải ngân (gộp theo freelancer). */
  async hired(clientId: string) {
    const { rows } = await this.db.query(
      `SELECT u.id, u.full_name, count(DISTINCT c.id)::int AS contracts,
              count(DISTINCT c.id) FILTER (WHERE c.status='completed')::int AS completed,
              COALESCE(sum(m.amount) FILTER (WHERE m.status='released'),0)::bigint AS released,
              max(c.created_at) AS last_hired_at
       FROM contracts c JOIN users u ON u.id=c.freelancer_id LEFT JOIN milestones m ON m.contract_id=c.id
       WHERE c.client_id=$1 AND c.status <> 'cancelled'
       GROUP BY u.id, u.full_name ORDER BY max(c.created_at) DESC, u.id LIMIT 100`, [clientId]);
    return { items: rows.map((r) => ({ ...r, released: Number(r.released) })) };
  }

  /** Độ hoàn thiện hồ sơ freelancer: danh sách tiêu chí và điểm phần trăm. */
  async completeness(userId: string) {
    const { rows } = await this.db.query(
      `SELECT p.headline, p.bio, p.hourly_rate, u.kyc_status,
              (SELECT count(*)::int FROM freelancer_skills WHERE freelancer_id=u.id) AS skills,
              (SELECT count(*)::int FROM portfolio_items WHERE freelancer_id=u.id) AS portfolio
       FROM users u LEFT JOIN freelancer_profiles p ON p.user_id=u.id WHERE u.id=$1`, [userId]);
    const r = rows[0];
    if (!r) throw new NotFoundException();
    const checks = [
      { key: 'headline', label: 'Có tiêu đề hồ sơ', done: !!r.headline?.trim() },
      { key: 'bio', label: 'Giới thiệu bản thân từ 50 ký tự', done: (r.bio ?? '').trim().length >= 50 },
      { key: 'rate', label: 'Đặt mức giá theo giờ', done: r.hourly_rate != null },
      { key: 'skills', label: 'Có ít nhất 3 kỹ năng', done: r.skills >= 3 },
      { key: 'portfolio', label: 'Có ít nhất 1 sản phẩm trong portfolio', done: r.portfolio >= 1 },
      { key: 'kyc', label: 'Đã xác minh danh tính', done: r.kyc_status === 'verified' },
    ];
    const done = checks.filter((c) => c.done).length;
    return { score: Math.round((done * 100) / checks.length), checks };
  }
}

@Controller('me')
@UseGuards(AuthGuard)
export class AccountController {
  constructor(private s: AccountService) {}
  @Get() me(@CurrentUser() u: AuthUser) { return this.s.me(u); }
  @Get('summary') summary(@CurrentUser() u: AuthUser) { return this.s.summary(u); }
  @Get('sessions') sessions(@CurrentUser() u: AuthUser) { return this.s.sessions(u); }
  @Delete('sessions/:id') @HttpCode(200) revoke(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.s.revokeSession(u, id); }
  @Get('activity') activity(@CurrentUser() u: AuthUser, @Query('limit') limit?: string, @Query('cursor') cursor?: string) { return this.s.activity(u, Number(limit) || 30, cursor); }
  @Get('hired') @Roles('client') hired(@CurrentUser() u: AuthUser) { return this.s.hired(u.id); }
  @Get('profile-completeness') @Roles('freelancer') completeness(@CurrentUser() u: AuthUser) { return this.s.completeness(u.id); }
}

@Module({ providers: [AccountService], controllers: [AccountController] })
export class AccountModule {}
