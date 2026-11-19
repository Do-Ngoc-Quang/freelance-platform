import { BadRequestException, Body, Controller, Get, Inject, Injectable, Module, NotFoundException, Param, ParseUUIDPipe, Put, Query, UseGuards } from '@nestjs/common';
import { IsArray, IsIn, IsInt, IsOptional, IsString, Min } from 'class-validator';
import { Pool } from 'pg';
import { PG } from '../db';
import { AuthGuard, AuthUser, CurrentUser, Roles } from '../auth';

class ProfileDto {
  @IsString() headline: string;
  @IsOptional() @IsString() bio?: string;
  @IsOptional() @IsInt() @Min(0) hourlyRate?: number;
  @IsOptional() @IsIn(['available', 'busy', 'away']) availability?: string;
  @IsOptional() @IsArray() @IsString({ each: true }) skills?: string[];
}

@Injectable()
export class ProfilesService {
  constructor(@Inject(PG) private db: Pool) {}

  async update(userId: string, d: ProfileDto) {
    const c = await this.db.connect();
    try {
      await c.query('BEGIN');
      await c.query(
        `UPDATE freelancer_profiles SET headline=$2, bio=$3, hourly_rate=$4,
           availability=COALESCE($5, availability) WHERE user_id=$1`,
        [userId, d.headline, d.bio ?? null, d.hourlyRate ?? null, d.availability ?? null]);
      if (d.skills) {
        await c.query('DELETE FROM freelancer_skills WHERE freelancer_id=$1', [userId]);
        for (const name of new Set(d.skills.map((s) => s.trim()).filter(Boolean))) {
          const { rows } = await c.query(
            `INSERT INTO skills(name) VALUES($1)
             ON CONFLICT (name) DO UPDATE SET name=EXCLUDED.name RETURNING id`, [name]);
          await c.query('INSERT INTO freelancer_skills VALUES($1,$2)', [userId, rows[0].id]);
        }
      }
      await c.query('COMMIT');
    } catch (e) { await c.query('ROLLBACK'); throw e; } finally { c.release(); }
    return this.get(userId);
  }

  /** Danh bạ freelancer: lọc theo kỹ năng, từ khoá (tên/headline) và mức giá giờ tối đa; xếp theo đánh giá. */
  async search(q?: string, skill?: string, maxRate?: number, limit = 20) {
    const { rows } = await this.db.query(
      `SELECT u.id, u.full_name, p.headline, p.hourly_rate, p.currency, p.availability, p.rating_avg, p.rating_count,
              COALESCE((SELECT array_agg(s.name::text ORDER BY s.name) FROM freelancer_skills fs
                        JOIN skills s ON s.id=fs.skill_id WHERE fs.freelancer_id=u.id), '{}') AS skills
       FROM users u JOIN freelancer_profiles p ON p.user_id=u.id
       WHERE u.is_active AND u.anonymized_at IS NULL AND u.processing_restricted_at IS NULL
         AND ($1::text IS NULL OR u.full_name ILIKE '%' || $1 || '%' OR p.headline ILIKE '%' || $1 || '%')
         AND ($2::text IS NULL OR EXISTS (SELECT 1 FROM freelancer_skills fs JOIN skills s ON s.id=fs.skill_id
                                          WHERE fs.freelancer_id=u.id AND s.name=$2))
         AND ($3::bigint IS NULL OR p.hourly_rate <= $3)
       ORDER BY p.rating_avg DESC, p.rating_count DESC, u.id LIMIT $4`,
      [q || null, skill || null, maxRate ?? null, Math.min(Math.max(limit, 1), 50)]);
    return rows;
  }

  async get(id: string) {
    const { rows } = await this.db.query(
      `SELECT u.id, u.full_name, p.headline, p.bio, p.hourly_rate, p.currency, p.availability,
              p.rating_avg, p.rating_count,
              COALESCE((SELECT array_agg(s.name::text ORDER BY s.name) FROM freelancer_skills fs
                        JOIN skills s ON s.id=fs.skill_id WHERE fs.freelancer_id=u.id), '{}') AS skills
       FROM users u JOIN freelancer_profiles p ON p.user_id=u.id WHERE u.id=$1`, [id]);
    if (!rows[0]) throw new NotFoundException();
    return rows[0];
  }
}

@Controller('freelancers')
export class ProfilesController {
  constructor(private s: ProfilesService) {}
  @Put('me') @UseGuards(AuthGuard) @Roles('freelancer')
  update(@CurrentUser() u: AuthUser, @Body() d: ProfileDto) { return this.s.update(u.id, d); }
  @Get() search(@Query('q') q?: string, @Query('skill') skill?: string, @Query('maxRate') maxRate?: string, @Query('limit') limit?: string) {
    const r = maxRate === undefined || maxRate === '' ? undefined : Number(maxRate);
    if (r !== undefined && (!Number.isInteger(r) || r < 0)) throw new BadRequestException('maxRate phải là số nguyên không âm');
    return this.s.search(q, skill, r, Number(limit) || 20);
  }
  @Get(':id') get(@Param('id', ParseUUIDPipe) id: string) { return this.s.get(id); }
}

@Module({ providers: [ProfilesService], controllers: [ProfilesController] })
export class ProfilesModule {}
