import { Controller, ForbiddenException, Get, Inject, Injectable, Module, NotFoundException, Param, ParseUUIDPipe, Query, UseGuards } from '@nestjs/common';
import { Pool } from 'pg';
import { PG } from '../db';
import { AuthGuard, AuthUser, CurrentUser, Roles } from '../auth';

const clamp = (v: unknown, def: number, max: number) => Math.min(Math.max(Number(v) || def, 1), max);
const num = (v: unknown) => Number(v ?? 0);
const round1 = (v: unknown) => Math.round(Number(v ?? 0) * 10) / 10;
const pct = (a: number, b: number) => (b ? round1((a * 100) / b) : 0);

/** Đợt 16 — soi chất lượng và độ tin cậy. Toàn bộ chỉ đọc, không đổi schema, không ghi sổ cái. */

@Injectable()
export class LensPublicService {
  constructor(@Inject(PG) private db: Pool) {}

  /** Việc đang mở theo dải ngân sách (trung bình min–max), luôn đủ 4 dải. */
  async budgetBands() {
    const r = (await this.db.query(
      `SELECT count(*) FILTER (WHERE mid < 5000000)::int AS a, count(*) FILTER (WHERE mid >= 5000000 AND mid < 20000000)::int AS b,
              count(*) FILTER (WHERE mid >= 20000000 AND mid < 50000000)::int AS c, count(*) FILTER (WHERE mid >= 50000000)::int AS d
       FROM (SELECT (budget_min + budget_max) / 2.0 AS mid FROM jobs WHERE status='open' AND budget_min IS NOT NULL AND budget_max IS NOT NULL) t`)).rows[0];
    return { items: [{ band: 'under_5m', total: r.a }, { band: '5m_20m', total: r.b }, { band: '20m_50m', total: r.c }, { band: 'over_50m', total: r.d }] };
  }

  /** Số giờ trung vị từ lúc đăng việc đến báo giá đầu tiên. */
  async firstResponse() {
    const r = (await this.db.query(
      `SELECT count(*)::int AS jobs, percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM (f.first - j.created_at)) / 3600.0) AS med
       FROM jobs j JOIN LATERAL (SELECT min(created_at) AS first FROM proposals p WHERE p.job_id=j.id) f ON f.first IS NOT NULL WHERE j.status <> 'draft'`)).rows[0];
    return { jobsWithProposals: r.jobs, medianHours: r.med == null ? null : round1(r.med) };
  }

  /** Tỉ lệ hợp đồng hoàn thành trên các hợp đồng đã kết thúc. */
  async completionRate() {
    const r = (await this.db.query(
      `SELECT count(*) FILTER (WHERE status='completed')::int AS completed, count(*) FILTER (WHERE status='cancelled')::int AS cancelled, count(*)::int AS total FROM contracts`)).rows[0];
    const finished = r.completed + r.cancelled;
    return { total: r.total, completed: r.completed, cancelled: r.cancelled, rate: pct(r.completed, finished) };
  }

  async milestoneSizes() {
    const r = (await this.db.query(`SELECT count(*)::int AS total, avg(amount) AS avg, percentile_cont(0.5) WITHIN GROUP (ORDER BY amount) AS med, max(amount) AS max FROM milestones`)).rows[0];
    return { total: r.total, avg: Math.round(num(r.avg)), median: Math.round(num(r.med)), max: num(r.max) };
  }

  /** Freelancer theo dải giá giờ, luôn đủ 4 dải. */
  async rateBands() {
    const r = (await this.db.query(
      `SELECT count(*) FILTER (WHERE hourly_rate < 100000)::int AS a, count(*) FILTER (WHERE hourly_rate >= 100000 AND hourly_rate < 300000)::int AS b,
              count(*) FILTER (WHERE hourly_rate >= 300000 AND hourly_rate < 600000)::int AS c, count(*) FILTER (WHERE hourly_rate >= 600000)::int AS d
       FROM freelancer_profiles p JOIN users u ON u.id=p.user_id WHERE u.is_active AND u.anonymized_at IS NULL AND p.hourly_rate IS NOT NULL`)).rows[0];
    return { items: [{ band: 'under_100k', total: r.a }, { band: '100k_300k', total: r.b }, { band: '300k_600k', total: r.c }, { band: 'over_600k', total: r.d }] };
  }

  /** Tỉ lệ đã xác minh danh tính theo vai trò. */
  async verifiedShare() {
    const { rows } = await this.db.query(
      `SELECT role::text AS role, count(*)::int AS total, count(*) FILTER (WHERE kyc_status='verified')::int AS verified FROM users
       WHERE is_active AND anonymized_at IS NULL AND role <> 'admin' GROUP BY role ORDER BY role`);
    return { items: rows.map((r) => ({ ...r, percent: pct(r.verified, r.total) })) };
  }

  /** Việc đăng theo thứ trong tuần (0 = Chủ nhật) trong 90 ngày, luôn đủ 7 ngày. */
  async postingDays() {
    const { rows } = await this.db.query(`SELECT extract(dow FROM created_at)::int AS dow, count(*)::int AS total FROM jobs WHERE status <> 'draft' AND created_at >= now() - interval '90 days' GROUP BY 1`);
    const m = new Map(rows.map((r) => [r.dow, r.total]));
    return { items: Array.from({ length: 7 }, (_, dow) => ({ dow, total: m.get(dow) ?? 0 })) };
  }

  async skillRates(name: string) {
    const s = (await this.db.query(`SELECT id, name::text AS name FROM skills WHERE name=$1`, [name])).rows[0];
    if (!s) throw new NotFoundException('Không tìm thấy kỹ năng');
    const r = (await this.db.query(
      `SELECT count(*)::int AS total, min(p.hourly_rate) AS min, avg(p.hourly_rate) AS avg, percentile_cont(0.5) WITHIN GROUP (ORDER BY p.hourly_rate) AS med, max(p.hourly_rate) AS max
       FROM freelancer_skills fs JOIN freelancer_profiles p ON p.user_id=fs.freelancer_id JOIN users u ON u.id=p.user_id
       WHERE fs.skill_id=$1 AND p.hourly_rate IS NOT NULL AND u.is_active AND u.anonymized_at IS NULL`, [s.id])).rows[0];
    return { skill: s.name, freelancers: r.total, min: r.total ? num(r.min) : null, avg: r.total ? Math.round(num(r.avg)) : null, median: r.total ? Math.round(num(r.med)) : null, max: r.total ? num(r.max) : null };
  }

  /** Độ tin cậy công khai của freelancer: kết quả hợp đồng, tranh chấp, khách quay lại. */
  async reliability(id: string) {
    const u = (await this.db.query(`SELECT u.id, p.rating_avg, p.rating_count FROM users u JOIN freelancer_profiles p ON p.user_id=u.id WHERE u.id=$1 AND u.role='freelancer' AND u.is_active AND u.anonymized_at IS NULL`, [id])).rows[0];
    if (!u) throw new NotFoundException('Không tìm thấy freelancer');
    const c = (await this.db.query(
      `SELECT count(*) FILTER (WHERE status='completed')::int AS completed, count(*) FILTER (WHERE status='cancelled')::int AS cancelled, count(*)::int AS total FROM contracts WHERE freelancer_id=$1`, [id])).rows[0];
    const d = (await this.db.query(`SELECT count(*)::int AS total FROM disputes d JOIN milestones m ON m.id=d.milestone_id JOIN contracts c ON c.id=m.contract_id WHERE c.freelancer_id=$1`, [id])).rows[0];
    const rc = (await this.db.query(`SELECT count(*)::int AS total FROM (SELECT client_id FROM contracts WHERE freelancer_id=$1 GROUP BY client_id HAVING count(*) >= 2) t`, [id])).rows[0];
    return { contracts: c.total, completed: c.completed, cancelled: c.cancelled, completionRate: pct(c.completed, c.completed + c.cancelled), disputes: d.total, repeatClients: rc.total, ratingAvg: num(u.rating_avg), ratingCount: u.rating_count };
  }

  /** Hồ sơ thanh toán công khai của khách hàng: tỉ lệ giai đoạn đã nạp tiền, tranh chấp. */
  async paymentRecord(id: string) {
    const u = (await this.db.query(`SELECT id FROM users WHERE id=$1 AND role='client' AND is_active AND anonymized_at IS NULL`, [id])).rows[0];
    if (!u) throw new NotFoundException('Không tìm thấy khách hàng');
    const m = (await this.db.query(
      `SELECT count(*)::int AS total, count(*) FILTER (WHERE m.status <> 'pending')::int AS funded FROM milestones m JOIN contracts c ON c.id=m.contract_id WHERE c.client_id=$1`, [id])).rows[0];
    const c = (await this.db.query(`SELECT count(*)::int AS contracts, count(*) FILTER (WHERE status='cancelled')::int AS cancelled FROM contracts WHERE client_id=$1`, [id])).rows[0];
    const d = (await this.db.query(`SELECT count(*)::int AS total FROM disputes d JOIN milestones m ON m.id=d.milestone_id JOIN contracts c ON c.id=m.contract_id WHERE c.client_id=$1`, [id])).rows[0];
    return { contracts: c.contracts, cancelled: c.cancelled, milestones: m.total, funded: m.funded, fundedRate: pct(m.funded, m.total), disputes: d.total };
  }
}

@Injectable()
export class LensMeService {
  constructor(@Inject(PG) private db: Pool) {}
  private fl(u: AuthUser) { if (u.role !== 'freelancer') throw new ForbiddenException(); }
  private cl(u: AuthUser) { if (u.role !== 'client') throw new ForbiddenException(); }
  private any(u: AuthUser) { if (u.role !== 'client' && u.role !== 'freelancer') throw new ForbiddenException(); }
  private side(u: AuthUser) { return u.role === 'client' ? 'client_id' : 'freelancer_id'; }
  private other(u: AuthUser) { return u.role === 'client' ? 'freelancer_id' : 'client_id'; }

  // ----- Cả hai vai trò -----
  async awaitingReply(u: AuthUser) {
    this.any(u);
    const { rows } = await this.db.query(
      `SELECT id, contract_id, rating, comment, created_at FROM reviews WHERE target_id=$1 AND reply IS NULL ORDER BY created_at DESC, id LIMIT 50`, [u.id]);
    return { items: rows };
  }

  async contractsMonthly(u: AuthUser, months = 12) {
    this.any(u);
    const n = clamp(months, 12, 36);
    const { rows } = await this.db.query(
      `SELECT to_char(date_trunc('month', created_at), 'YYYY-MM') AS month, count(*)::int AS total FROM contracts
       WHERE ${this.side(u)}=$1 AND created_at >= date_trunc('month', now()) - make_interval(months => $2::int - 1) GROUP BY 1 ORDER BY 1`, [u.id, n]);
    return { months: n, items: rows };
  }

  async busiestThreads(u: AuthUser) {
    this.any(u);
    const { rows } = await this.db.query(
      `SELECT c.id AS contract_id, j.title, count(m.id)::int AS messages FROM contracts c JOIN jobs j ON j.id=c.job_id JOIN messages m ON m.contract_id=c.id
       WHERE c.${this.side(u)}=$1 GROUP BY c.id, j.title ORDER BY messages DESC, c.id LIMIT 5`, [u.id]);
    return { items: rows };
  }

  async overdueMilestones(u: AuthUser) {
    this.any(u);
    const { rows } = await this.db.query(
      `SELECT m.id AS milestone_id, c.id AS contract_id, m.title, m.due_date, (current_date - m.due_date)::int AS days_late, m.amount::bigint AS amount
       FROM milestones m JOIN contracts c ON c.id=m.contract_id WHERE c.${this.side(u)}=$1 AND c.status='active' AND m.status IN ('pending','funded','submitted') AND m.due_date < current_date
       ORDER BY m.due_date, m.id LIMIT 100`, [u.id]);
    return { items: rows.map((r) => ({ ...r, amount: num(r.amount) })) };
  }

  async revisionsSummary(u: AuthUser) {
    this.any(u);
    const r = (await this.db.query(
      `SELECT count(*)::int AS milestones, count(*) FILTER (WHERE m.revision_count > 0)::int AS with_revisions, coalesce(sum(m.revision_count),0)::int AS revisions
       FROM milestones m JOIN contracts c ON c.id=m.contract_id WHERE c.${this.side(u)}=$1`, [u.id])).rows[0];
    return { milestones: r.milestones, withRevisions: r.with_revisions, revisions: r.revisions, rate: pct(r.with_revisions, r.milestones) };
  }

  /** Những người đã làm việc cùng (đối tác hợp đồng). */
  async counterparts(u: AuthUser) {
    this.any(u);
    const { rows } = await this.db.query(
      `SELECT x.id, x.full_name, count(*)::int AS contracts FROM contracts c JOIN users x ON x.id=c.${this.other(u)} WHERE c.${this.side(u)}=$1 GROUP BY x.id, x.full_name ORDER BY contracts DESC, x.full_name, x.id LIMIT 20`, [u.id]);
    return { total: rows.length, items: rows };
  }

  /** Thao tác của tôi theo giờ trong ngày (luôn đủ 24 giờ). */
  async activityHours(u: AuthUser, days = 30) {
    const n = clamp(days, 30, 365);
    const { rows } = await this.db.query(
      `SELECT extract(hour FROM created_at)::int AS hour, count(*)::int AS actions FROM audit_log WHERE actor_id=$1 AND created_at >= now() - make_interval(days => $2::int) GROUP BY 1`, [u.id, n]);
    const m = new Map(rows.map((r) => [r.hour, r.actions]));
    return { days: n, items: Array.from({ length: 24 }, (_, hour) => ({ hour, actions: m.get(hour) ?? 0 })) };
  }

  async notificationsWeekly(u: AuthUser, weeks = 8) {
    const n = clamp(weeks, 8, 52);
    const { rows } = await this.db.query(
      `SELECT to_char(date_trunc('week', created_at), 'YYYY-MM-DD') AS week, count(*)::int AS total, count(*) FILTER (WHERE read_at IS NULL)::int AS unread FROM notifications
       WHERE user_id=$1 AND created_at >= date_trunc('week', now()) - make_interval(weeks => $2::int - 1) GROUP BY 1 ORDER BY 1`, [u.id, n]);
    return { weeks: n, items: rows };
  }

  async filesByType(u: AuthUser) {
    const { rows } = await this.db.query(`SELECT content_type, count(*)::int AS total, coalesce(sum(size),0)::bigint AS bytes FROM files WHERE owner_id=$1 GROUP BY content_type ORDER BY total DESC, content_type`, [u.id]);
    return { items: rows.map((r) => ({ ...r, bytes: num(r.bytes) })) };
  }

  // ----- Freelancer -----
  /** Thu nhập gộp (giai đoạn đã duyệt hoặc giải ngân) theo kỹ năng của việc; một giai đoạn tính cho từng kỹ năng của việc đó. */
  async earningsBySkill(u: AuthUser) {
    this.fl(u);
    const { rows } = await this.db.query(
      `SELECT s.name::text AS skill, sum(m.amount)::bigint AS gross, count(DISTINCT c.id)::int AS contracts FROM contracts c JOIN milestones m ON m.contract_id=c.id
       JOIN job_skills js ON js.job_id=c.job_id JOIN skills s ON s.id=js.skill_id WHERE c.freelancer_id=$1 AND m.status IN ('approved','released') GROUP BY s.name ORDER BY gross DESC, s.name LIMIT 20`, [u.id]);
    return { items: rows.map((r) => ({ ...r, gross: num(r.gross) })) };
  }

  /** Giá chào của tôi so với ngân sách trung bình của việc (100% = đúng ngân sách). */
  async bidRatio(u: AuthUser) {
    this.fl(u);
    const r = (await this.db.query(
      `SELECT count(*)::int AS total, avg(p.bid_amount * 100.0 / ((j.budget_min + j.budget_max) / 2.0)) AS ratio,
              count(*) FILTER (WHERE p.bid_amount < (j.budget_min + j.budget_max) / 2.0)::int AS below, count(*) FILTER (WHERE p.bid_amount > (j.budget_min + j.budget_max) / 2.0)::int AS above
       FROM proposals p JOIN jobs j ON j.id=p.job_id WHERE p.freelancer_id=$1 AND j.budget_min IS NOT NULL AND j.budget_max IS NOT NULL AND j.budget_max > 0`, [u.id])).rows[0];
    return { total: r.total, avgRatioPercent: r.total ? round1(r.ratio) : null, below: r.below, above: r.above };
  }

  /** Tốc độ báo giá: số giờ trung bình từ lúc việc được đăng đến lúc tôi báo giá. */
  async proposalSpeed(u: AuthUser) {
    this.fl(u);
    const r = (await this.db.query(
      `SELECT count(*)::int AS total, avg(extract(epoch FROM (p.created_at - j.created_at)) / 3600.0) AS hours, count(*) FILTER (WHERE p.created_at - j.created_at <= interval '24 hours')::int AS within24
       FROM proposals p JOIN jobs j ON j.id=p.job_id WHERE p.freelancer_id=$1`, [u.id])).rows[0];
    return { total: r.total, avgHours: r.total ? round1(r.hours) : null, within24h: r.within24 };
  }

  /** Đánh giá tôi nhận được, gộp theo khách hàng. */
  async reviewsByClient(u: AuthUser) {
    this.fl(u);
    const { rows } = await this.db.query(
      `SELECT a.id AS client_id, a.full_name, count(*)::int AS reviews, avg(r.rating) AS avg FROM reviews r JOIN users a ON a.id=r.author_id WHERE r.target_id=$1 GROUP BY a.id, a.full_name ORDER BY reviews DESC, a.full_name, a.id LIMIT 20`, [u.id]);
    return { items: rows.map((r) => ({ ...r, avg: round1(r.avg) })) };
  }

  // ----- Khách hàng -----
  /** Việc đang mở của tôi kèm số báo giá và số được rút gọn. */
  async jobProposalCounts(u: AuthUser) {
    this.cl(u);
    const { rows } = await this.db.query(
      `SELECT j.id AS job_id, j.title, count(p.id)::int AS proposals, count(p.id) FILTER (WHERE p.status='shortlisted')::int AS shortlisted FROM jobs j LEFT JOIN proposals p ON p.job_id=j.id
       WHERE j.client_id=$1 AND j.status='open' GROUP BY j.id, j.title ORDER BY proposals DESC, j.created_at DESC, j.id LIMIT 50`, [u.id]);
    return { items: rows };
  }

  async hiresBySkill(u: AuthUser) {
    this.cl(u);
    const { rows } = await this.db.query(
      `SELECT s.name::text AS skill, count(DISTINCT c.id)::int AS contracts FROM contracts c JOIN job_skills js ON js.job_id=c.job_id JOIN skills s ON s.id=js.skill_id
       WHERE c.client_id=$1 GROUP BY s.name ORDER BY contracts DESC, s.name LIMIT 20`, [u.id]);
    return { items: rows };
  }

  /** Freelancer tôi đã thuê từ 2 hợp đồng trở lên. */
  async repeatFreelancers(u: AuthUser) {
    this.cl(u);
    const { rows } = await this.db.query(
      `SELECT x.id AS freelancer_id, x.full_name, count(*)::int AS contracts FROM contracts c JOIN users x ON x.id=c.freelancer_id WHERE c.client_id=$1
       GROUP BY x.id, x.full_name HAVING count(*) >= 2 ORDER BY contracts DESC, x.full_name, x.id`, [u.id]);
    return { items: rows };
  }

  /** Giá trị hợp đồng so với ngân sách trung bình của việc (chênh lệch phần trăm). */
  async budgetAccuracy(u: AuthUser) {
    this.cl(u);
    const { rows } = await this.db.query(
      `SELECT c.id AS contract_id, j.title, ((j.budget_min + j.budget_max) / 2)::bigint AS budget, t.total::bigint AS total FROM contracts c JOIN jobs j ON j.id=c.job_id
       JOIN LATERAL (SELECT sum(amount) AS total FROM milestones m WHERE m.contract_id=c.id) t ON true
       WHERE c.client_id=$1 AND j.budget_min IS NOT NULL AND j.budget_max IS NOT NULL AND j.budget_max > 0 ORDER BY c.created_at DESC, c.id LIMIT 50`, [u.id]);
    const items = rows.map((r) => ({ contract_id: r.contract_id, title: r.title, budget: num(r.budget), total: num(r.total), diffPercent: round1(((num(r.total) - num(r.budget)) * 100) / num(r.budget)) }));
    return { avgDiffPercent: items.length ? round1(items.reduce((a, i) => a + i.diffPercent, 0) / items.length) : null, items };
  }
}

@Injectable()
export class LensAdminService {
  constructor(@Inject(PG) private db: Pool) {}

  async usersByCountry() {
    const { rows } = await this.db.query(`SELECT country_code::text AS country, count(*)::int AS total FROM users WHERE is_active AND anonymized_at IS NULL AND role <> 'admin' GROUP BY country_code ORDER BY total DESC, country_code LIMIT 20`);
    return { items: rows };
  }

  /** Freelancer gửi nhiều báo giá trong `hours` giờ (dấu hiệu spam). */
  async proposalBurst(hours = 24, min = 5) {
    const h = clamp(hours, 24, 168); const k = clamp(min, 5, 100);
    const { rows } = await this.db.query(
      `SELECT u.id AS user_id, u.full_name, count(*)::int AS proposals FROM proposals p JOIN users u ON u.id=p.freelancer_id WHERE p.created_at >= now() - make_interval(hours => $1::int)
       GROUP BY u.id, u.full_name HAVING count(*) >= $2 ORDER BY proposals DESC, u.id LIMIT 50`, [h, k]);
    return { hours: h, min: k, items: rows };
  }

  /** Báo cáo đang mở theo độ tuổi và theo lý do. */
  async reportsAging() {
    const b = (await this.db.query(
      `SELECT count(*) FILTER (WHERE age < interval '1 day')::int AS a, count(*) FILTER (WHERE age >= interval '1 day' AND age < interval '3 days')::int AS b,
              count(*) FILTER (WHERE age >= interval '3 days' AND age < interval '7 days')::int AS c, count(*) FILTER (WHERE age >= interval '7 days')::int AS d
       FROM (SELECT now() - created_at AS age FROM reports WHERE status='open') t`)).rows[0];
    const r = await this.db.query(`SELECT reason, count(*)::int AS total FROM reports WHERE status='open' GROUP BY reason ORDER BY total DESC, reason`);
    return { buckets: [{ band: 'under_1d', total: b.a }, { band: '1d_3d', total: b.b }, { band: '3d_7d', total: b.c }, { band: 'over_7d', total: b.d }], byReason: r.rows };
  }

  async contractsByFee() {
    const { rows } = await this.db.query(`SELECT platform_fee_bps AS fee_bps, count(*)::int AS total FROM contracts GROUP BY platform_fee_bps ORDER BY platform_fee_bps`);
    return { items: rows };
  }

  async promosUsage() {
    const { rows } = await this.db.query(
      `SELECT p.code, p.discount_bps, p.used_count, p.max_uses, (p.expires_at IS NOT NULL AND p.expires_at < now()) AS expired, (SELECT count(*)::int FROM contracts c WHERE c.promo_code=p.code) AS contracts
       FROM fee_promos p ORDER BY p.created_at DESC, p.code LIMIT 100`);
    return { items: rows };
  }

  /** Tổng số dư theo tài khoản sổ cái (chỉ đọc). */
  async ledgerAccounts() {
    const { rows } = await this.db.query(`SELECT account, currency::text AS currency, count(*)::int AS entries, sum(amount)::bigint AS balance FROM ledger_entries GROUP BY account, currency ORDER BY account, currency`);
    return { items: rows.map((r) => ({ ...r, balance: num(r.balance) })) };
  }

  async topUploaders(limit = 10) {
    const { rows } = await this.db.query(
      `SELECT u.id AS user_id, u.full_name, count(*)::int AS files, sum(f.size)::bigint AS bytes FROM files f JOIN users u ON u.id=f.owner_id GROUP BY u.id, u.full_name ORDER BY bytes DESC, u.id LIMIT $1`, [clamp(limit, 10, 50)]);
    return { items: rows.map((r) => ({ ...r, bytes: num(r.bytes) })) };
  }

  /** Đánh giá 1–2 sao gần đây, để xem xét sớm. */
  async lowReviews(days = 30) {
    const n = clamp(days, 30, 365);
    const { rows } = await this.db.query(
      `SELECT id, contract_id, author_id, target_id, rating, comment, created_at FROM reviews WHERE rating <= 2 AND created_at >= now() - make_interval(days => $1::int) ORDER BY created_at DESC, id LIMIT 50`, [n]);
    return { days: n, items: rows };
  }

  async topActors(days = 7, limit = 10) {
    const n = clamp(days, 7, 90);
    const { rows } = await this.db.query(
      `SELECT a.actor_id AS user_id, u.full_name, count(*)::int AS actions FROM audit_log a JOIN users u ON u.id=a.actor_id WHERE a.created_at >= now() - make_interval(days => $1::int)
       GROUP BY a.actor_id, u.full_name ORDER BY actions DESC, a.actor_id LIMIT $2`, [n, clamp(limit, 10, 50)]);
    return { days: n, items: rows };
  }
}

@Controller()
export class LensPublicController {
  constructor(private s: LensPublicService) {}
  @Get('market/budget-bands') bands() { return this.s.budgetBands(); }
  @Get('market/first-response') first() { return this.s.firstResponse(); }
  @Get('market/completion-rate') completion() { return this.s.completionRate(); }
  @Get('market/milestone-sizes') sizes() { return this.s.milestoneSizes(); }
  @Get('market/rate-bands') rates() { return this.s.rateBands(); }
  @Get('market/verified-share') verified() { return this.s.verifiedShare(); }
  @Get('market/posting-days') days() { return this.s.postingDays(); }
  @Get('skills/:name/rates') skillRates(@Param('name') n: string) { return this.s.skillRates(n); }
  @Get('freelancers/:id/reliability') reliability(@Param('id', ParseUUIDPipe) id: string) { return this.s.reliability(id); }
  @Get('clients/:id/payment-record') payment(@Param('id', ParseUUIDPipe) id: string) { return this.s.paymentRecord(id); }
}

@Controller()
@UseGuards(AuthGuard)
export class LensMeController {
  constructor(private s: LensMeService) {}
  @Get('me/reviews/awaiting-reply') awaiting(@CurrentUser() u: AuthUser) { return this.s.awaitingReply(u); }
  @Get('me/contracts/monthly') monthly(@CurrentUser() u: AuthUser, @Query('months') m?: string) { return this.s.contractsMonthly(u, Number(m)); }
  @Get('me/messages/busiest') busiest(@CurrentUser() u: AuthUser) { return this.s.busiestThreads(u); }
  @Get('me/milestones/overdue') overdue(@CurrentUser() u: AuthUser) { return this.s.overdueMilestones(u); }
  @Get('me/revisions/summary') revisions(@CurrentUser() u: AuthUser) { return this.s.revisionsSummary(u); }
  @Get('me/counterparts') counterparts(@CurrentUser() u: AuthUser) { return this.s.counterparts(u); }
  @Get('me/activity/hours') hours(@CurrentUser() u: AuthUser, @Query('days') d?: string) { return this.s.activityHours(u, Number(d)); }
  @Get('me/notifications/weekly') nweekly(@CurrentUser() u: AuthUser, @Query('weeks') w?: string) { return this.s.notificationsWeekly(u, Number(w)); }
  @Get('me/files/by-type') files(@CurrentUser() u: AuthUser) { return this.s.filesByType(u); }
  @Get('me/earnings/by-skill') bySkill(@CurrentUser() u: AuthUser) { return this.s.earningsBySkill(u); }
  @Get('me/proposals/bid-ratio') bid(@CurrentUser() u: AuthUser) { return this.s.bidRatio(u); }
  @Get('me/proposals/speed') speed(@CurrentUser() u: AuthUser) { return this.s.proposalSpeed(u); }
  @Get('me/reviews/by-client') byClient(@CurrentUser() u: AuthUser) { return this.s.reviewsByClient(u); }
  @Get('me/jobs/proposal-counts') counts(@CurrentUser() u: AuthUser) { return this.s.jobProposalCounts(u); }
  @Get('me/hires/by-skill') hires(@CurrentUser() u: AuthUser) { return this.s.hiresBySkill(u); }
  @Get('me/freelancers/repeat') repeatF(@CurrentUser() u: AuthUser) { return this.s.repeatFreelancers(u); }
  @Get('me/budget/accuracy') accuracy(@CurrentUser() u: AuthUser) { return this.s.budgetAccuracy(u); }
}

@Controller('admin')
@UseGuards(AuthGuard)
@Roles('admin')
export class LensAdminController {
  constructor(private s: LensAdminService) {}
  @Get('countries/users') countries() { return this.s.usersByCountry(); }
  @Get('proposals/burst') burst(@Query('hours') h?: string, @Query('min') m?: string) { return this.s.proposalBurst(Number(h), Number(m)); }
  @Get('reports/aging') aging() { return this.s.reportsAging(); }
  @Get('contracts/by-fee') fees() { return this.s.contractsByFee(); }
  @Get('promos/usage') promos() { return this.s.promosUsage(); }
  @Get('ledger/accounts') ledger() { return this.s.ledgerAccounts(); }
  @Get('files/top-uploaders') uploaders(@Query('limit') l?: string) { return this.s.topUploaders(Number(l)); }
  @Get('reviews/low') low(@Query('days') d?: string) { return this.s.lowReviews(Number(d)); }
  @Get('audit/top-actors') actors(@Query('days') d?: string, @Query('limit') l?: string) { return this.s.topActors(Number(d), Number(l)); }
}

@Module({
  providers: [LensPublicService, LensMeService, LensAdminService],
  controllers: [LensPublicController, LensMeController, LensAdminController],
})
export class LensModule {}
