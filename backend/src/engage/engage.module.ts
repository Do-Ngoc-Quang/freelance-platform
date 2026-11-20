import { BadRequestException, Body, ConflictException, Controller, Delete, ForbiddenException, Get, HttpCode, Inject, Injectable, Module, NotFoundException, Param, ParseUUIDPipe, Post, Put, Query, UseGuards } from '@nestjs/common';
import { IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';
import { Pool } from 'pg';
import { PG } from '../db';
import { enqueueEvent } from '../outbox';
import { AuthGuard, AuthUser, CurrentUser, Roles } from '../auth';

const KINDS = ['job', 'freelancer'] as const;
type Kind = typeof KINDS[number];
const MAX_TEMPLATES = 10;

class InviteDto {
  @IsUUID() freelancerId: string;
  @IsOptional() @IsString() @MaxLength(1000) message?: string;
}
class TemplateDto {
  @IsString() @MinLength(1) @MaxLength(80) name: string;
  @IsString() @MinLength(10) @MaxLength(5000) body: string;
}

/** Lưu mục yêu thích, lời mời báo giá và mẫu báo giá. Mọi truy vấn đều gắn với người dùng hiện tại. */
@Injectable()
export class EngageService {
  constructor(@Inject(PG) private db: Pool) {}

  private kind(k: string): Kind {
    if (!(KINDS as readonly string[]).includes(k)) throw new BadRequestException('kind phải là job hoặc freelancer');
    return k as Kind;
  }

  async save(userId: string, kindRaw: string, id: string) {
    const kind = this.kind(kindRaw);
    const ok = kind === 'job'
      ? await this.db.query(`SELECT 1 FROM jobs WHERE id=$1 AND status <> 'draft'`, [id])
      : await this.db.query('SELECT 1 FROM freelancer_profiles p JOIN users u ON u.id=p.user_id WHERE p.user_id=$1 AND u.is_active AND u.anonymized_at IS NULL', [id]);
    if (!ok.rowCount) throw new NotFoundException();
    await this.db.query('INSERT INTO saved_items(user_id,kind,target_id) VALUES($1,$2,$3) ON CONFLICT DO NOTHING', [userId, kind, id]);
    return { kind, id, saved: true };
  }

  async unsave(userId: string, kindRaw: string, id: string) {
    const kind = this.kind(kindRaw);
    await this.db.query('DELETE FROM saved_items WHERE user_id=$1 AND kind=$2 AND target_id=$3', [userId, kind, id]);
    return { kind, id, saved: false };
  }

  async listSaved(userId: string, kindRaw?: string) {
    const kind = kindRaw ? this.kind(kindRaw) : null;
    const { rows } = await this.db.query(
      `SELECT s.kind, s.target_id AS id, s.created_at,
              COALESCE(j.title, u.full_name) AS title, j.status AS job_status, p.headline
       FROM saved_items s
       LEFT JOIN jobs j ON s.kind='job' AND j.id=s.target_id
       LEFT JOIN users u ON s.kind='freelancer' AND u.id=s.target_id AND u.anonymized_at IS NULL
       LEFT JOIN freelancer_profiles p ON s.kind='freelancer' AND p.user_id=s.target_id
       WHERE s.user_id=$1 AND ($2::text IS NULL OR s.kind=$2) AND (j.id IS NOT NULL OR u.id IS NOT NULL)
       ORDER BY s.created_at DESC LIMIT 200`, [userId, kind]);
    return { items: rows };
  }

  async invite(jobId: string, clientId: string, d: InviteDto) {
    const c = await this.db.connect();
    try {
      await c.query('BEGIN');
      const j = await c.query('SELECT client_id, status, title FROM jobs WHERE id=$1 FOR UPDATE', [jobId]);
      if (!j.rows[0]) throw new NotFoundException();
      if (j.rows[0].client_id !== clientId) throw new ForbiddenException();
      if (j.rows[0].status !== 'open') throw new ConflictException('Chỉ mời được khi việc đang mở');
      const f = await c.query(
        `SELECT 1 FROM freelancer_profiles p JOIN users u ON u.id=p.user_id
         WHERE p.user_id=$1 AND u.is_active AND u.anonymized_at IS NULL AND u.processing_restricted_at IS NULL`, [d.freelancerId]);
      if (!f.rowCount) throw new NotFoundException('Không tìm thấy freelancer');
      const had = await c.query('SELECT 1 FROM proposals WHERE job_id=$1 AND freelancer_id=$2', [jobId, d.freelancerId]);
      if (had.rowCount) throw new ConflictException('Freelancer này đã gửi báo giá cho việc');
      const r = await c.query(
        `INSERT INTO job_invites(job_id,freelancer_id,message) VALUES($1,$2,$3) ON CONFLICT DO NOTHING RETURNING id, job_id, freelancer_id, message, created_at`,
        [jobId, d.freelancerId, d.message?.trim() || null]);
      if (!r.rowCount) throw new ConflictException('Đã mời freelancer này cho việc');
      await enqueueEvent(c, { type: 'job.invited', aggregateType: 'job', aggregateId: jobId,
        payload: { notify: [d.freelancerId], link: `/jobs/${jobId}` } });
      await c.query('COMMIT');
      return r.rows[0];
    } catch (e) { await c.query('ROLLBACK'); throw e; } finally { c.release(); }
  }

  /** Lời mời của freelancer, kèm cờ đã báo giá chưa; việc không còn mở vẫn hiện nhưng đánh dấu. */
  async myInvites(freelancerId: string) {
    const { rows } = await this.db.query(
      `SELECT i.id, i.job_id, j.title AS job_title, j.status AS job_status, i.message, i.created_at,
              EXISTS (SELECT 1 FROM proposals p WHERE p.job_id=i.job_id AND p.freelancer_id=i.freelancer_id) AS proposed
       FROM job_invites i JOIN jobs j ON j.id=i.job_id
       WHERE i.freelancer_id=$1 ORDER BY i.created_at DESC LIMIT 100`, [freelancerId]);
    return { items: rows };
  }

  listTemplates(userId: string) {
    return this.db.query('SELECT id, name, body, created_at FROM proposal_templates WHERE freelancer_id=$1 ORDER BY created_at DESC', [userId])
      .then((r) => ({ items: r.rows }));
  }

  async createTemplate(userId: string, d: TemplateDto) {
    const c = await this.db.connect();
    try {
      await c.query('BEGIN');
      await c.query('SELECT 1 FROM users WHERE id=$1 FOR UPDATE', [userId]); // tuần tự hoá để giới hạn không bị vượt
      const n = await c.query('SELECT count(*)::int AS n FROM proposal_templates WHERE freelancer_id=$1', [userId]);
      if (n.rows[0].n >= MAX_TEMPLATES) throw new ConflictException(`Tối đa ${MAX_TEMPLATES} mẫu báo giá`);
      const r = await c.query('INSERT INTO proposal_templates(freelancer_id,name,body) VALUES($1,$2,$3) RETURNING id, name, body, created_at',
        [userId, d.name.trim(), d.body]);
      await c.query('COMMIT');
      return r.rows[0];
    } catch (e) { await c.query('ROLLBACK'); throw e; } finally { c.release(); }
  }

  /** Freelancer từ chối lời mời (xóa lời mời; khách có thể mời lại sau). */
  async declineInvite(freelancerId: string, id: string) {
    const r = await this.db.query('DELETE FROM job_invites WHERE id=$1 AND freelancer_id=$2', [id, freelancerId]);
    if (!r.rowCount) throw new NotFoundException();
    return { id };
  }

  /** Chủ việc xem các lời mời đã gửi cho việc của mình, kèm cờ freelancer đã báo giá chưa. */
  async jobInvites(jobId: string, clientId: string) {
    const j = await this.db.query('SELECT client_id FROM jobs WHERE id=$1', [jobId]);
    if (!j.rows[0]) throw new NotFoundException();
    if (j.rows[0].client_id !== clientId) throw new ForbiddenException();
    const { rows } = await this.db.query(
      `SELECT i.id, i.freelancer_id, u.full_name, i.message, i.created_at,
              EXISTS (SELECT 1 FROM proposals p WHERE p.job_id=i.job_id AND p.freelancer_id=i.freelancer_id) AS proposed
       FROM job_invites i JOIN users u ON u.id=i.freelancer_id WHERE i.job_id=$1 ORDER BY i.created_at DESC`, [jobId]);
    return { items: rows };
  }

  async updateTemplate(userId: string, id: string, d: TemplateDto) {
    const r = await this.db.query(
      'UPDATE proposal_templates SET name=$3, body=$4 WHERE id=$1 AND freelancer_id=$2 RETURNING id, name, body, created_at', [id, userId, d.name.trim(), d.body]);
    if (!r.rows[0]) throw new NotFoundException();
    return r.rows[0];
  }

  async deleteTemplate(userId: string, id: string) {
    const r = await this.db.query('DELETE FROM proposal_templates WHERE id=$1 AND freelancer_id=$2', [id, userId]);
    if (!r.rowCount) throw new NotFoundException();
    return { id };
  }
}

@Controller()
@UseGuards(AuthGuard)
export class EngageController {
  constructor(private s: EngageService) {}
  @Get('saved') listSaved(@CurrentUser() u: AuthUser, @Query('kind') kind?: string) { return this.s.listSaved(u.id, kind || undefined); }
  @Put('saved/:kind/:id') save(@CurrentUser() u: AuthUser, @Param('kind') kind: string, @Param('id', ParseUUIDPipe) id: string) { return this.s.save(u.id, kind, id); }
  @Delete('saved/:kind/:id') unsave(@CurrentUser() u: AuthUser, @Param('kind') kind: string, @Param('id', ParseUUIDPipe) id: string) { return this.s.unsave(u.id, kind, id); }

  @Post('jobs/:id/invites') @Roles('client')
  invite(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser, @Body() d: InviteDto) { return this.s.invite(id, u.id, d); }
  @Get('invites') @Roles('freelancer') myInvites(@CurrentUser() u: AuthUser) { return this.s.myInvites(u.id); }
  @Delete('invites/:id') @Roles('freelancer') @HttpCode(200)
  declineInvite(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.s.declineInvite(u.id, id); }
  @Get('jobs/:id/invites') @Roles('client')
  jobInvites(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) { return this.s.jobInvites(id, u.id); }

  @Get('proposal-templates') @Roles('freelancer') listTemplates(@CurrentUser() u: AuthUser) { return this.s.listTemplates(u.id); }
  @Post('proposal-templates') @Roles('freelancer') createTemplate(@CurrentUser() u: AuthUser, @Body() d: TemplateDto) { return this.s.createTemplate(u.id, d); }
  @Put('proposal-templates/:id') @Roles('freelancer')
  updateTemplate(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() d: TemplateDto) { return this.s.updateTemplate(u.id, id, d); }
  @Delete('proposal-templates/:id') @Roles('freelancer') @HttpCode(200)
  deleteTemplate(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.s.deleteTemplate(u.id, id); }
}

@Module({ providers: [EngageService], controllers: [EngageController] })
export class EngageModule {}
