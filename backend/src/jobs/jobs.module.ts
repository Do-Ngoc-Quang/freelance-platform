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

  /**
   * Tìm việc, phân trang cursor (keyset, ổn định khi có việc mới). Sắp xếp: newest (mặc định), budget_desc, budget_asc.
   * `skills` (nhiều kỹ năng) khớp bất kỳ kỹ năng nào. Cursor = base64url("<ngân sách>|<created_at ISO>|<id>").
   */
  async search(q?: string, skill?: string, limit = 20, cursor?: string, budgetMin?: number, budgetMax?: number, sort = 'newest', skills: string[] = [], postedWithin?: number, maxProposals?: number) {
    const dirs: Record<string, 'ASC' | 'DESC'> = { newest: 'DESC', budget_desc: 'DESC', budget_asc: 'ASC' };
    const dir = dirs[sort];
    if (!dir) throw new BadRequestException('sort không hợp lệ (newest, budget_desc, budget_asc)');
    const byBudget = sort !== 'newest';
    const bud = 'COALESCE(j.budget_max, 0)';
    let kb: string | null = null, at: string | null = null, id: string | null = null;
    if (cursor) {
      const parts = Buffer.from(cursor, 'base64url').toString().split('|');
      if (parts.length !== 3) throw new BadRequestException('cursor không hợp lệ');
      [kb, at, id] = parts;
      if (!/^\d+$/.test(kb) || isNaN(Date.parse(at)) || !/^[0-9a-f-]{36}$/.test(id)) throw new BadRequestException('cursor không hợp lệ');
    }
    const n = Math.min(Math.max(limit, 1), 100);
    const op = dir === 'DESC' ? '<' : '>';
    const keyset = byBudget ? `(${bud}, j.created_at, j.id) ${op} ($4::bigint, $5::timestamptz, $8::uuid)`
                            : `(j.created_at, j.id) < ($5::timestamptz, $8::uuid) AND ($4::bigint IS NOT NULL OR true)`;
    const { rows } = await this.db.query(
      `SELECT j.id, j.title, j.budget_min, j.budget_max, j.currency, j.created_at,
              COALESCE((SELECT array_agg(s.name::text) FROM job_skills js JOIN skills s ON s.id=js.skill_id WHERE js.job_id=j.id), '{}') AS skills,
              (SELECT count(*)::int FROM proposals p WHERE p.job_id=j.id AND p.status <> 'withdrawn') AS proposal_count
       FROM jobs j
       WHERE j.status='open'
         AND ($1::text IS NULL OR j.search @@ plainto_tsquery('simple', $1))
         AND ($2::text IS NULL OR EXISTS (SELECT 1 FROM job_skills js JOIN skills s ON s.id=js.skill_id
                                          WHERE js.job_id=j.id AND s.name=$2))
         AND (cardinality($9::text[]) = 0 OR EXISTS (SELECT 1 FROM job_skills js JOIN skills s ON s.id=js.skill_id
                                          WHERE js.job_id=j.id AND s.name = ANY($9::text[])))
         AND ($5::timestamptz IS NULL OR ${keyset})
         AND ($6::bigint IS NULL OR j.budget_max >= $6)
         AND ($7::bigint IS NULL OR j.budget_min <= $7)
         AND ($10::int IS NULL OR j.created_at > now() - make_interval(days => $10::int))
         AND ($11::int IS NULL OR (SELECT count(*) FROM proposals p WHERE p.job_id=j.id AND p.status <> 'withdrawn') <= $11::int)
       ORDER BY ${byBudget ? `${bud} ${dir}, ` : ''}j.created_at ${dir}, j.id ${dir} LIMIT $3`,
      [q || null, skill || null, n + 1, kb, at, budgetMin ?? null, budgetMax ?? null, id, skills, postedWithin ?? null, maxProposals ?? null]);
    const items = rows.slice(0, n);
    const last = items[items.length - 1];
    const nextCursor = rows.length > n && last
      ? Buffer.from(`${last.budget_max ?? 0}|${(last.created_at as Date).toISOString()}|${last.id}`).toString('base64url') : null;
    return { items, nextCursor };
  }

  /** Việc của chính client (mọi trạng thái trừ nháp), mới nhất trước; dùng để chọn việc khi mời freelancer. */
  async mine(clientId: string, status?: string) {
    if (status && !['open', 'in_progress', 'closed', 'cancelled'].includes(status)) throw new BadRequestException('status không hợp lệ');
    const { rows } = await this.db.query(
      `SELECT id, title, status, budget_min, budget_max, currency, created_at,
              (SELECT count(*)::int FROM proposals p WHERE p.job_id=jobs.id AND p.status <> 'withdrawn') AS proposal_count FROM jobs
       WHERE client_id=$1 AND status <> 'draft' AND ($2::text IS NULL OR status::text = $2) ORDER BY created_at DESC LIMIT 100`, [clientId, status || null]);
    return { items: rows };
  }

  /**
   * Việc gợi ý cho freelancer: xếp theo số kỹ năng trùng với hồ sơ (nhiều trước), rồi mới nhất; bỏ việc đã báo giá
   * và chỉ gồm việc có ít nhất một kỹ năng trùng.
   * Phân trang bằng offset an toàn vì danh sách theo hồ sơ riêng và nhỏ.
   */
  async recommended(freelancerId: string, limit = 20, offset = 0) {
    const n = Math.min(Math.max(limit, 1), 50);
    const { rows } = await this.db.query(
      `SELECT j.id, j.title, j.budget_min, j.budget_max, j.currency, j.created_at,
              COALESCE((SELECT array_agg(s.name::text ORDER BY s.name) FROM job_skills js JOIN skills s ON s.id=js.skill_id WHERE js.job_id=j.id), '{}') AS skills,
              (SELECT count(*)::int FROM job_skills js JOIN freelancer_skills fs ON fs.skill_id=js.skill_id AND fs.freelancer_id=$1 WHERE js.job_id=j.id) AS match_count
       FROM jobs j
       WHERE j.status='open'
         AND NOT EXISTS (SELECT 1 FROM proposals p WHERE p.job_id=j.id AND p.freelancer_id=$1)
         AND EXISTS (SELECT 1 FROM job_skills js JOIN freelancer_skills fs ON fs.skill_id=js.skill_id AND fs.freelancer_id=$1 WHERE js.job_id=j.id)
       ORDER BY match_count DESC, j.created_at DESC, j.id DESC LIMIT $2 OFFSET $3`, [freelancerId, n + 1, Math.max(offset, 0)]);
    const items = rows.slice(0, n);
    return { items, nextOffset: rows.length > n ? Math.max(offset, 0) + n : null };
  }

  async get(id: string) {
    const { rows } = await this.db.query(
      `SELECT j.*, COALESCE((SELECT array_agg(s.name::text) FROM job_skills js
                             JOIN skills s ON s.id=js.skill_id WHERE js.job_id=j.id), '{}') AS skills
       FROM jobs j WHERE j.id=$1`, [id]);
    if (!rows[0]) throw new NotFoundException();
    const { search, ...job } = rows[0];
    const [pc, cs] = await Promise.all([
      this.db.query(`SELECT count(*)::int AS n FROM proposals WHERE job_id=$1 AND status <> 'withdrawn'`, [id]),
      // Hồ sơ uy tín của khách hàng: chỉ số đếm, không lộ nội dung hợp đồng.
      this.db.query(
        `SELECT (SELECT count(*)::int FROM jobs WHERE client_id=$1 AND status <> 'draft') AS jobs_posted,
                (SELECT count(*)::int FROM contracts WHERE client_id=$1) AS hires,
                (SELECT count(*)::int FROM contracts WHERE client_id=$1 AND status='completed') AS completed`, [job.client_id]),
    ]);
    return { ...job, proposal_count: pc.rows[0].n,
      client_stats: { jobsPosted: cs.rows[0].jobs_posted, hires: cs.rows[0].hires, completed: cs.rows[0].completed } };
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

  /** Đăng lại việc: tạo bản sao mở mới (cùng tiêu đề, mô tả, ngân sách, kỹ năng) từ việc của chính mình ở mọi trạng thái. */
  async duplicate(id: string, clientId: string) {
    const j = await this.get(id);
    if (j.client_id !== clientId) throw new ForbiddenException();
    return this.create(clientId, {
      title: j.title, description: j.description,
      budgetMin: j.budget_min == null ? undefined : Number(j.budget_min),
      budgetMax: j.budget_max == null ? undefined : Number(j.budget_max),
      skills: j.skills,
    });
  }

  /** Mở lại việc đã đóng (không mở lại việc đã hủy hoặc đã có hợp đồng). */
  async reopen(id: string, clientId: string) {
    const { rows } = await this.db.query('SELECT client_id, status FROM jobs WHERE id=$1', [id]);
    if (!rows[0]) throw new NotFoundException();
    if (rows[0].client_id !== clientId) throw new ForbiddenException();
    if (rows[0].status !== 'closed') throw new ConflictException('Chỉ mở lại được việc đã đóng');
    const taken = await this.db.query(`SELECT 1 FROM contracts WHERE job_id=$1 AND status <> 'cancelled'`, [id]);
    if (taken.rowCount) throw new ConflictException('Việc đã có hợp đồng, không mở lại được');
    await this.db.query(`UPDATE jobs SET status='open' WHERE id=$1 AND status='closed'`, [id]);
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
              @Query('budgetMin') budgetMin?: string, @Query('budgetMax') budgetMax?: string,
              @Query('sort') sort?: string, @Query('skills') skills?: string,
              @Query('postedWithin') postedWithin?: string, @Query('maxProposals') maxProposals?: string) {
    const num = (v?: string) => {
      if (v === undefined || v === '') return undefined;
      const n = Number(v);
      if (!Number.isInteger(n) || n < 0) throw new BadRequestException('Ngân sách phải là số nguyên không âm');
      return n;
    };
    const list = (skills ?? '').split(',').map((x) => x.trim()).filter(Boolean).slice(0, 10);
    return this.s.search(q, skill, Number(limit) || 20, cursor, num(budgetMin), num(budgetMax), sort || undefined, list, num(postedWithin), num(maxProposals));
  }
  @Get('mine') @UseGuards(AuthGuard) @Roles('client')
  mine(@CurrentUser() u: AuthUser, @Query('status') status?: string) { return this.s.mine(u.id, status || undefined); }
  @Get('recommended') @UseGuards(AuthGuard) @Roles('freelancer')
  recommended(@CurrentUser() u: AuthUser, @Query('limit') limit?: string, @Query('offset') offset?: string) {
    return this.s.recommended(u.id, Number(limit) || 20, Number(offset) || 0);
  }
  @Get(':id') get(@Param('id', ParseUUIDPipe) id: string) { return this.s.get(id); }
  @Put(':id') @UseGuards(AuthGuard) @Roles('client')
  update(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser, @Body() d: JobDto) { return this.s.update(id, u.id, d); }
  @Post(':id/cancel') @UseGuards(AuthGuard) @Roles('client')
  cancel(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) { return this.s.cancel(id, u.id); }
  @Post(':id/duplicate') @UseGuards(AuthGuard) @Roles('client')
  duplicate(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) { return this.s.duplicate(id, u.id); }
  @Post(':id/reopen') @UseGuards(AuthGuard) @Roles('client')
  reopen(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) { return this.s.reopen(id, u.id); }
  @Post(':id/close') @UseGuards(AuthGuard) @Roles('client')
  close(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) { return this.s.close(id, u.id); }
}

@Module({ providers: [JobsService], controllers: [JobsController] })
export class JobsModule {}
