import { BadRequestException, Body, ConflictException, Controller, ForbiddenException, Get, HttpCode, Inject, Injectable, Module, NotFoundException, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { Pool } from 'pg';
import { PG } from '../db';
import { AuthGuard, AuthUser, CurrentUser, Roles } from '../auth';

const REASONS = ['spam', 'fraud', 'abuse', 'off_platform', 'other'];
class ReportDto {
  @IsIn(['job', 'user', 'message']) targetType: 'job' | 'user' | 'message';
  @IsString() @MinLength(1) @MaxLength(64) targetId: string;
  @IsIn(REASONS) reason: string;
  @IsOptional() @IsString() @MaxLength(1000) detail?: string;
}
class ResolveReportDto {
  @IsIn(['resolved', 'dismissed']) status: 'resolved' | 'dismissed';
  @IsString() @MinLength(3) @MaxLength(1000) note: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Injectable()
export class ReportsService {
  constructor(@Inject(PG) private db: Pool) {}

  /** Người báo phải thật sự nhìn thấy đối tượng: không cho báo cáo dò tìm đối tượng riêng tư (tin nhắn). */
  private async assertCanSee(userId: string, t: ReportDto) {
    if (t.targetType === 'job') {
      if (!UUID.test(t.targetId)) throw new BadRequestException('targetId không hợp lệ');
      const r = await this.db.query(`SELECT client_id FROM jobs WHERE id=$1`, [t.targetId]);
      if (!r.rowCount) throw new NotFoundException();
      if (r.rows[0].client_id === userId) throw new BadRequestException('Không thể tự báo cáo việc của mình');
    } else if (t.targetType === 'user') {
      if (!UUID.test(t.targetId)) throw new BadRequestException('targetId không hợp lệ');
      if (t.targetId === userId) throw new BadRequestException('Không thể tự báo cáo chính mình');
      const r = await this.db.query(`SELECT 1 FROM users WHERE id=$1 AND anonymized_at IS NULL`, [t.targetId]);
      if (!r.rowCount) throw new NotFoundException();
    } else {
      if (!/^\d{1,18}$/.test(t.targetId)) throw new BadRequestException('targetId không hợp lệ');
      const r = await this.db.query(
        `SELECT m.sender_id, j.client_id AS job_client, c.client_id AS ct_client, c.freelancer_id AS ct_freelancer, m.thread_freelancer_id
         FROM messages m LEFT JOIN jobs j ON j.id=m.job_id LEFT JOIN contracts c ON c.id=m.contract_id WHERE m.id=$1`, [t.targetId]);
      const m = r.rows[0];
      if (!m) throw new NotFoundException();
      const parties = [m.job_client, m.thread_freelancer_id, m.ct_client, m.ct_freelancer].filter(Boolean);
      if (!parties.includes(userId)) throw new NotFoundException(); // không lộ sự tồn tại của tin nhắn người khác
      if (m.sender_id === userId) throw new BadRequestException('Không thể tự báo cáo tin nhắn của mình');
    }
  }

  async create(userId: string, d: ReportDto) {
    await this.assertCanSee(userId, d);
    const r = await this.db.query(
      `INSERT INTO reports(reporter_id,target_type,target_id,reason,detail) VALUES($1,$2,$3,$4,$5)
       ON CONFLICT (reporter_id,target_type,target_id) DO NOTHING RETURNING id,status,created_at`,
      [userId, d.targetType, d.targetId, d.reason, d.detail ?? null]);
    if (!r.rowCount) throw new ConflictException('Bạn đã báo cáo đối tượng này rồi');
    return r.rows[0];
  }

  async list(status = 'open') {
    if (!['open', 'resolved', 'dismissed'].includes(status)) throw new BadRequestException('status không hợp lệ');
    const { rows } = await this.db.query(
      `SELECT r.*, u.full_name AS reporter_name,
              (SELECT count(*)::int FROM reports x WHERE x.target_type=r.target_type AND x.target_id=r.target_id) AS report_count
       FROM reports r JOIN users u ON u.id=r.reporter_id WHERE r.status=$1 ORDER BY r.created_at LIMIT 200`, [status]);
    return rows;
  }

  async resolve(id: string, adminId: string, d: ResolveReportDto) {
    const c = await this.db.connect();
    try {
      await c.query('BEGIN');
      const r = await c.query(
        `UPDATE reports SET status=$2, note=$3, resolved_by=$4, resolved_at=now() WHERE id=$1 AND status='open' RETURNING *`, [id, d.status, d.note, adminId]);
      if (!r.rowCount) {
        const e = await c.query('SELECT status FROM reports WHERE id=$1', [id]);
        throw e.rowCount ? new ConflictException('Báo cáo đã được xử lý') : new NotFoundException();
      }
      await c.query(`INSERT INTO audit_log(actor_id, action, entity, entity_id, detail) VALUES($1::uuid,'report.'||$2::text,'report',$3::text,$4)`,
        [adminId, d.status, id, { note: d.note }]);
      await c.query('COMMIT');
      return r.rows[0];
    } catch (e) { await c.query('ROLLBACK'); throw e; } finally { c.release(); }
  }
}

@Controller()
@UseGuards(AuthGuard)
export class ReportsController {
  constructor(private s: ReportsService) {}
  @Post('reports') create(@CurrentUser() u: AuthUser, @Body() d: ReportDto) {
    if (u.role === 'admin') throw new ForbiddenException();
    return this.s.create(u.id, d);
  }
  @Get('admin/reports') @Roles('admin') list(@Query('status') status?: string) { return this.s.list(status); }
  @Post('admin/reports/:id/resolve') @Roles('admin') @HttpCode(200)
  resolve(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser, @Body() d: ResolveReportDto) { return this.s.resolve(id, u.id, d); }
}

@Module({ providers: [ReportsService], controllers: [ReportsController] })
export class ReportsModule {}
