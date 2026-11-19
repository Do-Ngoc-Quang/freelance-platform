import { Body, ConflictException, Controller, ForbiddenException, Get, Inject, Injectable, Module, NotFoundException, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { Pool } from 'pg';
import { PG } from '../db';
import { AuthGuard, AuthUser, CurrentUser } from '../auth';

class ReviewDto {
  @IsInt() @Min(1) @Max(5) rating: number;
  @IsOptional() @IsString() @MaxLength(2000) comment?: string;
}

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
      return r.rows[0];
    } catch (e: any) {
      if (e.code === '23505') throw new ConflictException('Bạn đã đánh giá hợp đồng này');
      throw e;
    }
  }

  async forUser(userId: string) {
    const { rows } = await this.db.query(
      `SELECT r.id, r.contract_id, r.author_id, u.full_name AS author_name, r.rating, r.comment, r.created_at
         FROM reviews r JOIN users u ON u.id=r.author_id WHERE r.target_id=$1 ORDER BY r.created_at DESC LIMIT 100`, [userId]);
    const s = await this.db.query(`SELECT count(*)::int AS count, round(avg(rating)::numeric, 2)::float AS average FROM reviews WHERE target_id=$1`, [userId]);
    return { count: s.rows[0].count, average: s.rows[0].average, reviews: rows };
  }
}

@Controller()
export class ReviewsController {
  constructor(private s: ReviewsService) {}
  @Post('contracts/:id/reviews') @UseGuards(AuthGuard)
  create(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser, @Body() d: ReviewDto) { return this.s.create(id, u.id, d); }
  @Get('users/:id/reviews') forUser(@Param('id', ParseUUIDPipe) id: string) { return this.s.forUser(id); }
}

@Module({ providers: [ReviewsService], controllers: [ReviewsController] })
export class ReviewsModule {}
