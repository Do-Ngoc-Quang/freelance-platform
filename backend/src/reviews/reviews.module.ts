import { Body, ConflictException, Controller, ForbiddenException, Get, Inject, Injectable, Module, NotFoundException, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';
import { Pool } from 'pg';
import { PG } from '../db';
import { AuthGuard, AuthUser, CurrentUser } from '../auth';
import { enqueueEvent } from '../outbox';

class ReviewDto {
  @IsInt() @Min(1) @Max(5) rating: number;
  @IsOptional() @IsString() @MaxLength(2000) comment?: string;
}

class ReplyDto { @IsString() @MinLength(2) @MaxLength(1000) reply: string; }

/** Hiển thị công bằng: đánh giá chỉ lộ khi bên kia cũng đã đánh giá, hoặc sau 14 ngày (chống đánh giá trả đũa). */
export const REVEAL_DAYS = 14;
const VISIBLE = `(EXISTS (SELECT 1 FROM reviews o WHERE o.contract_id=r.contract_id AND o.author_id=r.target_id)
                  OR r.created_at <= now() - interval '${REVEAL_DAYS} days')`;

@Injectable()
export class ReviewsService {
  constructor(@Inject(PG) private db: Pool) {}

  /** Chỉ hai bên của hợp đồng đã hoàn tất; mỗi bên đúng một đánh giá, cho bên còn lại. */
  async create(contractId: string, userId: string, d: ReviewDto) {
    const { rows } = await this.db.query('SELECT client_id, freelancer_id, status FROM contracts WHERE id=$1', [contractId]);
    const c = rows[0];
    if (!c) throw new NotFoundException();
    if (c.client_id !== userId && c.freelancer_id !== userId) throw new ForbiddenException();
    if (c.status !== 'completed') throw new ConflictException('Chỉ đánh giá được khi hợp đồng đã hoàn tất');
    const target = c.client_id === userId ? c.freelancer_id : c.client_id;
    try {
      const r = await this.db.query(
        `INSERT INTO reviews(contract_id, author_id, target_id, rating, comment) VALUES($1,$2,$3,$4,$5) RETURNING *`,
        [contractId, userId, target, d.rating, d.comment ?? null]);
      await this.refreshRating(target);
      await this.refreshRating(userId); // đánh giá của bên kia (nếu có) vừa được lộ
      return r.rows[0];
    } catch (e: any) {
      if (e.code === '23505') throw new ConflictException('Bạn đã đánh giá hợp đồng này');
      throw e;
    }
  }

  /** Tính lại điểm trung bình trên hồ sơ freelancer, chỉ từ các đánh giá đã lộ. */
  private async refreshRating(userId: string) {
    await this.db.query(
      `UPDATE freelancer_profiles p SET rating_avg = COALESCE(x.avg, 0), rating_count = x.n
       FROM (SELECT count(*)::int AS n, round(avg(r.rating)::numeric, 2) AS avg FROM reviews r WHERE r.target_id=$1 AND ${VISIBLE}) x
       WHERE p.user_id=$1`, [userId]);
  }

  async forUser(userId: string) {
    await this.refreshRating(userId); // phản ánh cả các đánh giá vừa quá hạn 14 ngày
    const { rows } = await this.db.query(
      `SELECT r.id, r.contract_id, r.author_id, u.full_name AS author_name, r.rating, r.comment, r.reply, r.replied_at, r.created_at
         FROM reviews r JOIN users u ON u.id=r.author_id WHERE r.target_id=$1 AND ${VISIBLE} ORDER BY r.created_at DESC LIMIT 100`, [userId]);
    const s = await this.db.query(`SELECT count(*)::int AS count, round(avg(r.rating)::numeric, 2)::float AS average FROM reviews r WHERE r.target_id=$1 AND ${VISIBLE}`, [userId]);
    return { count: s.rows[0].count, average: s.rows[0].average, reviews: rows };
  }

  /** Người được đánh giá trả lời công khai đúng một lần, chỉ khi đánh giá đã lộ. */
  async reply(reviewId: string, userId: string, d: ReplyDto) {
    const c = await this.db.connect();
    try {
      await c.query('BEGIN');
      const { rows } = await c.query(
        `SELECT r.author_id, r.target_id, r.reply, ${VISIBLE} AS visible, r.contract_id FROM reviews r WHERE r.id=$1 FOR UPDATE`, [reviewId]);
      const r = rows[0];
      if (!r) throw new NotFoundException();
      if (r.target_id !== userId) throw new ForbiddenException();
      if (!r.visible) throw new ConflictException('Đánh giá chưa được hiển thị');
      if (r.reply) throw new ConflictException('Bạn đã trả lời đánh giá này');
      const u = await c.query('UPDATE reviews SET reply=$2, replied_at=now() WHERE id=$1 RETURNING id, reply, replied_at', [reviewId, d.reply.trim()]);
      await enqueueEvent(c, { type: 'review.replied', aggregateType: 'review', aggregateId: reviewId,
        payload: { notify: [r.author_id], link: `/users/${userId}` } });
      await c.query('COMMIT');
      return u.rows[0];
    } catch (e) { await c.query('ROLLBACK'); throw e; } finally { c.release(); }
  }
}

@Controller()
export class ReviewsController {
  constructor(private s: ReviewsService) {}
  @Post('contracts/:id/reviews') @UseGuards(AuthGuard)
  create(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser, @Body() d: ReviewDto) { return this.s.create(id, u.id, d); }
  @Post('reviews/:id/reply') @UseGuards(AuthGuard)
  reply(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser, @Body() d: ReplyDto) { return this.s.reply(id, u.id, d); }
  @Get('users/:id/reviews') forUser(@Param('id', ParseUUIDPipe) id: string) { return this.s.forUser(id); }
}

@Module({ providers: [ReviewsService], controllers: [ReviewsController] })
export class ReviewsModule {}
