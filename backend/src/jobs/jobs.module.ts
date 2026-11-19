import { BadRequestException, Body, ConflictException, Controller, ForbiddenException, Get, Inject, Injectable, Module, NotFoundException, Param, ParseUUIDPipe, Post, Put, Query, UseGuards } from '@nestjs/common';
import { IsArray, IsInt, IsOptional, IsString, Min } from 'class-validator';
import { Pool } from 'pg';
import { PG } from '../db';
import { enqueueEvent } from '../outbox';
import { AuthGuard, AuthUser, CurrentUser, Roles } from '../auth';

class JobDto {
  @IsString() title: string;
  @IsString() description: string;
  @IsOptional() @IsInt() @Min(0) budgetMin?: number;
  @IsOptional() @IsInt() @Min(0) budgetMax?: number;
  @IsOptional() @IsArray() @IsString({ each: true }) skills?: string[];
}

@Injectable()
export class JobsService {
  constructor(@Inject(PG) private db: Pool) {}

  async create(clientId: string, d: JobDto) {
    if (d.budgetMin != null && d.budgetMax != null && d.budgetMax < d.budgetMin)
      throw new BadRequestException('budgetMax phải >= budgetMin');
    const c = await this.db.connect();
    try {
      await c.query('BEGIN');
      const { rows } = await c.query(
        `INSERT INTO jobs(client_id,title,description,budget_min,budget_max,status)
         VALUES($1,$2,$3,$4,$5,'open') RETURNING id`,
        [clientId, d.title, d.description, d.budgetMin ?? null, d.budgetMax ?? null]);
      for (const name of new Set((d.skills ?? []).map((s) => s.trim()).filter(Boolean))) {
        const s = await c.query(
          `INSERT INTO skills(name) VALUES($1) ON CONFLICT (name) DO UPDATE SET name=EXCLUDED.name RETURNING id`, [name]);
        await c.query('INSERT INTO job_skills VALUES($1,$2)', [rows[0].id, s.rows[0].id]);
      }
      await enqueueEvent(c, { type: 'job.created', aggregateType: 'job', aggregateId: rows[0].id, payload: { clientId } });
      await c.query('COMMIT');
      return this.get(rows[0].id);
    } catch (e) { await c.query('ROLLBACK'); throw e; } finally { c.release(); }
  }

  /** Phân trang cursor: ổn định khi có job mới. Cursor = base64url("<created_at ISO>|<id>"). */
  async search(q?: string, skill?: string, limit = 20, cursor?: string, budgetMin?: number, budgetMax?: number) {
    let at: string | null = null, id: string | null = null;
    if (cursor) {
      const [a, b] = Buffer.from(cursor, 'base64url').toString().split('|');
      if (!a || !b || isNaN(Date.parse(a)) || !/^[0-9a-f-]{36}$/.test(b)) throw new BadRequestException('cursor không hợp lệ');
      at = a; id = b;
    }
    const n = Math.min(Math.max(limit, 1), 100);
    const { rows } = await this.db.query(
      `SELECT j.id, j.title, j.budget_min, j.budget_max, j.currency, j.created_at,
              COALESCE((SELECT array_agg(s.name::text) FROM job_skills js JOIN skills s ON s.id=js.skill_id WHERE js.job_id=j.id), '{}') AS skills
       FROM jobs j
       WHERE j.status='open'
         AND ($1::text IS NULL OR j.search @@ plainto_tsquery('simple', $1))
         AND ($2::text IS NULL OR EXISTS (SELECT 1 FROM job_skills js JOIN skills s ON s.id=js.skill_id
                                          WHERE js.job_id=j.id AND s.name=$2))
         AND ($4::timestamptz IS NULL OR (j.created_at, j.id) < ($4::timestamptz, $5::uuid))
         AND ($6::bigint IS NULL OR j.budget_max >= $6)
         AND ($7::bigint IS NULL OR j.budget_min <= $7)
       ORDER BY j.created_at DESC, j.id DESC LIMIT $3`,
      [q || null, skill || null, n + 1, at, id, budgetMin ?? null, budgetMax ?? null]);
    const items = rows.slice(0, n);
    const last = items[items.length - 1];
    const nextCursor = rows.length > n && last
      ? Buffer.from(`${(last.created_at as Date).toISOString()}|${last.id}`).toString('base64url') : null;
    return { items, nextCursor };
  }

  async get(id: string) {
    const { rows } = await this.db.query(
      `SELECT j.*, COALESCE((SELECT array_agg(s.name::text) FROM job_skills js
                             JOIN skills s ON s.id=js.skill_id WHERE js.job_id=j.id), '{}') AS skills
       FROM jobs j WHERE j.id=$1`, [id]);
    if (!rows[0]) throw new NotFoundException();
    const { search, ...job } = rows[0];
    return job;
  }

  /** Chủ job sửa việc khi còn mở (chưa nhận báo giá nào); kỹ năng được thay toàn bộ. */
  async update(id: string, clientId: string, d: JobDto) {
    if (d.budgetMin != null && d.budgetMax != null && d.budgetMax < d.budgetMin)
      throw new BadRequestException('budgetMax phải >= budgetMin');
    const c = await this.db.connect();
    try {
      await c.query('BEGIN');
      const cur = await c.query('SELECT client_id, status FROM jobs WHERE id=$1 FOR UPDATE', [id]);
      if (!cur.rows[0]) throw new NotFoundException();
      if (cur.rows[0].client_id !== clientId) throw new ForbiddenException();
      if (cur.rows[0].status !== 'open') throw new ConflictException('Chỉ sửa được việc đang mở');
      await c.query(`UPDATE jobs SET title=$2, description=$3, budget_min=$4, budget_max=$5 WHERE id=$1`,
        [id, d.title, d.description, d.budgetMin ?? null, d.budgetMax ?? null]);
      if (d.skills) {
        await c.query('DELETE FROM job_skills WHERE job_id=$1', [id]);
        for (const name of new Set(d.skills.map((s) => s.trim()).filter(Boolean))) {
          const s = await c.query(
            `INSERT INTO skills(name) VALUES($1) ON CONFLICT (name) DO UPDATE SET name=EXCLUDED.name RETURNING id`, [name]);
          await c.query('INSERT INTO job_skills VALUES($1,$2)', [id, s.rows[0].id]);
        }
      }
      await c.query('COMMIT');
    } catch (e) { await c.query('ROLLBACK'); throw e; } finally { c.release(); }
    return this.get(id);
  }

  /** Hủy việc đang mở: các báo giá chưa xử lý chuyển thành từ chối và freelancer liên quan được thông báo. */
  async cancel(id: string, clientId: string) {
    const c = await this.db.connect();
    try {
      await c.query('BEGIN');
      const cur = await c.query('SELECT client_id, status FROM jobs WHERE id=$1 FOR UPDATE', [id]);
      if (!cur.rows[0]) throw new NotFoundException();
      if (cur.rows[0].client_id !== clientId) throw new ForbiddenException();
      if (cur.rows[0].status !== 'open') throw new ConflictException('Chỉ hủy được việc đang mở');
      await c.query(`UPDATE jobs SET status='cancelled' WHERE id=$1`, [id]);
      const { rows } = await c.query(
        `UPDATE proposals SET status='rejected' WHERE job_id=$1 AND status IN ('submitted','shortlisted')
         RETURNING freelancer_id`, [id]);
      if (rows.length) {
        await enqueueEvent(c, { type: 'job.cancelled', aggregateType: 'job', aggregateId: id,
          payload: { notify: rows.map((r) => r.freelancer_id), link: `/jobs/${id}` } });
      }
      await c.query('COMMIT');
    } catch (e) { await c.query('ROLLBACK'); throw e; } finally { c.release(); }
    return this.get(id);
  }

  async close(id: string, userId: string) {
    const { rowCount } = await this.db.query(
      `UPDATE jobs SET status='closed' WHERE id=$1 AND client_id=$2 AND status='open'`, [id, userId]);
    if (!rowCount) throw new ForbiddenException();
    return this.get(id);
  }
}

@Controller('jobs')
export class JobsController {
  constructor(private s: JobsService) {}
  @Post() @UseGuards(AuthGuard) @Roles('client')
  create(@CurrentUser() u: AuthUser, @Body() d: JobDto) { return this.s.create(u.id, d); }
  @Get() list(@Query('q') q?: string, @Query('skill') skill?: string,
              @Query('limit') limit?: string, @Query('cursor') cursor?: string,
              @Query('budgetMin') budgetMin?: string, @Query('budgetMax') budgetMax?: string) {
    const num = (v?: string) => {
      if (v === undefined || v === '') return undefined;
      const n = Number(v);
      if (!Number.isInteger(n) || n < 0) throw new BadRequestException('Ngân sách phải là số nguyên không âm');
      return n;
    };
    return this.s.search(q, skill, Number(limit) || 20, cursor, num(budgetMin), num(budgetMax));
  }
  @Get(':id') get(@Param('id', ParseUUIDPipe) id: string) { return this.s.get(id); }
  @Put(':id') @UseGuards(AuthGuard) @Roles('client')
  update(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser, @Body() d: JobDto) { return this.s.update(id, u.id, d); }
  @Post(':id/cancel') @UseGuards(AuthGuard) @Roles('client')
  cancel(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) { return this.s.cancel(id, u.id); }
  @Post(':id/close') @UseGuards(AuthGuard) @Roles('client')
  close(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) { return this.s.close(id, u.id); }
}

@Module({ providers: [JobsService], controllers: [JobsController] })
export class JobsModule {}
