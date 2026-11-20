import { Controller, ForbiddenException, Get, Inject, Injectable, Module, NotFoundException, Param, ParseUUIDPipe, Query, UseGuards } from '@nestjs/common';
import { Pool } from 'pg';
import { PG } from '../db';
import { AuthGuard, AuthUser, CurrentUser, Roles } from '../auth';

const clamp = (v: unknown, def: number, max: number) => Math.min(Math.max(Number(v) || def, 1), max);
const num = (v: unknown) => Number(v ?? 0);
const round1 = (v: unknown) => Math.round(Number(v ?? 0) * 10) / 10;
const pct = (a: number, b: number) => (b ? round1((a * 100) / b) : 0);
/** Dải giá luôn đủ 4 mục. */
const MONEY_BANDS = (col: string) => `count(*) FILTER (WHERE ${col} < 5000000)::int AS a, count(*) FILTER (WHERE ${col} >= 5000000 AND ${col} < 20000000)::int AS b,
  count(*) FILTER (WHERE ${col} >= 20000000 AND ${col} < 50000000)::int AS c, count(*) FILTER (WHERE ${col} >= 50000000)::int AS d`;
const moneyItems = (r: Record<string, number>) => [{ band: 'under_5m', total: r.a }, { band: '5m_20m', total: r.b }, { band: '20m_50m', total: r.c }, { band: 'over_50m', total: r.d }];
/** Điền đủ các khoá còn thiếu với 0. */
const fill = (keys: string[], rows: { key: string; total: number }[]) => keys.map((k) => ({ key: k, total: rows.find((r) => r.key === k)?.total ?? 0 }));
const CONTRACT_STATUS = ['active', 'completed', 'cancelled', 'disputed'];
const MILESTONE_STATUS = ['pending', 'funded', 'submitted', 'approved', 'released', 'refunded', 'disputed'];
const PROPOSAL_STATUS = ['submitted', 'shortlisted', 'accepted', 'rejected', 'withdrawn'];
const WEEKDAYS = [0, 1, 2, 3, 4, 5, 6]; // 0 = Chủ nhật (dow của Postgres)
const HOURS = Array.from({ length: 24 }, (_, i) => i);
const byNum = (keys: number[], rows: { k: number; total: number }[], name: string) => keys.map((k) => ({ [name]: k, total: rows.find((r) => r.k === k)?.total ?? 0 }));

/** Đợt 18 — radar: phân bố trạng thái, nhịp hoạt động theo giờ/thứ, cấu trúc ngân sách, sức khỏe hệ thống. Toàn bộ chỉ đọc, không đổi schema, không ghi sổ cái. */

@Injectable()
export class RadarPublicService {
  constructor(@Inject(PG) private db: Pool) {}

  /** Số kỹ năng gắn với mỗi việc đã đăng, luôn đủ 4 dải. */
  async jobSkillCounts() {
    const r = (await this.db.query(
      `SELECT count(*) FILTER (WHERE n = 0)::int AS a, count(*) FILTER (WHERE n BETWEEN 1 AND 2)::int AS b, count(*) FILTER (WHERE n BETWEEN 3 AND 5)::int AS c, count(*) FILTER (WHERE n >= 6)::int AS d
       FROM (SELECT (SELECT count(*) FROM job_skills js WHERE js.job_id=j.id) AS n FROM jobs j WHERE j.status <> 'draft') t`)).rows[0];
    return { items: [{ band: 'none', total: r.a }, { band: '1_2', total: r.b }, { band: '3_5', total: r.c }, { band: '6_plus', total: r.d }] };
  }

  /** Số báo giá trên mỗi việc đang mở, luôn đủ 4 dải. */
  async proposalCounts() {
    const r = (await this.db.query(
      `SELECT count(*) FILTER (WHERE n = 0)::int AS a, count(*) FILTER (WHERE n BETWEEN 1 AND 4)::int AS b, count(*) FILTER (WHERE n BETWEEN 5 AND 9)::int AS c, count(*) FILTER (WHERE n >= 10)::int AS d
       FROM (SELECT (SELECT count(*) FROM proposals p WHERE p.job_id=j.id) AS n FROM jobs j WHERE j.status='open') t`)).rows[0];
    return { items: [{ band: 'none', total: r.a }, { band: '1_4', total: r.b }, { band: '5_9', total: r.c }, { band: '10_plus', total: r.d }] };
  }

  /** Giá theo giờ trung bình của freelancer mới theo tháng đăng ký. */
  async newRatesMonthly(months = 12) {
    const n = clamp(months, 12, 36);
    const { rows } = await this.db.query(
      `SELECT to_char(date_trunc('month', u.created_at), 'YYYY-MM') AS month, count(*)::int AS total, avg(p.hourly_rate) AS avg_rate
       FROM users u JOIN freelancer_profiles p ON p.user_id=u.id WHERE u.created_at >= date_trunc('month', now()) - make_interval(months => $1::int - 1) GROUP BY 1 ORDER BY 1`, [n]);
    return { months: n, items: rows.map((r) => ({ month: r.month, total: r.total, avgRate: r.avg_rate == null ? null : Math.round(num(r.avg_rate)) })) };
  }

  /** Độ rộng khoảng ngân sách của việc đã đăng: cố định, hẹp (≤2×), rộng (>2×), chưa nêu. Luôn đủ 4. */
  async budgetSpread() {
    const r = (await this.db.query(
      `SELECT count(*) FILTER (WHERE budget_min IS NOT NULL AND budget_max IS NOT NULL AND budget_min = budget_max)::int AS a,
              count(*) FILTER (WHERE budget_min IS NOT NULL AND budget_max IS NOT NULL AND budget_min < budget_max AND budget_max <= budget_min * 2)::int AS b,
              count(*) FILTER (WHERE budget_min IS NOT NULL AND budget_max IS NOT NULL AND budget_min < budget_max AND budget_max > budget_min * 2)::int AS c,
              count(*) FILTER (WHERE budget_min IS NULL OR budget_max IS NULL)::int AS d FROM jobs WHERE status <> 'draft'`)).rows[0];
    return { items: [{ band: 'fixed', total: r.a }, { band: 'narrow', total: r.b }, { band: 'wide', total: r.c }, { band: 'unstated', total: r.d }] };
  }

  /** Đăng ký mới theo thứ trong tuần (0 = Chủ nhật), luôn đủ 7. */
  async signupWeekdays() {
    const { rows } = await this.db.query(`SELECT extract(dow FROM created_at)::int AS k, count(*)::int AS total FROM users WHERE role <> 'admin' GROUP BY 1`);
    return { items: byNum(WEEKDAYS, rows, 'weekday') };
  }

  async contractStatus() {
    const { rows } = await this.db.query(`SELECT status::text AS key, count(*)::int AS total FROM contracts GROUP BY 1`);
    return { items: fill(CONTRACT_STATUS, rows).map((r) => ({ status: r.key, total: r.total })) };
  }

  async milestoneStatus() {
    const { rows } = await this.db.query(`SELECT status::text AS key, count(*)::int AS total FROM milestones GROUP BY 1`);
    return { items: fill(MILESTONE_STATUS, rows).map((r) => ({ status: r.key, total: r.total })) };
  }

  /** Tình trạng sẵn sàng của freelancer có kỹ năng này, luôn đủ 3 mục. */
  async skillAvailability(name: string) {
    const s = (await this.db.query(`SELECT id, name::text AS name FROM skills WHERE name=$1`, [name])).rows[0];
    if (!s) throw new NotFoundException('Không tìm thấy kỹ năng');
    const { rows } = await this.db.query(
      `SELECT p.availability AS key, count(*)::int AS total FROM freelancer_skills fs JOIN freelancer_profiles p ON p.user_id=fs.freelancer_id JOIN users u ON u.id=fs.freelancer_id
       WHERE fs.skill_id=$1 AND u.is_active AND u.anonymized_at IS NULL GROUP BY 1`, [s.id]);
    return { skill: s.name, items: fill(['available', 'busy', 'away'], rows).map((r) => ({ availability: r.key, total: r.total })) };
  }

  /** Đánh giá nhận được theo tháng (12 tháng) của một freelancer. */
  async ratingHistory(id: string) {
    const u = (await this.db.query(`SELECT role FROM users WHERE id=$1 AND is_active AND anonymized_at IS NULL`, [id])).rows[0];
    if (!u || u.role !== 'freelancer') throw new NotFoundException('Không tìm thấy freelancer');
    const { rows } = await this.db.query(
      `SELECT to_char(date_trunc('month', created_at), 'YYYY-MM') AS month, count(*)::int AS total, avg(rating) AS avg FROM reviews
       WHERE target_id=$1 AND created_at >= date_trunc('month', now()) - interval '11 months' GROUP BY 1 ORDER BY 1`, [id]);
    return { items: rows.map((r) => ({ month: r.month, total: r.total, avg: round1(r.avg) })) };
  }
}

@Injectable()
export class RadarMeService {
  constructor(@Inject(PG) private db: Pool) {}
  private fl(u: AuthUser) { if (u.role !== 'freelancer') throw new ForbiddenException(); }
  private cl(u: AuthUser) { if (u.role !== 'client') throw new ForbiddenException(); }
  private any(u: AuthUser) { if (u.role !== 'client' && u.role !== 'freelancer') throw new ForbiddenException(); }
  private side(u: AuthUser) { return u.role === 'client' ? 'client_id' : 'freelancer_id'; }

  // ----- Cả hai vai trò -----
  async contractStatusMix(u: AuthUser) {
    this.any(u);
    const { rows } = await this.db.query(`SELECT status::text AS key, count(*)::int AS total FROM contracts WHERE ${this.side(u)}=$1 GROUP BY 1`, [u.id]);
    return { items: fill(CONTRACT_STATUS, rows).map((r) => ({ status: r.key, total: r.total })) };
  }

  /** Tin tôi gửi theo giờ trong ngày, luôn đủ 24. */
  async messagesHourly(u: AuthUser) {
    this.any(u);
    const { rows } = await this.db.query(`SELECT extract(hour FROM created_at)::int AS k, count(*)::int AS total FROM messages WHERE sender_id=$1 GROUP BY 1`, [u.id]);
    return { items: byNum(HOURS, rows, 'hour') };
  }

  /** Tin tôi gửi theo thứ (0 = Chủ nhật), luôn đủ 7. */
  async messagesWeekday(u: AuthUser) {
    this.any(u);
    const { rows } = await this.db.query(`SELECT extract(dow FROM created_at)::int AS k, count(*)::int AS total FROM messages WHERE sender_id=$1 GROUP BY 1`, [u.id]);
    return { items: byNum(WEEKDAYS, rows, 'weekday') };
  }

  /** Trong các hợp đồng của tôi: tin tôi gửi và tin nhận được. */
  async messageBalance(u: AuthUser) {
    this.any(u);
    const r = (await this.db.query(
      `SELECT count(*) FILTER (WHERE m.sender_id=$1)::int AS sent, count(*) FILTER (WHERE m.sender_id<>$1)::int AS received FROM messages m JOIN contracts c ON c.id=m.contract_id WHERE c.${this.side(u)}=$1`, [u.id])).rows[0];
    return { sent: r.sent, received: r.received, sentShare: pct(r.sent, r.sent + r.received) };
  }

  async notificationsByDay(u: AuthUser, days = 14) {
    const n = clamp(days, 14, 90);
    const { rows } = await this.db.query(
      `SELECT to_char(created_at::date, 'YYYY-MM-DD') AS day, count(*)::int AS total, count(*) FILTER (WHERE read_at IS NULL)::int AS unread FROM notifications
       WHERE user_id=$1 AND created_at >= now() - make_interval(days => $2::int) GROUP BY 1 ORDER BY 1`, [u.id, n]);
    return { days: n, items: rows };
  }

  async filesRecent(u: AuthUser) {
    const { rows } = await this.db.query(`SELECT key, filename, content_type, size, created_at FROM files WHERE owner_id=$1 ORDER BY created_at DESC, key LIMIT 5`, [u.id]);
    return { items: rows };
  }

  async filesMonthly(u: AuthUser) {
    const { rows } = await this.db.query(
      `SELECT to_char(date_trunc('month', created_at), 'YYYY-MM') AS month, count(*)::int AS total, sum(size)::bigint AS bytes FROM files WHERE owner_id=$1 AND created_at >= date_trunc('month', now()) - interval '11 months' GROUP BY 1 ORDER BY 1`, [u.id]);
    return { items: rows.map((r) => ({ ...r, bytes: num(r.bytes) })) };
  }

  async contractsByYear(u: AuthUser) {
    this.any(u);
    const { rows } = await this.db.query(`SELECT extract(year FROM created_at)::int AS year, count(*)::int AS total FROM contracts WHERE ${this.side(u)}=$1 GROUP BY 1 ORDER BY 1`, [u.id]);
    return { items: rows };
  }

  /** Trong các đánh giá tôi nhận được: bao nhiêu có lời nhận xét. */
  async reviewCommentRate(u: AuthUser) {
    this.any(u);
    const r = (await this.db.query(`SELECT count(*)::int AS total, count(*) FILTER (WHERE comment IS NOT NULL AND length(trim(comment)) > 0)::int AS with_comment FROM reviews WHERE target_id=$1`, [u.id])).rows[0];
    return { total: r.total, withComment: r.with_comment, percent: pct(r.with_comment, r.total) };
  }

  /** Tranh chấp đang mở của tôi kèm tuổi (ngày). */
  async disputeOpenAge(u: AuthUser) {
    this.any(u);
    const { rows } = await this.db.query(
      `SELECT d.id AS dispute_id, c.id AS contract_id, d.status::text AS status, (current_date - d.created_at::date)::int AS days FROM disputes d JOIN milestones m ON m.id=d.milestone_id JOIN contracts c ON c.id=m.contract_id
       WHERE (c.client_id=$1 OR c.freelancer_id=$1) AND d.status IN ('open','under_review') ORDER BY d.created_at, d.id LIMIT 20`, [u.id]);
    return { items: rows };
  }

  /** Lời mời theo tháng: freelancer là nhận được, client là đã gửi. */
  async invitesMonthly(u: AuthUser) {
    this.any(u);
    const where = u.role === 'freelancer' ? 'i.freelancer_id=$1' : 'EXISTS (SELECT 1 FROM jobs j WHERE j.id=i.job_id AND j.client_id=$1)';
    const { rows } = await this.db.query(
      `SELECT to_char(date_trunc('month', i.created_at), 'YYYY-MM') AS month, count(*)::int AS total FROM job_invites i WHERE ${where} AND i.created_at >= date_trunc('month', now()) - interval '11 months' GROUP BY 1 ORDER BY 1`, [u.id]);
    return { items: rows };
  }

  // ----- Freelancer -----
  async proposalsByWeekday(u: AuthUser) {
    this.fl(u);
    const { rows } = await this.db.query(`SELECT extract(dow FROM created_at)::int AS k, count(*)::int AS total FROM proposals WHERE freelancer_id=$1 GROUP BY 1`, [u.id]);
    return { items: byNum(WEEKDAYS, rows, 'weekday') };
  }

  /** Báo giá của tôi theo mức giá chào, kèm số được nhận; luôn đủ 4 dải. */
  async winByBand(u: AuthUser) {
    this.fl(u);
    const r = (await this.db.query(
      `SELECT ${MONEY_BANDS('bid_amount')},
              count(*) FILTER (WHERE bid_amount < 5000000 AND status='accepted')::int AS wa, count(*) FILTER (WHERE bid_amount >= 5000000 AND bid_amount < 20000000 AND status='accepted')::int AS wb,
              count(*) FILTER (WHERE bid_amount >= 20000000 AND bid_amount < 50000000 AND status='accepted')::int AS wc, count(*) FILTER (WHERE bid_amount >= 50000000 AND status='accepted')::int AS wd
       FROM proposals WHERE freelancer_id=$1`, [u.id])).rows[0];
    const w = [r.wa, r.wb, r.wc, r.wd];
    return { items: moneyItems(r).map((b, i) => ({ ...b, accepted: w[i], percent: pct(w[i], b.total) })) };
  }

  async templatesSummary(u: AuthUser) {
    this.fl(u);
    const r = (await this.db.query(`SELECT count(*)::int AS total, avg(length(body)) AS avg_len FROM proposal_templates WHERE freelancer_id=$1`, [u.id])).rows[0];
    return { total: r.total, avgLength: Math.round(num(r.avg_len)) };
  }

  /** Việc đang mở khớp kỹ năng của tôi, và số việc tôi chưa báo giá. */
  async skillMatch(u: AuthUser) {
    this.fl(u);
    const r = (await this.db.query(
      `SELECT count(*)::int AS matching, count(*) FILTER (WHERE NOT EXISTS (SELECT 1 FROM proposals p WHERE p.job_id=j.id AND p.freelancer_id=$1))::int AS not_bid
       FROM jobs j WHERE j.status='open' AND EXISTS (SELECT 1 FROM job_skills js JOIN freelancer_skills fs ON fs.skill_id=js.skill_id WHERE js.job_id=j.id AND fs.freelancer_id=$1)`, [u.id])).rows[0];
    return { matching: r.matching, notBid: r.not_bid };
  }

  /** Khách hàng làm việc lần đầu so với khách quay lại. */
  async clientsNewVsReturning(u: AuthUser) {
    this.fl(u);
    const r = (await this.db.query(
      `SELECT count(*) FILTER (WHERE n = 1)::int AS first_time, count(*) FILTER (WHERE n > 1)::int AS returning FROM (SELECT count(*) AS n FROM contracts WHERE freelancer_id=$1 GROUP BY client_id) t`, [u.id])).rows[0];
    return { firstTime: r.first_time, returning: r.returning, returningPercent: pct(r.returning, r.first_time + r.returning) };
  }

  // ----- Client -----
  async jobBudgetBands(u: AuthUser) {
    this.cl(u);
    const r = (await this.db.query(`SELECT ${MONEY_BANDS('budget_max')} FROM jobs WHERE client_id=$1 AND status <> 'draft' AND budget_max IS NOT NULL`, [u.id])).rows[0];
    return { items: moneyItems(r) };
  }

  /** Giá chào trung bình so với ngân sách trung bình của việc tôi nhận được báo giá. */
  async bidVsBudget(u: AuthUser) {
    this.cl(u);
    const r = (await this.db.query(
      `SELECT count(*)::int AS proposals, avg(p.bid_amount) AS avg_bid, avg((j.budget_min + j.budget_max) / 2.0) AS avg_budget
       FROM proposals p JOIN jobs j ON j.id=p.job_id WHERE j.client_id=$1 AND j.budget_min IS NOT NULL AND j.budget_max IS NOT NULL`, [u.id])).rows[0];
    const bid = num(r.avg_bid), budget = num(r.avg_budget);
    return { proposals: r.proposals, avgBid: Math.round(bid), avgBudget: Math.round(budget), ratioPercent: budget ? round1((bid * 100) / budget) : null };
  }

  async skillsUsed(u: AuthUser) {
    this.cl(u);
    const { rows } = await this.db.query(
      `SELECT s.name::text AS name, count(*)::int AS jobs FROM job_skills js JOIN jobs j ON j.id=js.job_id JOIN skills s ON s.id=js.skill_id WHERE j.client_id=$1 GROUP BY s.name ORDER BY jobs DESC, s.name LIMIT 10`, [u.id]);
    return { items: rows };
  }

  /** Phí nền tảng (bps) trên các hợp đồng của tôi. */
  async feeSummary(u: AuthUser) {
    this.cl(u);
    const r = (await this.db.query(`SELECT count(*)::int AS contracts, avg(platform_fee_bps) AS avg_bps, min(platform_fee_bps) AS min_bps, max(platform_fee_bps) AS max_bps, count(*) FILTER (WHERE promo_code IS NOT NULL)::int AS with_promo FROM contracts WHERE client_id=$1`, [u.id])).rows[0];
    return { contracts: r.contracts, avgBps: Math.round(num(r.avg_bps)), minBps: num(r.min_bps), maxBps: num(r.max_bps), withPromo: r.with_promo };
  }

  /** Điểm đánh giá trung bình của các freelancer tôi từng thuê. */
  async freelancerRatingMix(u: AuthUser) {
    this.cl(u);
    const r = (await this.db.query(
      `SELECT count(*)::int AS freelancers, avg(p.rating_avg) FILTER (WHERE p.rating_count > 0) AS avg, count(*) FILTER (WHERE p.rating_count = 0)::int AS unrated
       FROM (SELECT DISTINCT freelancer_id FROM contracts WHERE client_id=$1) h JOIN freelancer_profiles p ON p.user_id=h.freelancer_id`, [u.id])).rows[0];
    return { freelancers: r.freelancers, avgRating: r.avg == null ? null : round1(r.avg), unrated: r.unrated };
  }
}

@Injectable()
export class RadarAdminService {
  constructor(@Inject(PG) private db: Pool) {}

  /** Tài khoản theo vai trò: đang hoạt động, bị khóa, đã ẩn danh. */
  async accountStatus() {
    const { rows } = await this.db.query(
      `SELECT role::text AS role, count(*) FILTER (WHERE is_active AND anonymized_at IS NULL)::int AS active, count(*) FILTER (WHERE NOT is_active)::int AS locked, count(*) FILTER (WHERE anonymized_at IS NOT NULL)::int AS anonymized
       FROM users GROUP BY role ORDER BY role`);
    return { items: rows };
  }

  async accountAgeBands() {
    const r = (await this.db.query(
      `SELECT count(*) FILTER (WHERE age < interval '7 days')::int AS a, count(*) FILTER (WHERE age >= interval '7 days' AND age < interval '30 days')::int AS b,
              count(*) FILTER (WHERE age >= interval '30 days' AND age < interval '180 days')::int AS c, count(*) FILTER (WHERE age >= interval '180 days')::int AS d
       FROM (SELECT now() - created_at AS age FROM users WHERE role <> 'admin') t`)).rows[0];
    return { items: [{ band: 'under_7d', total: r.a }, { band: '7d_30d', total: r.b }, { band: '30d_180d', total: r.c }, { band: 'over_180d', total: r.d }] };
  }

  async proposalStatusMix() {
    const { rows } = await this.db.query(`SELECT status::text AS key, count(*)::int AS total FROM proposals GROUP BY 1`);
    return { items: fill(PROPOSAL_STATUS, rows).map((r) => ({ status: r.key, total: r.total })) };
  }

  async contractStatusMix() {
    const { rows } = await this.db.query(`SELECT status::text AS key, count(*)::int AS total FROM contracts GROUP BY 1`);
    return { items: fill(CONTRACT_STATUS, rows).map((r) => ({ status: r.key, total: r.total })) };
  }

  async jobBudgetBands() {
    const r = (await this.db.query(`SELECT ${MONEY_BANDS('budget_max')} FROM jobs WHERE status <> 'draft' AND budget_max IS NOT NULL`)).rows[0];
    return { items: moneyItems(r) };
  }

  async messagesHourly() {
    const { rows } = await this.db.query(`SELECT extract(hour FROM created_at)::int AS k, count(*)::int AS total FROM messages GROUP BY 1`);
    return { items: byNum(HOURS, rows, 'hour') };
  }

  /** Dung lượng tệp: tổng và theo loại (top 10). */
  async filesStorage() {
    const t = (await this.db.query(`SELECT count(*)::int AS files, coalesce(sum(size), 0)::bigint AS bytes FROM files`)).rows[0];
    const { rows } = await this.db.query(`SELECT content_type, count(*)::int AS files, sum(size)::bigint AS bytes FROM files GROUP BY content_type ORDER BY bytes DESC, content_type LIMIT 10`);
    return { files: t.files, bytes: num(t.bytes), items: rows.map((r) => ({ ...r, bytes: num(r.bytes) })) };
  }

  /** Phân bố điểm đánh giá, luôn đủ 5 mức. */
  async ratingDistribution() {
    const { rows } = await this.db.query(`SELECT rating::int AS k, count(*)::int AS total FROM reviews GROUP BY 1`);
    return { items: byNum([1, 2, 3, 4, 5], rows, 'rating') };
  }

  /** Độ trễ hàng đợi outbox: số sự kiện chưa phát và tuổi sự kiện cũ nhất. */
  async outboxLag() {
    const r = (await this.db.query(
      `SELECT count(*)::int AS pending, extract(epoch FROM (now() - min(created_at)))::int AS oldest_seconds FROM outbox WHERE published_at IS NULL`)).rows[0];
    return { pending: r.pending, oldestSeconds: r.oldest_seconds };
  }
}

@Controller()
export class RadarPublicController {
  constructor(private s: RadarPublicService) {}
  @Get('market/job-skill-counts') a() { return this.s.jobSkillCounts(); }
  @Get('market/proposal-counts') b() { return this.s.proposalCounts(); }
  @Get('market/new-rates-monthly') c(@Query('months') m?: string) { return this.s.newRatesMonthly(Number(m)); }
  @Get('market/budget-spread') d() { return this.s.budgetSpread(); }
  @Get('market/signup-weekdays') e() { return this.s.signupWeekdays(); }
  @Get('market/contract-status') f() { return this.s.contractStatus(); }
  @Get('market/milestone-status') g() { return this.s.milestoneStatus(); }
  @Get('skills/:name/availability') h(@Param('name') n: string) { return this.s.skillAvailability(n); }
  @Get('freelancers/:id/rating-history') i(@Param('id', ParseUUIDPipe) id: string) { return this.s.ratingHistory(id); }
}

@Controller()
@UseGuards(AuthGuard)
export class RadarMeController {
  constructor(private s: RadarMeService) {}
  @Get('me/contracts/status-mix') a(@CurrentUser() u: AuthUser) { return this.s.contractStatusMix(u); }
  @Get('me/messages/hourly') b(@CurrentUser() u: AuthUser) { return this.s.messagesHourly(u); }
  @Get('me/messages/weekday') c(@CurrentUser() u: AuthUser) { return this.s.messagesWeekday(u); }
  @Get('me/messages/balance') d(@CurrentUser() u: AuthUser) { return this.s.messageBalance(u); }
  @Get('me/notifications/by-day') e(@CurrentUser() u: AuthUser, @Query('days') d?: string) { return this.s.notificationsByDay(u, Number(d)); }
  @Get('me/files/recent') f(@CurrentUser() u: AuthUser) { return this.s.filesRecent(u); }
  @Get('me/files/monthly') g(@CurrentUser() u: AuthUser) { return this.s.filesMonthly(u); }
  @Get('me/contracts/by-year') h(@CurrentUser() u: AuthUser) { return this.s.contractsByYear(u); }
  @Get('me/reviews/comment-rate') i(@CurrentUser() u: AuthUser) { return this.s.reviewCommentRate(u); }
  @Get('me/disputes/open-age') j(@CurrentUser() u: AuthUser) { return this.s.disputeOpenAge(u); }
  @Get('me/invites/monthly') k(@CurrentUser() u: AuthUser) { return this.s.invitesMonthly(u); }
  @Get('me/proposals/by-weekday') l(@CurrentUser() u: AuthUser) { return this.s.proposalsByWeekday(u); }
  @Get('me/proposals/win-by-band') m(@CurrentUser() u: AuthUser) { return this.s.winByBand(u); }
  @Get('me/templates/summary') n(@CurrentUser() u: AuthUser) { return this.s.templatesSummary(u); }
  @Get('me/jobs/skill-match') o(@CurrentUser() u: AuthUser) { return this.s.skillMatch(u); }
  @Get('me/clients/new-vs-returning') p(@CurrentUser() u: AuthUser) { return this.s.clientsNewVsReturning(u); }
  @Get('me/jobs/budget-bands') q(@CurrentUser() u: AuthUser) { return this.s.jobBudgetBands(u); }
  @Get('me/proposals/bid-vs-budget') r(@CurrentUser() u: AuthUser) { return this.s.bidVsBudget(u); }
  @Get('me/jobs/skills-used') sk(@CurrentUser() u: AuthUser) { return this.s.skillsUsed(u); }
  @Get('me/contracts/fee-summary') t(@CurrentUser() u: AuthUser) { return this.s.feeSummary(u); }
  @Get('me/freelancers/rating-mix') v(@CurrentUser() u: AuthUser) { return this.s.freelancerRatingMix(u); }
}

@Controller('admin')
@UseGuards(AuthGuard)
@Roles('admin')
export class RadarAdminController {
  constructor(private s: RadarAdminService) {}
  @Get('accounts/status') a() { return this.s.accountStatus(); }
  @Get('accounts/age-bands') b() { return this.s.accountAgeBands(); }
  @Get('proposals/status-mix') c() { return this.s.proposalStatusMix(); }
  @Get('contracts/status-mix') d() { return this.s.contractStatusMix(); }
  @Get('jobs/budget-bands') e() { return this.s.jobBudgetBands(); }
  @Get('messages/hourly') f() { return this.s.messagesHourly(); }
  @Get('files/storage') g() { return this.s.filesStorage(); }
  @Get('reviews/ratings') h() { return this.s.ratingDistribution(); }
  @Get('outbox/lag') i() { return this.s.outboxLag(); }
}

@Module({
  providers: [RadarPublicService, RadarMeService, RadarAdminService],
  controllers: [RadarPublicController, RadarMeController, RadarAdminController],
})
export class RadarModule {}
