import { BadRequestException, Body, Controller, ForbiddenException, Get, HttpCode, Inject, Injectable, Module, NotFoundException, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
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
 * Chat theo job: mỗi luồng là (job, một freelancer đã gửi báo giá) giữa chủ job và freelancer đó.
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
      if (userId === clientId) throw new BadRequestException('Freelancer này chưa gửi báo giá cho việc');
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

/** Chat theo hợp đồng: chỉ hai bên hợp đồng; phân trang cursor lùi theo id; có trạng thái đã đọc. */
@Injectable()
export class ContractChatService {
  constructor(@Inject(PG) private db: Pool) {}

  private async party(contractId: string, userId: string) {
    const { rows } = await this.db.query('SELECT client_id, freelancer_id FROM contracts WHERE id=$1', [contractId]);
    const c = rows[0];
    if (!c) throw new NotFoundException();
    if (c.client_id !== userId && c.freelancer_id !== userId) throw new ForbiddenException();
    return c as { client_id: string; freelancer_id: string };
  }

  async send(contractId: string, userId: string, body: string) {
    const c = await this.party(contractId, userId);
    const conn = await this.db.connect();
    try {
      await conn.query('BEGIN');
      const { rows } = await conn.query('INSERT INTO messages(contract_id,sender_id,body) VALUES($1,$2,$3) RETURNING *', [contractId, userId, body]);
      await enqueueEvent(conn, { type: 'message.sent', aggregateType: 'contract', aggregateId: contractId,
        payload: { notify: [userId === c.client_id ? c.freelancer_id : c.client_id], link: `/contracts/${contractId}` } });
      await conn.query('COMMIT');
      return rows[0];
    } catch (e) { await conn.query('ROLLBACK'); throw e; } finally { conn.release(); }
  }

  /** Trả `limit` tin mới nhất (hoặc cũ hơn `before`), xếp tăng dần; `nextCursor` là id để lấy trang cũ hơn. */
  async list(contractId: string, userId: string, limit = 30, before?: string, q?: string) {
    await this.party(contractId, userId);
    const needle = q?.trim() || null;
    if (needle && needle.length > 100) throw new BadRequestException('q quá dài');
    const n = Math.min(Math.max(limit, 1), 100);
    if (before !== undefined && !/^\d{1,18}$/.test(before)) throw new BadRequestException('before không hợp lệ');
    const { rows } = await this.db.query(
      `SELECT * FROM messages WHERE contract_id=$1 AND ($2::bigint IS NULL OR id < $2)
         AND ($4::text IS NULL OR strpos(lower(body), lower($4)) > 0) ORDER BY id DESC LIMIT $3`,
      [contractId, before ?? null, n + 1, needle]);
    const page = rows.slice(0, n);
    const nextCursor = rows.length > n ? String(page[page.length - 1].id) : null;
    const un = await this.db.query(
      `SELECT count(*)::int AS n FROM messages m WHERE m.contract_id=$1 AND m.sender_id <> $2
         AND m.id > COALESCE((SELECT last_message_id FROM message_reads WHERE user_id=$2 AND contract_id=$1), 0)`, [contractId, userId]);
    return { items: page.reverse(), nextCursor, unread: un.rows[0].n as number };
  }

  /** Tin chưa đọc trên mọi hợp đồng của mình (chỉ hợp đồng có tin chưa đọc), tổng và theo hợp đồng. */
  async unreadOverview(userId: string) {
    const { rows } = await this.db.query(
      `SELECT c.id AS contract_id, j.title AS job_title, count(*)::int AS unread
       FROM messages m JOIN contracts c ON c.id=m.contract_id JOIN jobs j ON j.id=c.job_id
       WHERE (c.client_id=$1 OR c.freelancer_id=$1) AND m.sender_id <> $1
         AND m.id > COALESCE((SELECT last_message_id FROM message_reads r WHERE r.user_id=$1 AND r.contract_id=c.id), 0)
       GROUP BY c.id, j.title ORDER BY max(m.id) DESC`, [userId]);
    return { total: rows.reduce((a, r) => a + r.unread, 0), items: rows };
  }

  /** Đánh dấu đã đọc đến tin mới nhất hiện có (không bao giờ lùi lại). */
  async markRead(contractId: string, userId: string) {
    await this.party(contractId, userId);
    await this.db.query(
      `INSERT INTO message_reads(user_id, contract_id, last_message_id)
       SELECT $1, $2, COALESCE(max(id), 0) FROM messages WHERE contract_id=$2
       ON CONFLICT (user_id, contract_id) DO UPDATE SET last_message_id = GREATEST(message_reads.last_message_id, EXCLUDED.last_message_id)`,
      [userId, contractId]);
    return { unread: 0 };
  }
}

@Controller('contracts/:id/messages')
@UseGuards(AuthGuard)
export class ContractChatController {
  constructor(private s: ContractChatService) {}
  @Post() send(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser, @Body() d: MessageDto) { return this.s.send(id, u.id, d.body); }
  @Get() list(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser, @Query('limit') limit?: string, @Query('before') before?: string, @Query('q') q?: string) {
    return this.s.list(id, u.id, Number(limit) || 30, before, q);
  }
  @Post('read') @HttpCode(200) read(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) { return this.s.markRead(id, u.id); }
}

@Controller('messages')
@UseGuards(AuthGuard)
export class UnreadController {
  constructor(private s: ContractChatService) {}
  @Get('unread') unread(@CurrentUser() u: AuthUser) { return this.s.unreadOverview(u.id); }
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

@Module({ providers: [MessagesService, ContractChatService], controllers: [MessagesController, ContractChatController, UnreadController] })
export class MessagesModule {}
