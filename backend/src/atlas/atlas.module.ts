import { Controller, ForbiddenException, Get, Inject, Injectable, Module, NotFoundException, Param, ParseUUIDPipe, Query, UseGuards } from '@nestjs/common';
import { Pool } from 'pg';
import { PG } from '../db';
import { AuthGuard, AuthUser, CurrentUser, Roles } from '../auth';

const clamp = (v: unknown, def: number, max: number) => Math.min(Math.max(Number(v) || def, 1), max);
const num = (v: unknown) => Number(v ?? 0);
const round1 = (v: unknown) => Math.round(Number(v ?? 0) * 10) / 10;
const pct = (a: number, b: number) => (b ? round1((a * 100) / b) : 0);
const AGE_BANDS = `count(*) FILTER (WHERE age < interval '1 day')::int AS a, count(*) FILTER (WHERE age >= interval '1 day' AND age < interval '3 days')::int AS b,
  count(*) FILTER (WHERE age >= interval '3 days' AND age < interval '7 days')::int AS c, count(*) FILTER (WHERE age >= interval '7 days' AND age < interval '30 days')::int AS d,
  count(*) FILTER (WHERE age >= interval '30 days')::int AS e`;
const ageItems = (r: Record<string, number>) => [
  { band: 'under_1d', total: r.a }, { band: '1d_3d', total: r.b }, { band: '3d_7d', total: r.c }, { band: '7d_30d', total: r.d }, { band: 'over_30d', total: r.e },
];

/** Đợt 17 — bản đồ thị trường theo thời gian, cung cầu, hành trình cá nhân. Toàn bộ chỉ đọc, không đổi schema, không ghi sổ cái. */

@Injectable()
export class AtlasPublicService {
  constructor(@Inject(PG) private db: Pool) {}

  /** Việc đang mở theo tuổi, luôn đủ 5 dải. */
  async jobAges() {
    const r = (await this.db.query(`SELECT ${AGE_BANDS} FROM (SELECT now() - created_at AS age FROM jobs WHERE status='open') t`)).rows[0];
    return { items: ageItems(r) };
  }

  /** Báo giá theo mức giá chào, luôn đủ 4 dải. */
  async bidBands() {
    const r = (await this.db.query(
      `SELECT count(*) FILTER (WHERE bid_amount < 5000000)::int AS a, count(*) FILTER (WHERE bid_amount >= 5000000 AND bid_amount < 20000000)::int AS b,
              count(*) FILTER (WHERE bid_amount >= 20000000 AND bid_amount < 50000000)::int AS c, count(*) FILTER (WHERE bid_amount >= 50000000)::int AS d FROM proposals`)).rows[0];
    return { items: [{ band: 'under_5m', total: r.a }, { band: '5m_20m', total: r.b }, { band: '20m_50m', total: r.c }, { band: 'over_50m', total: r.d }] };
  }

  private async monthly(table: 'jobs' | 'contracts', months: number, extra = '') {
    const n = clamp(months, 12, 36);
    const { rows } = await this.db.query(
      `SELECT to_char(date_trunc('month', created_at), 'YYYY-MM') AS month, count(*)::int AS total FROM ${table}
       WHERE ${extra}created_at >= date_trunc('month', now()) - make_interval(months => $1::int - 1) GROUP BY 1 ORDER BY 1`, [n]);
    return { months: n, items: rows };
  }
  jobsMonthly(m = 12) { return this.monthly('jobs', m, `status <> 'draft' AND `); }
  contractsMonthly(m = 12) { return this.monthly('contracts', m); }

  async signupsMonthly(months = 12) {
    const n = clamp(months, 12, 36);
    const { rows } = await this.db.query(
      `SELECT to_char(date_trunc('month', created_at), 'YYYY-MM') AS month, count(*) FILTER (WHERE role='client')::int AS clients, count(*) FILTER (WHERE role='freelancer')::int AS freelancers
       FROM users WHERE role <> 'admin' AND created_at >= date_trunc('month', now()) - make_interval(months => $1::int - 1) GROUP BY 1 ORDER BY 1`, [n]);
    return { months: n, items: rows };
  }

  /** Cung cầu theo kỹ năng: số việc đang mở so với số freelancer có kỹ năng đó. */
  async supplyDemand() {
    const { rows } = await this.db.query(
      `SELECT s.name::text AS name, (SELECT count(*)::int FROM job_skills js JOIN jobs j ON j.id=js.job_id WHERE js.skill_id=s.id AND j.status='open') AS open_jobs,
              (SELECT count(*)::int FROM freelancer_skills fs JOIN users u ON u.id=fs.freelancer_id WHERE fs.skill_id=s.id AND u.is_active AND u.anonymized_at IS NULL) AS freelancers
       FROM skills s ORDER BY open_jobs DESC, freelancers DESC, s.name LIMIT 15`);
    return { items: rows.map((r) => ({ ...r, ratio: r.freelancers ? round1(r.open_jobs / r.freelancers) : null })) };
  }

  async freelancersByCountry() {
    const { rows } = await this.db.query(
      `SELECT u.country_code::text AS country, count(*)::int AS total FROM users u JOIN freelancer_profiles p ON p.user_id=u.id WHERE u.is_active AND u.anonymized_at IS NULL GROUP BY u.country_code ORDER BY total DESC, u.country_code LIMIT 15`);
    return { items: rows };
  }

  async skillDemand(name: string) {
    const s = (await this.db.query(`SELECT id, name::text AS name FROM skills WHERE name=$1`, [name])).rows[0];
    if (!s) throw new NotFoundException('Không tìm thấy kỹ năng');
    const r = (await this.db.query(
      `SELECT count(*) FILTER (WHERE j.status='open')::int AS open_jobs, count(*) FILTER (WHERE j.created_at >= now() - interval '30 days')::int AS last30,
              avg((j.budget_min + j.budget_max) / 2.0) FILTER (WHERE j.budget_min IS NOT NULL AND j.budget_max IS NOT NULL) AS avg_budget
       FROM job_skills js JOIN jobs j ON j.id=js.job_id WHERE js.skill_id=$1 AND j.status <> 'draft'`, [s.id])).rows[0];
    return { skill: s.name, openJobs: r.open_jobs, last30Days: r.last30, avgBudget: r.avg_budget == null ? null : Math.round(num(r.avg_budget)) };
  }

  /** Hợp đồng freelancer hoàn thành theo tháng (12 tháng). */
  async freelancerActivity(id: string) {
    const u = (await this.db.query(`SELECT id FROM users WHERE id=$1 AND role='freelancer' AND is_active AND anonymized_at IS NULL`, [id])).rows[0];
    if (!u) throw new NotFoundException('Không tìm thấy freelancer');
    const { rows } = await this.db.query(
      `SELECT to_char(date_trunc('month', created_at), 'YYYY-MM') AS month, count(*)::int AS started, count(*) FILTER (WHERE status='completed')::int AS completed FROM contracts
       WHERE freelancer_id=$1 AND created_at >= date_trunc('month', now()) - interval '11 months' GROUP BY 1 ORDER BY 1`, [id]);
    return { items: rows };
  }

  async clientJobsSummary(id: string) {
    const u = (await this.db.query(`SELECT id FROM users WHERE id=$1 AND role='client' AND is_active AND anonymized_at IS NULL`, [id])).rows[0];
    if (!u) throw new NotFoundException('Không tìm thấy khách hàng');
    const { rows } = await this.db.query(`SELECT status::text AS status, count(*)::int AS total FROM jobs WHERE client_id=$1 AND status <> 'draft' GROUP BY status ORDER BY status`, [id]);
    return { total: rows.reduce((a, r) => a + r.total, 0), items: rows };
  }
}

@Injectable()
export class AtlasMeService {
  constructor(@Inject(PG) private db: Pool) {}
  private fl(u: AuthUser) { if (u.role !== 'freelancer') throw new ForbiddenException(); }
  private cl(u: AuthUser) { if (u.role !== 'client') throw new ForbiddenException(); }
  private any(u: AuthUser) { if (u.role !== 'client' && u.role !== 'freelancer') throw new ForbiddenException(); }
  private side(u: AuthUser) { return u.role === 'client' ? 'client_id' : 'freelancer_id'; }

  // ----- Cả hai vai trò -----
  /** Hợp đồng đang chạy của tôi theo tuổi, luôn đủ 5 dải. */
  async contractAges(u: AuthUser) {
    this.any(u);
    const r = (await this.db.query(`SELECT ${AGE_BANDS} FROM (SELECT now() - created_at AS age FROM contracts WHERE ${this.side(u)}=$1 AND status='active') t`, [u.id])).rows[0];
    return { items: ageItems(r) };
  }

  async messagesDaily(u: AuthUser, days = 14) {
    this.any(u);
    const n = clamp(days, 14, 90);
    const { rows } = await this.db.query(
      `SELECT to_char(m.created_at::date, 'YYYY-MM-DD') AS day, count(*)::int AS sent FROM messages m WHERE m.sender_id=$1 AND m.created_at >= now() - make_interval(days => $2::int) GROUP BY 1 ORDER BY 1`, [u.id, n]);
    return { days: n, items: rows };
  }

  async upcomingMilestones(u: AuthUser, days = 30) {
    this.any(u);
    const n = clamp(days, 30, 180);
    const { rows } = await this.db.query(
      `SELECT m.id AS milestone_id, c.id AS contract_id, m.title, m.due_date, m.status::text AS status, m.amount::bigint AS amount FROM milestones m JOIN contracts c ON c.id=m.contract_id
       WHERE c.${this.side(u)}=$1 AND c.status='active' AND m.status IN ('pending','funded','submitted') AND m.due_date BETWEEN current_date AND current_date + $2::int ORDER BY m.due_date, m.id LIMIT 100`, [u.id, n]);
    return { days: n, items: rows.map((r) => ({ ...r, amount: num(r.amount) })) };
  }

  /** Tiền các giai đoạn chưa kết thúc theo tháng đến hạn (6 tháng tới). */
  async milestoneAmountsByMonth(u: AuthUser) {
    this.any(u);
    const { rows } = await this.db.query(
      `SELECT to_char(date_trunc('month', m.due_date), 'YYYY-MM') AS month, count(*)::int AS milestones, sum(m.amount)::bigint AS amount FROM milestones m JOIN contracts c ON c.id=m.contract_id
       WHERE c.${this.side(u)}=$1 AND c.status='active' AND m.status IN ('pending','funded','submitted') AND m.due_date >= date_trunc('month', current_date) AND m.due_date < date_trunc('month', current_date) + interval '6 months'
       GROUP BY 1 ORDER BY 1`, [u.id]);
    return { items: rows.map((r) => ({ ...r, amount: num(r.amount) })) };
  }

  async reviewsGiven(u: AuthUser) {
    this.any(u);
    const r = (await this.db.query(`SELECT count(*)::int AS total, avg(rating) AS avg, count(*) FILTER (WHERE rating <= 2)::int AS low FROM reviews WHERE author_id=$1`, [u.id])).rows[0];
    return { total: r.total, avg: r.total ? round1(r.avg) : null, low: r.low };
  }

  async recentReviews(u: AuthUser) {
    this.any(u);
    const { rows } = await this.db.query(`SELECT id, contract_id, rating, comment, created_at FROM reviews WHERE target_id=$1 ORDER BY created_at DESC, id LIMIT 5`, [u.id]);
    return { items: rows };
  }

  async disputeHistory(u: AuthUser) {
    this.any(u);
    const { rows } = await this.db.query(
      `SELECT d.status::text AS status, count(*)::int AS total FROM disputes d JOIN milestones m ON m.id=d.milestone_id JOIN contracts c ON c.id=m.contract_id WHERE c.client_id=$1 OR c.freelancer_id=$1 GROUP BY d.status ORDER BY d.status`, [u.id]);
    return { total: rows.reduce((a, r) => a + r.total, 0), items: rows };
  }

  async savedRecent(u: AuthUser, days = 30) {
    const n = clamp(days, 30, 365);
    const { rows } = await this.db.query(`SELECT kind, count(*)::int AS total FROM saved_items WHERE user_id=$1 AND created_at >= now() - make_interval(days => $2::int) GROUP BY kind ORDER BY kind`, [u.id, n]);
    return { days: n, items: rows };
  }

  async oldestUnread(u: AuthUser) {
    const { rows } = await this.db.query(`SELECT id, type, title, link, created_at FROM notifications WHERE user_id=$1 AND read_at IS NULL ORDER BY created_at, id LIMIT 5`, [u.id]);
    return { items: rows };
  }

  async auditRecent(u: AuthUser) {
    const { rows } = await this.db.query(`SELECT id, action, entity, entity_id, created_at FROM audit_log WHERE actor_id=$1 ORDER BY id DESC LIMIT 20`, [u.id]);
    return { items: rows };
  }

  async longestContracts(u: AuthUser) {
    this.any(u);
    const { rows } = await this.db.query(
      `SELECT c.id AS contract_id, j.title, c.created_at, (current_date - c.created_at::date)::int AS days FROM contracts c JOIN jobs j ON j.id=c.job_id
       WHERE c.${this.side(u)}=$1 AND c.status='active' ORDER BY c.created_at, c.id LIMIT 5`, [u.id]);
    return { items: rows };
  }

  // ----- Freelancer -----
  /** Báo giá còn "đã gửi" quá `days` ngày chưa có phản hồi. */
  async staleProposals(u: AuthUser, days = 7) {
    this.fl(u);
    const n = clamp(days, 7, 90);
    const { rows } = await this.db.query(
      `SELECT p.id AS proposal_id, j.id AS job_id, j.title, p.created_at, (current_date - p.created_at::date)::int AS days FROM proposals p JOIN jobs j ON j.id=p.job_id
       WHERE p.freelancer_id=$1 AND p.status='submitted' AND j.status='open' AND p.created_at < now() - make_interval(days => $2::int) ORDER BY p.created_at, p.id LIMIT 50`, [u.id, n]);
    return { days: n, items: rows };
  }

  async bidsMonthly(u: AuthUser, months = 6) {
    this.fl(u);
    const n = clamp(months, 6, 24);
    const { rows } = await this.db.query(
      `SELECT to_char(date_trunc('month', created_at), 'YYYY-MM') AS month, count(*)::int AS total, avg(bid_amount)::bigint AS avg_bid FROM proposals
       WHERE freelancer_id=$1 AND created_at >= date_trunc('month', now()) - make_interval(months => $2::int - 1) GROUP BY 1 ORDER BY 1`, [u.id, n]);
    return { months: n, items: rows.map((r) => ({ ...r, avg_bid: num(r.avg_bid) })) };
  }

  /** Việc đang mở theo từng kỹ năng của tôi. */
  async openJobsBySkill(u: AuthUser) {
    this.fl(u);
    const { rows } = await this.db.query(
      `SELECT s.name::text AS skill, count(DISTINCT j.id)::int AS open_jobs FROM freelancer_skills fs JOIN skills s ON s.id=fs.skill_id
       LEFT JOIN job_skills js ON js.skill_id=s.id LEFT JOIN jobs j ON j.id=js.job_id AND j.status='open' WHERE fs.freelancer_id=$1 GROUP BY s.name ORDER BY open_jobs DESC, s.name`, [u.id]);
    return { items: rows };
  }

  async earningsByQuarter(u: AuthUser) {
    this.fl(u);
    const { rows } = await this.db.query(
      `SELECT to_char(date_trunc('quarter', created_at), 'YYYY"-Q"Q') AS quarter, sum(amount)::bigint AS net FROM ledger_entries
       WHERE user_id=$1 AND account='freelancer' AND created_at >= date_trunc('quarter', now()) - interval '9 months' GROUP BY 1 ORDER BY 1`, [u.id]);
    return { items: rows.map((r) => ({ ...r, net: num(r.net) })) };
  }

  /** Vị trí giá giờ của tôi so với freelancer có cùng kỹ năng (phần trăm freelancer có giá thấp hơn). */
  async ratePosition(u: AuthUser) {
    this.fl(u);
    const me = (await this.db.query(`SELECT hourly_rate FROM freelancer_profiles WHERE user_id=$1`, [u.id])).rows[0];
    if (!me || me.hourly_rate == null) return { rate: null, peers: 0, percentile: null };
    const r = (await this.db.query(
      `SELECT count(*)::int AS peers, count(*) FILTER (WHERE p.hourly_rate < $2)::int AS lower FROM freelancer_profiles p JOIN users x ON x.id=p.user_id
       WHERE p.user_id <> $1 AND p.hourly_rate IS NOT NULL AND x.is_active AND x.anonymized_at IS NULL
         AND EXISTS (SELECT 1 FROM freelancer_skills a JOIN freelancer_skills b ON b.skill_id=a.skill_id AND b.freelancer_id=p.user_id WHERE a.freelancer_id=$1)`, [u.id, me.hourly_rate])).rows[0];
    return { rate: num(me.hourly_rate), peers: r.peers, percentile: r.peers ? pct(r.lower, r.peers) : null };
  }

  // ----- Khách hàng -----
  async jobAgesMine(u: AuthUser) {
    this.cl(u);
    const r = (await this.db.query(`SELECT ${AGE_BANDS} FROM (SELECT now() - created_at AS age FROM jobs WHERE client_id=$1 AND status='open') t`, [u.id])).rows[0];
    return { items: ageItems(r) };
  }

  /** Báo giá trên việc của tôi chưa được xử lý quá `days` ngày. */
  async unreviewedProposals(u: AuthUser, days = 3) {
    this.cl(u);
    const n = clamp(days, 3, 60);
    const { rows } = await this.db.query(
      `SELECT j.id AS job_id, j.title, count(*)::int AS waiting, min(p.created_at) AS oldest FROM proposals p JOIN jobs j ON j.id=p.job_id
       WHERE j.client_id=$1 AND j.status='open' AND p.status='submitted' AND p.created_at < now() - make_interval(days => $2::int) GROUP BY j.id, j.title ORDER BY waiting DESC, oldest, j.id LIMIT 50`, [u.id, n]);
    return { days: n, items: rows };
  }

  async spendingByQuarter(u: AuthUser) {
    this.cl(u);
    const { rows } = await this.db.query(
      `SELECT to_char(date_trunc('quarter', created_at), 'YYYY"-Q"Q') AS quarter, (-sum(amount))::bigint AS funded FROM ledger_entries
       WHERE user_id=$1 AND account='client' AND created_at >= date_trunc('quarter', now()) - interval '9 months' GROUP BY 1 ORDER BY 1`, [u.id]);
    return { items: rows.map((r) => ({ ...r, funded: num(r.funded) })) };
  }

  async milestoneProfile(u: AuthUser) {
    this.cl(u);
    const r = (await this.db.query(
      `SELECT count(DISTINCT c.id)::int AS contracts, count(m.id)::int AS milestones, avg(m.amount) AS avg_amount FROM contracts c JOIN milestones m ON m.contract_id=c.id WHERE c.client_id=$1`, [u.id])).rows[0];
    return { contracts: r.contracts, milestones: r.milestones, avgPerContract: r.contracts ? round1(r.milestones / r.contracts) : 0, avgAmount: Math.round(num(r.avg_amount)) };
  }

  /** Việc của tôi → có báo giá → có hợp đồng. */
  async jobConversion(u: AuthUser) {
    this.cl(u);
    const r = (await this.db.query(
      `SELECT count(*)::int AS jobs, count(*) FILTER (WHERE EXISTS (SELECT 1 FROM proposals p WHERE p.job_id=j.id))::int AS with_proposals,
              count(*) FILTER (WHERE EXISTS (SELECT 1 FROM contracts c WHERE c.job_id=j.id))::int AS with_contract FROM jobs j WHERE j.client_id=$1 AND j.status <> 'draft'`, [u.id])).rows[0];
    return { jobs: r.jobs, withProposals: r.with_proposals, withContract: r.with_contract, proposalRate: pct(r.with_proposals, r.jobs), hireRate: pct(r.with_contract, r.jobs) };
  }
}

@Injectable()
export class AtlasAdminService {
  constructor(@Inject(PG) private db: Pool) {}

  async signupsByRole(months = 6) {
    const n = clamp(months, 6, 24);
    const { rows } = await this.db.query(
      `SELECT to_char(date_trunc('month', created_at), 'YYYY-MM') AS month, role::text AS role, count(*)::int AS total FROM users WHERE created_at >= date_trunc('month', now()) - make_interval(months => $1::int - 1) GROUP BY 1, 2 ORDER BY 1, 2`, [n]);
    return { months: n, items: rows };
  }

  async jobsByAge() {
    const r = (await this.db.query(`SELECT ${AGE_BANDS} FROM (SELECT now() - created_at AS age FROM jobs WHERE status='open') t`)).rows[0];
    return { items: ageItems(r) };
  }

  async disputeOutcomes() {
    const { rows } = await this.db.query(`SELECT status::text AS status, count(*)::int AS total FROM disputes WHERE status::text LIKE 'resolved%' GROUP BY status ORDER BY status`);
    return { total: rows.reduce((a, r) => a + r.total, 0), items: rows };
  }

  async contractValueBands() {
    const r = (await this.db.query(
      `SELECT count(*) FILTER (WHERE v < 5000000)::int AS a, count(*) FILTER (WHERE v >= 5000000 AND v < 20000000)::int AS b, count(*) FILTER (WHERE v >= 20000000 AND v < 50000000)::int AS c, count(*) FILTER (WHERE v >= 50000000)::int AS d
       FROM (SELECT (SELECT sum(amount) FROM milestones m WHERE m.contract_id=c.id) AS v FROM contracts c) t`)).rows[0];
    return { items: [{ band: 'under_5m', total: r.a }, { band: '5m_20m', total: r.b }, { band: '20m_50m', total: r.c }, { band: 'over_50m', total: r.d }] };
  }

  /** Freelancer không gửi báo giá nào trong `days` ngày. */
  async dormantFreelancers(days = 60) {
    const n = clamp(days, 60, 365);
    const { rows } = await this.db.query(
      `SELECT u.id, u.full_name, u.created_at FROM users u WHERE u.role='freelancer' AND u.is_active AND u.anonymized_at IS NULL AND u.created_at < now() - make_interval(days => $1::int)
         AND NOT EXISTS (SELECT 1 FROM proposals p WHERE p.freelancer_id=u.id AND p.created_at >= now() - make_interval(days => $1::int)) ORDER BY u.created_at, u.id LIMIT 50`, [n]);
    return { days: n, items: rows };
  }

  async unreadBacklog() {
    const { rows } = await this.db.query(`SELECT type, count(*)::int AS total FROM notifications WHERE read_at IS NULL GROUP BY type ORDER BY total DESC, type LIMIT 10`);
    return { items: rows };
  }

  async busiestThreads(limit = 10) {
    const { rows } = await this.db.query(
      `SELECT c.id AS contract_id, j.title, count(*)::int AS messages FROM messages m JOIN contracts c ON c.id=m.contract_id JOIN jobs j ON j.id=c.job_id GROUP BY c.id, j.title ORDER BY messages DESC, c.id LIMIT $1`, [clamp(limit, 10, 50)]);
    return { items: rows };
  }

  async kycByCountry() {
    const { rows } = await this.db.query(
      `SELECT country_code::text AS country, count(*)::int AS total, count(*) FILTER (WHERE kyc_status='verified')::int AS verified FROM users WHERE is_active AND anonymized_at IS NULL AND role <> 'admin' GROUP BY country_code ORDER BY total DESC, country_code LIMIT 15`);
    return { items: rows.map((r) => ({ ...r, percent: pct(r.verified, r.total) })) };
  }
}

@Controller()
export class AtlasPublicController {
  constructor(private s: AtlasPublicService) {}
  @Get('market/job-ages') ages() { return this.s.jobAges(); }
  @Get('market/bid-bands') bids() { return this.s.bidBands(); }
  @Get('market/jobs-monthly') jobs(@Query('months') m?: string) { return this.s.jobsMonthly(Number(m)); }
  @Get('market/contracts-monthly') contracts(@Query('months') m?: string) { return this.s.contractsMonthly(Number(m)); }
  @Get('market/signups-monthly') signups(@Query('months') m?: string) { return this.s.signupsMonthly(Number(m)); }
  @Get('market/supply-demand') supply() { return this.s.supplyDemand(); }
  @Get('market/freelancers-by-country') fbc() { return this.s.freelancersByCountry(); }
  @Get('skills/:name/demand') demand(@Param('name') n: string) { return this.s.skillDemand(n); }
  @Get('freelancers/:id/activity') activity(@Param('id', ParseUUIDPipe) id: string) { return this.s.freelancerActivity(id); }
  @Get('clients/:id/jobs-summary') cjs(@Param('id', ParseUUIDPipe) id: string) { return this.s.clientJobsSummary(id); }
}

@Controller()
@UseGuards(AuthGuard)
export class AtlasMeController {
  constructor(private s: AtlasMeService) {}
  @Get('me/contracts/ages') cages(@CurrentUser() u: AuthUser) { return this.s.contractAges(u); }
  @Get('me/messages/daily') daily(@CurrentUser() u: AuthUser, @Query('days') d?: string) { return this.s.messagesDaily(u, Number(d)); }
  @Get('me/milestones/upcoming') upcoming(@CurrentUser() u: AuthUser, @Query('days') d?: string) { return this.s.upcomingMilestones(u, Number(d)); }
  @Get('me/milestones/amounts-by-month') mam(@CurrentUser() u: AuthUser) { return this.s.milestoneAmountsByMonth(u); }
  @Get('me/reviews/given-summary') given(@CurrentUser() u: AuthUser) { return this.s.reviewsGiven(u); }
  @Get('me/reviews/recent') recent(@CurrentUser() u: AuthUser) { return this.s.recentReviews(u); }
  @Get('me/disputes/history') dh(@CurrentUser() u: AuthUser) { return this.s.disputeHistory(u); }
  @Get('me/saved/recent') saved(@CurrentUser() u: AuthUser, @Query('days') d?: string) { return this.s.savedRecent(u, Number(d)); }
  @Get('me/notifications/oldest-unread') oldest(@CurrentUser() u: AuthUser) { return this.s.oldestUnread(u); }
  @Get('me/audit/recent') audit(@CurrentUser() u: AuthUser) { return this.s.auditRecent(u); }
  @Get('me/contracts/longest') longest(@CurrentUser() u: AuthUser) { return this.s.longestContracts(u); }
  @Get('me/proposals/stale') stale(@CurrentUser() u: AuthUser, @Query('days') d?: string) { return this.s.staleProposals(u, Number(d)); }
  @Get('me/proposals/bids-monthly') bm(@CurrentUser() u: AuthUser, @Query('months') m?: string) { return this.s.bidsMonthly(u, Number(m)); }
  @Get('me/jobs/open-by-skill') obs(@CurrentUser() u: AuthUser) { return this.s.openJobsBySkill(u); }
  @Get('me/earnings/by-quarter') ebq(@CurrentUser() u: AuthUser) { return this.s.earningsByQuarter(u); }
  @Get('me/rate/position') rate(@CurrentUser() u: AuthUser) { return this.s.ratePosition(u); }
  @Get('me/jobs/ages') jages(@CurrentUser() u: AuthUser) { return this.s.jobAgesMine(u); }
  @Get('me/proposals/unreviewed') unrev(@CurrentUser() u: AuthUser, @Query('days') d?: string) { return this.s.unreviewedProposals(u, Number(d)); }
  @Get('me/spending/by-quarter') sbq(@CurrentUser() u: AuthUser) { return this.s.spendingByQuarter(u); }
  @Get('me/contracts/milestone-profile') mp(@CurrentUser() u: AuthUser) { return this.s.milestoneProfile(u); }
  @Get('me/jobs/conversion') conv(@CurrentUser() u: AuthUser) { return this.s.jobConversion(u); }
}

@Controller('admin')
@UseGuards(AuthGuard)
@Roles('admin')
export class AtlasAdminController {
  constructor(private s: AtlasAdminService) {}
  @Get('signups/by-role') sbr(@Query('months') m?: string) { return this.s.signupsByRole(Number(m)); }
  @Get('jobs/by-age') jba() { return this.s.jobsByAge(); }
  @Get('disputes/outcomes') outcomes() { return this.s.disputeOutcomes(); }
  @Get('contracts/value-bands') bands() { return this.s.contractValueBands(); }
  @Get('dormant-freelancers') dormant(@Query('days') d?: string) { return this.s.dormantFreelancers(Number(d)); }
  @Get('notifications/unread-backlog') backlog() { return this.s.unreadBacklog(); }
  @Get('messages/busiest') busiest(@Query('limit') l?: string) { return this.s.busiestThreads(Number(l)); }
  @Get('kyc/by-country') kbc() { return this.s.kycByCountry(); }
}

@Module({
  providers: [AtlasPublicService, AtlasMeService, AtlasAdminService],
  controllers: [AtlasPublicController, AtlasMeController, AtlasAdminController],
})
export class AtlasModule {}
