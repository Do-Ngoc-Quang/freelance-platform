import { BadRequestException, Body, Controller, ForbiddenException, Get, Inject, Injectable, Module, NotFoundException, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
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
    if (job.rows[0].status !== 'open') throw new BadRequestException('Job không còn mở');
    const c = await this.db.connect();
    try {
      await c.query('BEGIN');
      const { rows } = await c.query(
        `INSERT INTO proposals(job_id,freelancer_id,cover_letter,bid_amount) VALUES($1,$2,$3,$4) RETURNING *`,
        [jobId, freelancerId, d.coverLetter, d.bidAmount]);
      await enqueueEvent(c, { type: 'proposal.submitted', aggregateType: 'proposal', aggregateId: rows[0].id,
        payload: { notify: [job.rows[0].client_id], link: `/jobs/${jobId}` } });
      await c.query('COMMIT');
      return rows[0];
    } catch (e: any) {
      await c.query('ROLLBACK');
      if (e.code === '23505') throw new BadRequestException('Bạn đã gửi proposal cho job này');
      throw e;
    } finally { c.release(); }
  }

  async listForJob(jobId: string, clientId: string) {
    const j = await this.db.query('SELECT client_id FROM jobs WHERE id=$1', [jobId]);
    if (!j.rows[0]) throw new NotFoundException();
    if (j.rows[0].client_id !== clientId) throw new ForbiddenException();
    const { rows } = await this.db.query(
      `SELECT p.*, u.full_name FROM proposals p JOIN users u ON u.id=p.freelancer_id
       WHERE p.job_id=$1 ORDER BY p.created_at`, [jobId]);
    return rows;
  }

  async mine(freelancerId: string) {
    const { rows } = await this.db.query(
      `SELECT p.*, j.title AS job_title, j.status AS job_status FROM proposals p JOIN jobs j ON j.id=p.job_id
       WHERE p.freelancer_id=$1 ORDER BY p.created_at DESC`, [freelancerId]);
    return rows;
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
  list(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) { return this.s.listForJob(id, u.id); }
  @Get('proposals/mine') @Roles('freelancer')
  mine(@CurrentUser() u: AuthUser) { return this.s.mine(u.id); }
  @Post('proposals/:id/shortlist') @Roles('client')
  shortlist(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) { return this.s.setStatus(id, u.id, 'shortlisted'); }
  @Post('proposals/:id/reject') @Roles('client')
  reject(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) { return this.s.setStatus(id, u.id, 'rejected'); }
}

@Module({ providers: [ProposalsService], controllers: [ProposalsController] })
export class ProposalsModule {}
