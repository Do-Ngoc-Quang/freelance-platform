import { BadRequestException, Controller, Get, Inject, Injectable, Module, NotFoundException, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { Pool } from 'pg';
import { PG } from '../db';

const clamp = (v: unknown, def: number, max: number) => Math.min(Math.max(Number(v) || def, 1), max);

/** Khám phá công khai (chỉ đọc): kỹ năng, tổng quan thị trường, freelancer nổi bật, việc/freelancer tương tự. */
@Injectable()
export class DiscoverService {
  constructor(@Inject(PG) private db: Pool) {}

  /** Danh sách kỹ năng kèm số việc đang mở và số freelancer; `q` khớp theo chuỗi con (không phân biệt hoa thường, không dùng ký tự đại diện). */
  async skills(q?: string, limit = 20) {
    const { rows } = await this.db.query(
      `SELECT s.name::text AS name,
              (SELECT count(*)::int FROM job_skills js JOIN jobs j ON j.id=js.job_id WHERE js.skill_id=s.id AND j.status='open') AS open_jobs,
              (SELECT count(*)::int FROM freelancer_skills fs JOIN users u ON u.id=fs.freelancer_id
                WHERE fs.skill_id=s.id AND u.is_active AND u.anonymized_at IS NULL) AS freelancers
       FROM skills s
       WHERE $1::text IS NULL OR strpos(lower(s.name::text), lower($1)) > 0
       ORDER BY (SELECT count(*) FROM job_skills js JOIN jobs j ON j.id=js.job_id WHERE js.skill_id=s.id AND j.status='open') DESC,
                (SELECT count(*) FROM freelancer_skills fs WHERE fs.skill_id=s.id) DESC, s.name
       LIMIT $2`, [q?.trim() || null, clamp(limit, 20, 100)]);
    return { items: rows };
  }

  /** Số liệu thị trường công khai, không chứa dữ liệu cá nhân. */
  async overview() {
    const one = async (sql: string) => (await this.db.query(sql)).rows[0];
    const j = await one(`SELECT count(*)::int AS open_jobs,
        count(*) FILTER (WHERE created_at > now() - interval '7 days')::int AS new_jobs_7d,
        COALESCE(round(avg(budget_max) FILTER (WHERE budget_max IS NOT NULL)),0)::bigint AS avg_budget_max
      FROM jobs WHERE status='open'`);
    const f = await one(`SELECT count(*)::int AS n FROM freelancer_profiles p JOIN users u ON u.id=p.user_id
      WHERE u.is_active AND u.anonymized_at IS NULL AND u.processing_restricted_at IS NULL AND p.availability='available'`);
    const top = await this.skills(undefined, 5);
    return { openJobs: j.open_jobs, newJobs7d: j.new_jobs_7d, avgBudgetMax: Number(j.avg_budget_max),
      availableFreelancers: f.n, topSkills: top.items.map((s) => ({ name: s.name, openJobs: s.open_jobs })) };
  }

  /** Freelancer được đánh giá cao nhất (cần ít nhất một đánh giá), có thể lọc theo kỹ năng. */
  async topFreelancers(limit = 10, skill?: string) {
    const { rows } = await this.db.query(
      `SELECT u.id, u.full_name, p.headline, p.hourly_rate, p.currency, p.rating_avg, p.rating_count,
              COALESCE((SELECT array_agg(s.name::text ORDER BY s.name) FROM freelancer_skills fs JOIN skills s ON s.id=fs.skill_id WHERE fs.freelancer_id=u.id), '{}') AS skills
       FROM users u JOIN freelancer_profiles p ON p.user_id=u.id
       WHERE u.is_active AND u.anonymized_at IS NULL AND u.processing_restricted_at IS NULL AND p.rating_count > 0
         AND ($2::text IS NULL OR EXISTS (SELECT 1 FROM freelancer_skills fs JOIN skills s ON s.id=fs.skill_id WHERE fs.freelancer_id=u.id AND s.name=$2))
       ORDER BY p.rating_avg DESC, p.rating_count DESC, u.id LIMIT $1`, [clamp(limit, 10, 50), skill || null]);
    return { items: rows };
  }

  /** Việc đang mở có chung kỹ năng (nhiều trùng trước, rồi mới nhất), tối đa 5. */
  async similarJobs(id: string) {
    const j = await this.db.query('SELECT 1 FROM jobs WHERE id=$1', [id]);
    if (!j.rowCount) throw new NotFoundException();
    const { rows } = await this.db.query(
      `SELECT o.id, o.title, o.budget_min, o.budget_max, o.currency, o.created_at,
              (SELECT count(*)::int FROM job_skills a JOIN job_skills b ON b.skill_id=a.skill_id AND b.job_id=o.id WHERE a.job_id=$1) AS shared_skills
       FROM jobs o
       WHERE o.id <> $1 AND o.status='open'
         AND EXISTS (SELECT 1 FROM job_skills a JOIN job_skills b ON b.skill_id=a.skill_id AND b.job_id=o.id WHERE a.job_id=$1)
       ORDER BY shared_skills DESC, o.created_at DESC, o.id LIMIT 5`, [id]);
    return { items: rows };
  }

  /** Freelancer có chung kỹ năng, tối đa 5, loại chính họ. */
  async similarFreelancers(id: string) {
    const f = await this.db.query('SELECT 1 FROM freelancer_profiles WHERE user_id=$1', [id]);
    if (!f.rowCount) throw new NotFoundException();
    const { rows } = await this.db.query(
      `SELECT u.id, u.full_name, p.headline, p.rating_avg, p.rating_count,
              (SELECT count(*)::int FROM freelancer_skills a JOIN freelancer_skills b ON b.skill_id=a.skill_id AND b.freelancer_id=u.id WHERE a.freelancer_id=$1) AS shared_skills
       FROM users u JOIN freelancer_profiles p ON p.user_id=u.id
       WHERE u.id <> $1 AND u.is_active AND u.anonymized_at IS NULL AND u.processing_restricted_at IS NULL
         AND EXISTS (SELECT 1 FROM freelancer_skills a JOIN freelancer_skills b ON b.skill_id=a.skill_id AND b.freelancer_id=u.id WHERE a.freelancer_id=$1)
       ORDER BY shared_skills DESC, p.rating_avg DESC, u.id LIMIT 5`, [id]);
    return { items: rows };
  }
}

@Controller()
export class DiscoverController {
  constructor(private s: DiscoverService) {}
  @Get('skills') skills(@Query('q') q?: string, @Query('limit') limit?: string) {
    if (q && q.length > 50) throw new BadRequestException('q quá dài');
    return this.s.skills(q, Number(limit) || 20);
  }
  @Get('market/overview') overview() { return this.s.overview(); }
  @Get('market/top-freelancers') top(@Query('limit') limit?: string, @Query('skill') skill?: string) { return this.s.topFreelancers(Number(limit) || 10, skill); }
  @Get('jobs/:id/similar') similarJobs(@Param('id', ParseUUIDPipe) id: string) { return this.s.similarJobs(id); }
  @Get('freelancers/:id/similar') similarFreelancers(@Param('id', ParseUUIDPipe) id: string) { return this.s.similarFreelancers(id); }
}

@Module({ providers: [DiscoverService], controllers: [DiscoverController] })
export class DiscoverModule {}
