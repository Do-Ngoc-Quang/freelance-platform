import { BadRequestException, Body, Controller, ForbiddenException, Get, Inject, Injectable, Module, NotFoundException, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';
import { Pool } from 'pg';
import { PG } from '../db';
import { enqueueEvent } from '../outbox';
import { AuthGuard, AuthUser, CurrentUser } from '../auth';

class MessageDto {
  @IsString() @MinLength(1) @MaxLength(5000) body: string;
  /** Chỉ chủ job cần chỉ rõ trò chuyện với freelancer nào (freelancer luôn chỉ ở luồng của mình). */
  @IsOptional() @IsUUID() freelancerId?: string;
}

/**
 * Chat theo job: mỗi luồng là (job, một freelancer đã gửi proposal) giữa chủ job và freelancer đó.
 * Freelancer khác không đọc được luồng này; chủ job phải chỉ rõ `freelancerId`.
 */
@Injectable()
export class MessagesService {
  constructor(@Inject(PG) private db: Pool) {}

  /** Trả về { clientId, freelancerId } của luồng mà `userId` được phép truy cập, hoặc ném lỗi. */
  private async resolveThread(jobId: string, userId: string, freelancerId?: string) {
    const { rows } = await this.db.query('SELECT client_id FROM jobs WHERE id=$1', [jobId]);
    if (!rows[0]) throw new NotFoundException();
    const clientId: string = rows[0].client_id;
    const fid = userId === clientId ? freelancerId : userId;
    if (userId === clientId && !fid) throw new BadRequestException('Cần chỉ rõ freelancerId để chọn luồng trò chuyện');
    const bid = await this.db.query('SELECT 1 FROM proposals WHERE job_id=$1 AND freelancer_id=$2', [jobId, fid]);
    if (!bid.rowCount) {
      if (userId === clientId) throw new BadRequestException('Freelancer này chưa gửi proposal cho job');
      throw new ForbiddenException();
    }
    return { clientId, freelancerId: fid as string };
  }

  async send(jobId: string, userId: string, d: MessageDto) {
    const t = await this.resolveThread(jobId, userId, d.freelancerId);
    const c = await this.db.connect();
    try {
      await c.query('BEGIN');
      const { rows } = await c.query(
        'INSERT INTO messages(job_id,sender_id,thread_freelancer_id,body) VALUES($1,$2,$3,$4) RETURNING *',
        [jobId, userId, t.freelancerId, d.body]);
      await enqueueEvent(c, { type: 'message.sent', aggregateType: 'job', aggregateId: jobId,
        payload: { notify: [userId === t.clientId ? t.freelancerId : t.clientId], link: `/jobs/${jobId}` } });
      await c.query('COMMIT');
      return rows[0];
    } catch (e) { await c.query('ROLLBACK'); throw e; } finally { c.release(); }
  }

  async list(jobId: string, userId: string, freelancerId?: string) {
    const t = await this.resolveThread(jobId, userId, freelancerId);
    const { rows } = await this.db.query(
      'SELECT * FROM messages WHERE job_id=$1 AND thread_freelancer_id=$2 ORDER BY created_at, id', [jobId, t.freelancerId]);
    return rows;
  }
}

@Controller('jobs/:id/messages')
@UseGuards(AuthGuard)
export class MessagesController {
  constructor(private s: MessagesService) {}
  @Post() send(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser, @Body() d: MessageDto) {
    return this.s.send(id, u.id, d);
  }
  @Get() list(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser, @Query('freelancerId') freelancerId?: string) {
    if (freelancerId !== undefined && !/^[0-9a-f-]{36}$/i.test(freelancerId)) throw new BadRequestException('freelancerId không hợp lệ');
    return this.s.list(id, u.id, freelancerId);
  }
}

@Module({ providers: [MessagesService], controllers: [MessagesController] })
export class MessagesModule {}
