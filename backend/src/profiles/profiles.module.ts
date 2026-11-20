import { BadRequestException, Body, Controller, Delete, Get, HttpCode, Post, Inject, Injectable, Module, NotFoundException, Param, ParseUUIDPipe, Put, Query, UseGuards } from '@nestjs/common';
import { IsArray, IsIn, IsInt, IsOptional, IsString, Matches, MaxLength, Min, MinLength } from 'class-validator';
import { Pool } from 'pg';
import { PG } from '../db';
import { AuthGuard, AuthUser, CurrentUser, Roles } from '../auth';
import { FilesService } from '../files';

class ProfileDto {
  @IsString() headline: string;
  @IsOptional() @IsString() bio?: string;
  @IsOptional() @IsInt() @Min(0) hourlyRate?: number;
  @IsOptional() @IsIn(['available', 'busy', 'away']) availability?: string;
  @IsOptional() @IsArray() @IsString({ each: true }) skills?: string[];
}

class PortfolioDto {
  @IsString() @MinLength(1) @MaxLength(200) title: string;
  @IsOptional() @IsString() @MaxLength(2000) description?: string;
  /** Khóa tệp đã tải lên qua POST /files (ảnh/PDF), tùy chọn. */
  @IsOptional() @Matches(/^[0-9a-f]{32}$/) fileKey?: string;
}

const MAX_PORTFOLIO_ITEMS = 20;
const SORTS: Record<string, { e: string; t: string; d: 'ASC' | 'DESC' }[]> = {
  rating: [{ e: 'p.rating_avg', t: 'numeric', d: 'DESC' }, { e: 'p.rating_count', t: 'int', d: 'DESC' }],
  rate_asc: [{ e: 'COALESCE(p.hourly_rate, 9223372036854775807)', t: 'bigint', d: 'ASC' }],
  newest: [{ e: 'u.created_at', t: 'timestamptz', d: 'DESC' }],
};

@Injectable()
export class ProfilesService {
  constructor(@Inject(PG) private db: Pool, private files: FilesService) {}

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

  /**
   * Danh bạ freelancer: lọc theo kỹ năng, từ khoá (tên/headline) và mức giá giờ tối đa.
   * Phân trang cursor (keyset, ổn định khi dữ liệu đổi) và sắp xếp: rating (mặc định), rate_asc, newest.
   */
  async search(q?: string, skill?: string, maxRate?: number, limit = 20, cursor?: string, sort = 'rating', availability?: string, minRating?: number) {
    if (availability && !['available', 'busy', 'away'].includes(availability)) throw new BadRequestException('availability không hợp lệ (available, busy, away)');
    const spec = SORTS[sort];
    if (!spec) throw new BadRequestException('sort không hợp lệ (rating, rate_asc, newest)');
    const n = Math.min(Math.max(limit, 1), 50);
    if (minRating != null && (!(minRating >= 0 && minRating <= 5))) throw new BadRequestException('minRating phải từ 0 đến 5');
    const params: unknown[] = [q || null, skill || null, maxRate ?? null, availability || null, minRating ?? null];
    let keyset = '';
    if (cursor) {
      let c: unknown;
      try { c = JSON.parse(Buffer.from(cursor, 'base64url').toString()); } catch { c = null; }
      if (!Array.isArray(c) || c.length !== spec.length + 1 || !c.every((v) => typeof v === 'string') || !/^[0-9a-f-]{36}$/.test(c[spec.length]))
        throw new BadRequestException('cursor không hợp lệ');
      const vals = c as string[];
      const ors: string[] = [];
      for (let i = 0; i <= spec.length; i++) {
        const eq = spec.slice(0, i).map((k, j) => { params.push(vals[j]); return `${k.e} = $${params.length}::${k.t}`; });
        if (i < spec.length) { params.push(vals[i]); eq.push(`${spec[i].e} ${spec[i].d === 'DESC' ? '<' : '>'} $${params.length}::${spec[i].t}`); }
        else { params.push(vals[i]); eq.push(`u.id > $${params.length}::uuid`); }
        ors.push(`(${eq.join(' AND ')})`);
      }
      keyset = `AND (${ors.join(' OR ')})`;
    }
    params.push(n + 1);
    const { rows } = await this.db.query(
      `SELECT u.id, u.full_name, p.headline, p.hourly_rate, p.currency, p.availability, p.rating_avg, p.rating_count,
              COALESCE((SELECT array_agg(s.name::text ORDER BY s.name) FROM freelancer_skills fs
                        JOIN skills s ON s.id=fs.skill_id WHERE fs.freelancer_id=u.id), '{}') AS skills,
              ${spec.map((k, i) => `(${k.e})::text AS k${i}`).join(', ')}
       FROM users u JOIN freelancer_profiles p ON p.user_id=u.id
       WHERE u.is_active AND u.anonymized_at IS NULL AND u.processing_restricted_at IS NULL
         AND ($1::text IS NULL OR u.full_name ILIKE '%' || $1 || '%' OR p.headline ILIKE '%' || $1 || '%')
         AND ($2::text IS NULL OR EXISTS (SELECT 1 FROM freelancer_skills fs JOIN skills s ON s.id=fs.skill_id
                                          WHERE fs.freelancer_id=u.id AND s.name=$2))
         AND ($3::bigint IS NULL OR p.hourly_rate <= $3)
         AND ($4::text IS NULL OR p.availability = $4)
         AND ($5::numeric IS NULL OR p.rating_avg >= $5::numeric)
         ${keyset}
       ORDER BY ${spec.map((k) => `${k.e} ${k.d}`).join(', ')}, u.id LIMIT $${params.length}`, params);
    const page = rows.slice(0, n);
    const last = rows.length > n ? page[page.length - 1] : null;
    const nextCursor = last ? Buffer.from(JSON.stringify([...spec.map((_, i) => String(last[`k${i}`])), last.id])).toString('base64url') : null;
    const keys = spec.map((_, i) => `k${i}`);
    const items = page.map((r) => Object.fromEntries(Object.entries(r).filter(([k]) => !keys.includes(k))));
    return { items, nextCursor };
  }

  async get(id: string) {
    const { rows } = await this.db.query(
      `SELECT u.id, u.full_name, p.headline, p.bio, p.hourly_rate, p.currency, p.availability,
              p.rating_avg, p.rating_count, (u.kyc_status = 'verified') AS verified,
              COALESCE((SELECT array_agg(s.name::text ORDER BY s.name) FROM freelancer_skills fs
                        JOIN skills s ON s.id=fs.skill_id WHERE fs.freelancer_id=u.id), '{}') AS skills
       FROM users u JOIN freelancer_profiles p ON p.user_id=u.id WHERE u.id=$1`, [id]);
    if (!rows[0]) throw new NotFoundException();
    const portfolio = await this.db.query(
      'SELECT id, title, description, file_key, created_at FROM portfolio_items WHERE freelancer_id=$1 ORDER BY created_at DESC, id', [id]);
    // Thành tích công khai: chỉ số đếm từ hợp đồng; "khách quen" = khách đã ký từ 2 hợp đồng (không hủy) trở lên.
    const st = (await this.db.query(
      `SELECT count(*) FILTER (WHERE status='completed')::int AS completed,
              count(*) FILTER (WHERE status IN ('active','disputed'))::int AS active,
              (SELECT count(*)::int FROM (SELECT client_id FROM contracts WHERE freelancer_id=$1 AND status <> 'cancelled'
                                          GROUP BY client_id HAVING count(*) >= 2) r) AS repeat_clients
         FROM contracts WHERE freelancer_id=$1`, [id])).rows[0];
    return { ...rows[0], portfolio: portfolio.rows, stats: { completedContracts: st.completed, activeContracts: st.active, repeatClients: st.repeat_clients } };
  }

  async addPortfolio(userId: string, d: PortfolioDto) {
    const n = await this.db.query('SELECT count(*)::int AS n FROM portfolio_items WHERE freelancer_id=$1', [userId]);
    if (n.rows[0].n >= MAX_PORTFOLIO_ITEMS) throw new BadRequestException(`Tối đa ${MAX_PORTFOLIO_ITEMS} sản phẩm trong portfolio`);
    if (d.fileKey) await this.files.assertOwned(userId, d.fileKey);
    const { rows } = await this.db.query(
      `INSERT INTO portfolio_items(freelancer_id, title, description, file_key) VALUES($1,$2,$3,$4)
       RETURNING id, title, description, file_key, created_at`, [userId, d.title.trim(), d.description ?? null, d.fileKey ?? null]);
    return rows[0];
  }

  async updatePortfolio(userId: string, id: string, d: PortfolioDto) {
    if (d.fileKey) await this.files.assertOwned(userId, d.fileKey);
    const { rows } = await this.db.query(
      `UPDATE portfolio_items SET title=$3, description=$4, file_key=$5 WHERE id=$1 AND freelancer_id=$2
       RETURNING id, title, description, file_key, created_at`, [id, userId, d.title.trim(), d.description ?? null, d.fileKey ?? null]);
    if (!rows[0]) throw new NotFoundException();
    return rows[0];
  }

  async removePortfolio(userId: string, id: string) {
    const { rowCount } = await this.db.query('DELETE FROM portfolio_items WHERE id=$1 AND freelancer_id=$2', [id, userId]);
    if (!rowCount) throw new NotFoundException();
  }
}

@Controller('freelancers')
export class ProfilesController {
  constructor(private s: ProfilesService) {}
  @Put('me') @UseGuards(AuthGuard) @Roles('freelancer')
  update(@CurrentUser() u: AuthUser, @Body() d: ProfileDto) { return this.s.update(u.id, d); }
  @Post('me/portfolio') @UseGuards(AuthGuard) @Roles('freelancer')
  addPortfolio(@CurrentUser() u: AuthUser, @Body() d: PortfolioDto) { return this.s.addPortfolio(u.id, d); }
  @Put('me/portfolio/:itemId') @UseGuards(AuthGuard) @Roles('freelancer')
  updatePortfolio(@CurrentUser() u: AuthUser, @Param('itemId', ParseUUIDPipe) itemId: string, @Body() d: PortfolioDto) {
    return this.s.updatePortfolio(u.id, itemId, d);
  }
  @Delete('me/portfolio/:itemId') @HttpCode(204) @UseGuards(AuthGuard) @Roles('freelancer')
  removePortfolio(@CurrentUser() u: AuthUser, @Param('itemId', ParseUUIDPipe) itemId: string) { return this.s.removePortfolio(u.id, itemId); }
  @Get() search(@Query('q') q?: string, @Query('skill') skill?: string, @Query('maxRate') maxRate?: string, @Query('limit') limit?: string, @Query('cursor') cursor?: string, @Query('sort') sort?: string, @Query('availability') availability?: string, @Query('minRating') minRating?: string) {
    const mr = minRating === undefined || minRating === '' ? undefined : Number(minRating);
    if (mr !== undefined && Number.isNaN(mr)) throw new BadRequestException('minRating phải từ 0 đến 5');
    const r = maxRate === undefined || maxRate === '' ? undefined : Number(maxRate);
    if (r !== undefined && (!Number.isInteger(r) || r < 0)) throw new BadRequestException('maxRate phải là số nguyên không âm');
    return this.s.search(q, skill, r, Number(limit) || 20, cursor || undefined, sort || undefined, availability || undefined, mr);
  }
  @Get(':id') get(@Param('id', ParseUUIDPipe) id: string) { return this.s.get(id); }
}

@Module({ providers: [ProfilesService], controllers: [ProfilesController] })
export class ProfilesModule {}
