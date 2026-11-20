import { BadRequestException, Body, ConflictException, Controller, ForbiddenException, Get, Inject, Injectable, Module, NotFoundException, Param, ParseUUIDPipe, Post, Put, Query, UseGuards } from '@nestjs/common';
import { IsInt, IsString, Min } from 'class-validator';
import { Pool } from 'pg';
import { PG } from '../db';
import { enqueueEvent } from '../outbox';
import { AuthGuard, AuthUser, CurrentUser, Roles } from '../auth';

class ProposalDto {
  @IsString() coverLetter: string;
  @IsInt() @Min(1) bidAmount: number;
}

@Injectable()
export class ProposalsService {
  constructor(@Inject(PG) private db: Pool) {}

  async submit(jobId: string, freelancerId: string, d: ProposalDto) {
    const job = await this.db.query('SELECT status, client_id FROM jobs WHERE id=$1', [jobId]);
    if (!job.rows[0]) throw new NotFoundException();
    if (job.rows[0].status !== 'open') throw new BadRequestException('Việc không còn mở');
    const c = await this.db.connect();
    try {
      await c.query('BEGIN');
      // Báo giá đã rút thì được gửi lại (ghi đè nội dung); báo giá đang hiệu lực hoặc đã bị xử lý thì không.
      const { rows } = await c.query(
        `INSERT INTO proposals(job_id,freelancer_id,cover_letter,bid_amount) VALUES($1,$2,$3,$4)
         ON CONFLICT (job_id, freelancer_id) DO UPDATE
           SET cover_letter=EXCLUDED.cover_letter, bid_amount=EXCLUDED.bid_amount, status='submitted', created_at=now()
           WHERE proposals.status='withdrawn'
         RETURNING *`,
        [jobId, freelancerId, d.coverLetter, d.bidAmount]);
      if (!rows[0]) throw new BadRequestException('Bạn đã gửi báo giá cho việc này');
      await enqueueEvent(c, { type: 'proposal.submitted', aggregateType: 'proposal', aggregateId: rows[0].id,
        payload: { notify: [job.rows[0].client_id], link: `/jobs/${jobId}` } });
      await c.query('COMMIT');
      return rows[0];
    } catch (e: any) {
      await c.query('ROLLBACK');
      if (e.code === '23505') throw new BadRequestException('Bạn đã gửi báo giá cho việc này');
      throw e;
    } finally { c.release(); }
  }

  private async ownJob(jobId: string, clientId: string) {
    const j = await this.db.query('SELECT client_id FROM jobs WHERE id=$1', [jobId]);
    if (!j.rows[0]) throw new NotFoundException();
    if (j.rows[0].client_id !== clientId) throw new ForbiddenException();
  }

  /** Báo giá của việc, sắp xếp: oldest (mặc định), newest, bid_asc, bid_desc. */
  async listForJob(jobId: string, clientId: string, sort = 'oldest') {
    const orders: Record<string, string> = { oldest: 'p.created_at, p.id', newest: 'p.created_at DESC, p.id', bid_asc: 'p.bid_amount, p.id', bid_desc: 'p.bid_amount DESC, p.id' };
    if (!orders[sort]) throw new BadRequestException('sort không hợp lệ (oldest, newest, bid_asc, bid_desc)');
    await this.ownJob(jobId, clientId);
    const { rows } = await this.db.query(
      `SELECT p.*, u.full_name FROM proposals p JOIN users u ON u.id=p.freelancer_id
       WHERE p.job_id=$1 ORDER BY ${orders[sort]}`, [jobId]);
    return rows;
  }

  /** Thống kê giá chào của các báo giá còn hiệu lực (không tính đã rút) để khách so sánh. */
  async statsForJob(jobId: string, clientId: string) {
    await this.ownJob(jobId, clientId);
    const r = (await this.db.query(
      `SELECT count(*)::int AS n, min(bid_amount)::bigint AS lo, max(bid_amount)::bigint AS hi,
              round(avg(bid_amount))::bigint AS avg,
              (percentile_cont(0.5) WITHIN GROUP (ORDER BY bid_amount))::bigint AS median,
              count(*) FILTER (WHERE status='shortlisted')::int AS shortlisted
       FROM proposals WHERE job_id=$1 AND status <> 'withdrawn'`, [jobId])).rows[0];
    return { count: r.n, shortlisted: r.shortlisted, min: r.lo == null ? null : Number(r.lo), max: r.hi == null ? null : Number(r.hi),
      average: r.avg == null ? null : Number(r.avg), median: r.median == null ? null : Number(r.median) };
  }

  async mine(freelancerId: string, status?: string) {
    if (status && !['submitted', 'shortlisted', 'accepted', 'rejected', 'withdrawn'].includes(status)) throw new BadRequestException('status không hợp lệ');
    const { rows } = await this.db.query(
      `SELECT p.*, j.title AS job_title, j.status AS job_status FROM proposals p JOIN jobs j ON j.id=p.job_id
       WHERE p.freelancer_id=$1 AND ($2::text IS NULL OR p.status::text = $2) ORDER BY p.created_at DESC`, [freelancerId, status || null]);
    return rows;
  }

  /** Freelancer sửa nội dung và giá chào khi báo giá chưa được xử lý cuối cùng (đang gửi hoặc được chọn vào danh sách ngắn). */
  async edit(id: string, freelancerId: string, d: ProposalDto) {
    const { rows } = await this.db.query(
      `UPDATE proposals p SET cover_letter=$3, bid_amount=$4 FROM jobs j
       WHERE p.id=$1 AND p.freelancer_id=$2 AND j.id=p.job_id AND j.status='open' AND p.status IN ('submitted','shortlisted')
       RETURNING p.*`, [id, freelancerId, d.coverLetter, d.bidAmount]);
    if (!rows[0]) {
      const own = await this.db.query('SELECT 1 FROM proposals WHERE id=$1 AND freelancer_id=$2', [id, freelancerId]);
      if (!own.rowCount) throw new NotFoundException();
      throw new ConflictException('Báo giá này không còn sửa được');
    }
    return rows[0];
  }

  /** Freelancer rút báo giá của chính mình khi chưa được nhận hoặc từ chối. */
  async withdraw(id: string, freelancerId: string) {
    const c = await this.db.connect();
    try {
      await c.query('BEGIN');
      const { rows } = await c.query(
        `UPDATE proposals SET status='withdrawn' WHERE id=$1 AND freelancer_id=$2 AND status IN ('submitted','shortlisted')
         RETURNING *`, [id, freelancerId]);
      if (!rows[0]) {
        const own = await c.query('SELECT 1 FROM proposals WHERE id=$1 AND freelancer_id=$2', [id, freelancerId]);
        await c.query('ROLLBACK');
        if (!own.rowCount) throw new NotFoundException();
        throw new ConflictException('Báo giá này không còn ở trạng thái có thể rút');
      }
      const job = await c.query('SELECT client_id FROM jobs WHERE id=$1', [rows[0].job_id]);
      await enqueueEvent(c, { type: 'proposal.withdrawn', aggregateType: 'proposal', aggregateId: id,
        payload: { notify: [job.rows[0].client_id], link: `/jobs/${rows[0].job_id}` } });
      await c.query('COMMIT');
      return rows[0];
    } catch (e) { try { await c.query('ROLLBACK'); } catch { /* đã rollback */ } throw e; } finally { c.release(); }
  }

  async setStatus(id: string, clientId: string, status: 'shortlisted' | 'rejected') {
    const { rowCount, rows } = await this.db.query(
      `UPDATE proposals p SET status=$3 FROM jobs j
       WHERE p.id=$1 AND j.id=p.job_id AND j.client_id=$2 AND p.status IN ('submitted','shortlisted')
       RETURNING p.*`, [id, clientId, status]);
    if (!rowCount) throw new ForbiddenException();
    return rows[0];
  }
}

@Controller()
@UseGuards(AuthGuard)
export class ProposalsController {
  constructor(private s: ProposalsService) {}
  @Post('jobs/:id/proposals') @Roles('freelancer')
  submit(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser, @Body() d: ProposalDto) {
    return this.s.submit(id, u.id, d);
  }
  @Get('jobs/:id/proposals') @Roles('client')
  list(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser, @Query('sort') sort?: string) { return this.s.listForJob(id, u.id, sort || undefined); }
  @Get('jobs/:id/proposals/stats') @Roles('client')
  stats(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) { return this.s.statsForJob(id, u.id); }
  @Get('proposals/mine') @Roles('freelancer')
  mine(@CurrentUser() u: AuthUser, @Query('status') status?: string) { return this.s.mine(u.id, status || undefined); }
  @Put('proposals/:id') @Roles('freelancer')
  edit(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser, @Body() d: ProposalDto) { return this.s.edit(id, u.id, d); }
  @Post('proposals/:id/withdraw') @Roles('freelancer')
  withdraw(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) { return this.s.withdraw(id, u.id); }
  @Post('proposals/:id/shortlist') @Roles('client')
  shortlist(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) { return this.s.setStatus(id, u.id, 'shortlisted'); }
  @Post('proposals/:id/reject') @Roles('client')
  reject(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) { return this.s.setStatus(id, u.id, 'rejected'); }
}

@Module({ providers: [ProposalsService], controllers: [ProposalsController] })
export class ProposalsModule {}
