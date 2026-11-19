import { Body, Controller, ForbiddenException, Get, Inject, Injectable, Module, NotFoundException, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { IsString, MinLength } from 'class-validator';
import { Pool } from 'pg';
import { PG } from '../db/db.module';
import { AuthGuard, AuthUser, CurrentUser } from '../auth/auth';

class MessageDto { @IsString() @MinLength(1) body: string; }

/** Chat theo job: chủ job nói chuyện với từng freelancer đã gửi proposal. Chỉ hai bên liên quan được đọc/ghi. */
@Injectable()
export class MessagesService {
  constructor(@Inject(PG) private db: Pool) {}

  private async assertParticipant(jobId: string, userId: string) {
    const { rows } = await this.db.query(
      `SELECT j.client_id,
              EXISTS (SELECT 1 FROM proposals p WHERE p.job_id=j.id AND p.freelancer_id=$2) AS is_bidder
       FROM jobs j WHERE j.id=$1`, [jobId, userId]);
    if (!rows[0]) throw new NotFoundException();
    if (rows[0].client_id !== userId && !rows[0].is_bidder) throw new ForbiddenException();
  }

  async send(jobId: string, userId: string, body: string) {
    await this.assertParticipant(jobId, userId);
    const { rows } = await this.db.query(
      'INSERT INTO messages(job_id,sender_id,body) VALUES($1,$2,$3) RETURNING *', [jobId, userId, body]);
    return rows[0];
  }

  async list(jobId: string, userId: string) {
    await this.assertParticipant(jobId, userId);
    const { rows } = await this.db.query(
      'SELECT * FROM messages WHERE job_id=$1 ORDER BY created_at, id', [jobId]);
    return rows;
  }
}

@Controller('jobs/:id/messages')
@UseGuards(AuthGuard)
export class MessagesController {
  constructor(private s: MessagesService) {}
  @Post() send(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser, @Body() d: MessageDto) {
    return this.s.send(id, u.id, d.body);
  }
  @Get() list(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) { return this.s.list(id, u.id); }
}

@Module({ providers: [MessagesService], controllers: [MessagesController] })
export class MessagesModule {}
