import { BadRequestException, Body, Controller, ForbiddenException, Get, Inject, Injectable, Module, NotFoundException, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { IsArray, IsInt, IsOptional, IsString, Min } from 'class-validator';
import { Pool } from 'pg';
import { PG } from '../db/db.module';
import { enqueueEvent } from '../outbox/outbox.module';
import { AuthGuard, AuthUser, CurrentUser, Roles } from '../auth/auth';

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

  async search(q?: string, skill?: string, limit = 20, offset = 0) {
    const { rows } = await this.db.query(
      `SELECT j.id, j.title, j.budget_min, j.budget_max, j.currency, j.created_at
       FROM jobs j
       WHERE j.status='open'
         AND ($1::text IS NULL OR j.search @@ plainto_tsquery('simple', $1))
         AND ($2::text IS NULL OR EXISTS (SELECT 1 FROM job_skills js JOIN skills s ON s.id=js.skill_id
                                          WHERE js.job_id=j.id AND s.name=$2))
       ORDER BY j.created_at DESC LIMIT $3 OFFSET $4`,
      [q || null, skill || null, Math.min(limit, 100), offset]);
    return rows;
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
              @Query('limit') limit?: string, @Query('offset') offset?: string) {
    return this.s.search(q, skill, Number(limit) || 20, Number(offset) || 0);
  }
  @Get(':id') get(@Param('id', ParseUUIDPipe) id: string) { return this.s.get(id); }
  @Post(':id/close') @UseGuards(AuthGuard) @Roles('client')
  close(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) { return this.s.close(id, u.id); }
}

@Module({ providers: [JobsService], controllers: [JobsController] })
export class JobsModule {}
