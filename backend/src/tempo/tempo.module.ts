import { Controller, ForbiddenException, Get, Inject, Injectable, Module, NotFoundException, Param, ParseUUIDPipe, UseGuards } from '@nestjs/common';
import { Pool } from 'pg';
import { PG } from '../db';
import { AuthGuard, AuthUser, CurrentUser, Roles } from '../auth';

const num = (v: unknown) => Number(v ?? 0);
const round1 = (v: unknown) => Math.round(Number(v ?? 0) * 10) / 10;
const fill = (keys: string[], rows: { key: string; total: number }[]) => keys.map((k) => ({ key: k, total: rows.find((r) => r.key === k)?.total ?? 0 }));
/** Bốn dải thời lượng ngắn (giờ → ngày). `e` là biểu thức interval. */
const HB = (e: string) => `count(*) FILTER (WHERE ${e} < interval '1 hour')::int AS a, count(*) FILTER (WHERE ${e} >= interval '1 hour' AND ${e} < interval '1 day')::int AS b,
  count(*) FILTER (WHERE ${e} >= interval '1 day' AND ${e} < interval '3 days')::int AS c, count(*) FILTER (WHERE ${e} >= interval '3 days')::int AS d`;
const hb = (r: Record<string, number>) => [{ band: 'under_1h', total: r.a }, { band: '1h_1d', total: r.b }, { band: '1d_3d', total: r.c }, { band: 'over_3d', total: r.d }];
/** Bốn dải thời lượng dài (ngày → quý). */
const DB = (e: string) => `count(*) FILTER (WHERE ${e} < interval '7 days')::int AS a, count(*) FILTER (WHERE ${e} >= interval '7 days' AND ${e} < interval '30 days')::int AS b,
  count(*) FILTER (WHERE ${e} >= interval '30 days' AND ${e} < interval '90 days')::int AS c, count(*) FILTER (WHERE ${e} >= interval '90 days')::int AS d`;
const db_ = (r: Record<string, number>) => [{ band: 'under_7d', total: r.a }, { band: '7d_30d', total: r.b }, { band: '30d_90d', total: r.c }, { band: 'over_90d', total: r.d }];
const MONEY = (c: string) => `count(*) FILTER (WHERE ${c} < 5000000)::int AS a, count(*) FILTER (WHERE ${c} >= 5000000 AND ${c} < 20000000)::int AS b,
  count(*) FILTER (WHERE ${c} >= 20000000 AND ${c} < 50000000)::int AS c, count(*) FILTER (WHERE ${c} >= 50000000)::int AS d`;
const money = (r: Record<string, number>) => [{ band: 'under_5m', total: r.a }, { band: '5m_20m', total: r.b }, { band: '20m_50m', total: r.c }, { band: 'over_50m', total: r.d }];
const JOB_STATUS = ['draft', 'open', 'in_progress', 'closed', 'cancelled'];
const MILESTONE_STATUS = ['pending', 'funded', 'submitted', 'approved', 'released', 'refunded', 'disputed'];
const KYC = ['none', 'pending', 'verified', 'rejected'];
const monthly = (rows: Record<string, unknown>[], f: (r: Record<string, unknown>) => Record<string, unknown>) => ({ items: rows.map(f) });

/** Đợt 19 — nhịp xử lý: thời gian chờ, độ tuổi, thời lượng giữa các bước. Toàn bộ chỉ đọc, không đổi schema, không ghi sổ cái. */

@Injectable()
export class TempoPublicService {
  constructor(@Inject(PG) private db: Pool) {}

  /** Từ lúc đăng việc đến báo giá đầu tiên, luôn đủ 4 dải. */
  async firstProposal() {
    const r = (await this.db.query(`SELECT ${HB('d')} FROM (SELECT min(p.created_at) - j.created_at AS d FROM jobs j JOIN proposals p ON p.job_id=j.id GROUP BY j.id) t`)).rows[0];
    return { items: hb(r) };
  }
  /** Từ lúc gửi báo giá đến lúc được nhận (hợp đồng được tạo). */
  async proposalToAccept() {
    const r = (await this.db.query(`SELECT ${HB('d')} FROM (SELECT c.created_at - p.created_at AS d FROM contracts c JOIN proposals p ON p.id=c.proposal_id) t`)).rows[0];
    return { items: hb(r) };
  }
  /** Tuổi các hợp đồng đang chạy. */
  async activeContractAge() {
    const r = (await this.db.query(`SELECT ${DB('d')} FROM (SELECT now() - created_at AS d FROM contracts WHERE status='active') t`)).rows[0];
    return { items: db_(r) };
  }
  /** Tuổi các việc đang mở. */
  async openJobAge() {
    const r = (await this.db.query(`SELECT ${DB('d')} FROM (SELECT now() - created_at AS d FROM jobs WHERE status='open') t`)).rows[0];
    return { items: db_(r) };
  }
  /** Từ lúc có hợp đồng đến lúc có đánh giá đầu tiên. */
  async reviewDelay() {
    const r = (await this.db.query(`SELECT ${DB('d')} FROM (SELECT min(rv.created_at) - c.created_at AS d FROM contracts c JOIN reviews rv ON rv.contract_id=c.id GROUP BY c.id) t`)).rows[0];
    return { items: db_(r) };
  }
  /** Thời gian xử lý tranh chấp đã giải quyết. */
  async disputeResolution() {
    const r = (await this.db.query(`SELECT ${HB('d')} FROM (SELECT resolved_at - created_at AS d FROM disputes WHERE resolved_at IS NOT NULL) t`)).rows[0];
    return { items: hb(r) };
  }
  /** Số báo giá gửi mỗi tháng (12 tháng gần nhất, luôn đủ 12). */
  async proposalsMonthly() {
    const { rows } = await this.db.query(
      `SELECT to_char(m, 'YYYY-MM') AS month, (SELECT count(*)::int FROM proposals p WHERE date_trunc('month', p.created_at) = m) AS total
       FROM generate_series(date_trunc('month', now()) - interval '11 months', date_trunc('month', now()), interval '1 month') m ORDER BY 1`);
    return monthly(rows, (r) => ({ month: r.month, total: r.total }));
  }
  /** Điểm đánh giá trung bình toàn nền tảng theo tháng. */
  async ratingMonthly() {
    const { rows } = await this.db.query(
      `SELECT to_char(date_trunc('month', created_at), 'YYYY-MM') AS month, count(*)::int AS total, avg(rating) AS avg FROM reviews
       WHERE created_at >= date_trunc('month', now()) - interval '11 months' GROUP BY 1 ORDER BY 1`);
    return monthly(rows, (r) => ({ month: r.month, total: r.total, avg: round1(r.avg) }));
  }
  /** Hợp đồng mới mỗi tháng và phí trung bình (bps). */
  async contractsMonthly() {
    const { rows } = await this.db.query(
      `SELECT to_char(date_trunc('month', created_at), 'YYYY-MM') AS month, count(*)::int AS total, avg(platform_fee_bps) AS avg_bps FROM contracts
       WHERE created_at >= date_trunc('month', now()) - interval '11 months' GROUP BY 1 ORDER BY 1`);
    return monthly(rows, (r) => ({ month: r.month, total: r.total, avgBps: Math.round(num(r.avg_bps)) }));
  }
  /** Mức cạnh tranh của một kỹ năng: số việc, số báo giá, báo giá trung bình mỗi việc. */
  async skillPace(name: string) {
    const s = (await this.db.query(`SELECT id, name::text AS name FROM skills WHERE name=$1`, [name])).rows[0];
    if (!s) throw new NotFoundException('Không tìm thấy kỹ năng');
    const r = (await this.db.query(
      `SELECT count(*)::int AS jobs, count(*) FILTER (WHERE j.status='open')::int AS open_jobs, coalesce(sum((SELECT count(*) FROM proposals p WHERE p.job_id=j.id)), 0)::int AS proposals
       FROM job_skills js JOIN jobs j ON j.id=js.job_id WHERE js.skill_id=$1 AND j.status <> 'draft'`, [s.id])).rows[0];
    return { skill: s.name, jobs: r.jobs, openJobs: r.open_jobs, proposals: r.proposals, proposalsPerJob: r.jobs ? round1(r.proposals / r.jobs) : 0 };
  }
}

@Injectable()
export class TempoMeService {
  constructor(@Inject(PG) private db: Pool) {}
  private fl(u: AuthUser) { if (u.role !== 'freelancer') throw new ForbiddenException(); }
  private cl(u: AuthUser) { if (u.role !== 'client') throw new ForbiddenException(); }
  private any(u: AuthUser) { if (u.role !== 'client' && u.role !== 'freelancer') throw new ForbiddenException(); }
  private side(u: AuthUser) { return u.role === 'client' ? 'client_id' : 'freelancer_id'; }

  // ----- Cả hai vai trò -----
  /** Số ngày có gửi tin trong 30 ngày qua và chuỗi ngày liên tiếp gần nhất. */
  async activeDays(u: AuthUser) {
    this.any(u);
    const { rows } = await this.db.query(`SELECT DISTINCT (created_at AT TIME ZONE 'UTC')::date AS d FROM messages WHERE sender_id=$1 AND created_at >= now() - interval '30 days' ORDER BY 1 DESC`, [u.id]);
    const days = rows.map((r) => new Date(r.d).getTime());
    let streak = 0;
    const today = new Date(); const t0 = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
    for (let i = 0; i < 30; i++) { if (days.includes(t0 - i * 86400000)) streak++; else if (i > 0 || days.length) { if (i === 0) continue; break; } else break; }
    return { activeDays: rows.length, streak };
  }
  /** Thông báo chưa đọc theo tuổi. */
  async unreadAge(u: AuthUser) {
    this.any(u);
    const r = (await this.db.query(`SELECT ${HB('d')} FROM (SELECT now() - created_at AS d FROM notifications WHERE user_id=$1 AND read_at IS NULL) t`, [u.id])).rows[0];
    return { items: hb(r) };
  }
  async contractAge(u: AuthUser) {
    this.any(u);
    const r = (await this.db.query(`SELECT ${DB('d')} FROM (SELECT now() - created_at AS d FROM contracts WHERE ${this.side(u)}=$1 AND status='active') t`, [u.id])).rows[0];
    return { items: db_(r) };
  }
  /** Mốc thanh toán chưa xong theo hạn: quá hạn, trong 7 ngày, trong 30 ngày, xa hơn, chưa đặt hạn. Luôn đủ 5. */
  async milestonesDue(u: AuthUser) {
    this.any(u);
    const r = (await this.db.query(
      `SELECT count(*) FILTER (WHERE m.due_date < current_date)::int AS a, count(*) FILTER (WHERE m.due_date >= current_date AND m.due_date <= current_date + 7)::int AS b,
              count(*) FILTER (WHERE m.due_date > current_date + 7 AND m.due_date <= current_date + 30)::int AS c, count(*) FILTER (WHERE m.due_date > current_date + 30)::int AS d,
              count(*) FILTER (WHERE m.due_date IS NULL)::int AS e
       FROM milestones m JOIN contracts c ON c.id=m.contract_id WHERE c.${this.side(u)}=$1 AND m.status IN ('pending','funded','submitted')`, [u.id])).rows[0];
    return { items: [{ band: 'overdue', total: r.a }, { band: 'within_7d', total: r.b }, { band: 'within_30d', total: r.c }, { band: 'later', total: r.d }, { band: 'no_date', total: r.e }] };
  }
  async milestoneStatus(u: AuthUser) {
    this.any(u);
    const { rows } = await this.db.query(`SELECT m.status::text AS key, count(*)::int AS total FROM milestones m JOIN contracts c ON c.id=m.contract_id WHERE c.${this.side(u)}=$1 GROUP BY 1`, [u.id]);
    return { items: fill(MILESTONE_STATUS, rows).map((r) => ({ status: r.key, total: r.total })) };
  }
  async milestoneAmounts(u: AuthUser) {
    this.any(u);
    const r = (await this.db.query(`SELECT ${MONEY('m.amount')} FROM milestones m JOIN contracts c ON c.id=m.contract_id WHERE c.${this.side(u)}=$1`, [u.id])).rows[0];
    return { items: money(r) };
  }
  /** Đánh giá tôi đã viết và đã nhận. */
  async reviewsGivenReceived(u: AuthUser) {
    this.any(u);
    const r = (await this.db.query(
      `SELECT count(*) FILTER (WHERE author_id=$1)::int AS given, avg(rating) FILTER (WHERE author_id=$1) AS given_avg,
              count(*) FILTER (WHERE target_id=$1)::int AS received, avg(rating) FILTER (WHERE target_id=$1) AS received_avg FROM reviews WHERE author_id=$1 OR target_id=$1`, [u.id])).rows[0];
    return { given: r.given, givenAvg: r.given ? round1(r.given_avg) : null, received: r.received, receivedAvg: r.received ? round1(r.received_avg) : null };
  }
  /** Từ lúc có hợp đồng đến lúc tôi viết đánh giá. */
  async myReviewDelay(u: AuthUser) {
    this.any(u);
    const r = (await this.db.query(`SELECT ${DB('d')} FROM (SELECT rv.created_at - c.created_at AS d FROM reviews rv JOIN contracts c ON c.id=rv.contract_id WHERE rv.author_id=$1) t`, [u.id])).rows[0];
    return { items: db_(r) };
  }
  /** Thời gian xử lý các tranh chấp của tôi đã giải quyết. */
  async disputeResolution(u: AuthUser) {
    this.any(u);
    const r = (await this.db.query(
      `SELECT ${HB('d')} FROM (SELECT d.resolved_at - d.created_at AS d FROM disputes d JOIN milestones m ON m.id=d.milestone_id JOIN contracts c ON c.id=m.contract_id
       WHERE c.${this.side(u)}=$1 AND d.resolved_at IS NOT NULL) t`, [u.id])).rows[0];
    return { items: hb(r) };
  }
  /** Tệp của tôi theo loại (top 5). */
  async fileTypes(u: AuthUser) {
    this.any(u);
    const { rows } = await this.db.query(`SELECT content_type, count(*)::int AS files, coalesce(sum(size), 0)::bigint AS bytes FROM files WHERE owner_id=$1 GROUP BY content_type ORDER BY files DESC, content_type LIMIT 5`, [u.id]);
    return { items: rows.map((r) => ({ ...r, bytes: num(r.bytes) })) };
  }
  /** Từ lúc đăng ký đến hợp đồng đầu tiên. */
  async firstContract(u: AuthUser) {
    this.any(u);
    const r = (await this.db.query(
      `SELECT extract(day FROM now() - (SELECT created_at FROM users WHERE id=$1))::int AS age_days, min(created_at) AS first_at,
              extract(day FROM min(created_at) - (SELECT created_at FROM users WHERE id=$1))::int AS days_to_first FROM contracts WHERE ${this.side(u)}=$1`, [u.id])).rows[0];
    return { ageDays: r.age_days, firstContractAt: r.first_at, daysToFirst: r.days_to_first };
  }
  /** Số lần yêu cầu chỉnh sửa trên các mốc của tôi, luôn đủ 4 mức (0–3). */
  async revisionMix(u: AuthUser) {
    this.any(u);
    const { rows } = await this.db.query(`SELECT m.revision_count::int AS k, count(*)::int AS total FROM milestones m JOIN contracts c ON c.id=m.contract_id WHERE c.${this.side(u)}=$1 GROUP BY 1`, [u.id]);
    return { items: [0, 1, 2, 3].map((k) => ({ revisions: k, total: rows.find((r) => r.k === k)?.total ?? 0 })) };
  }

  // ----- Freelancer -----
  /** Báo giá đang chờ theo tuổi. */
  async pendingProposalAge(u: AuthUser) {
    this.fl(u);
    const r = (await this.db.query(`SELECT ${DB('d')} FROM (SELECT now() - created_at AS d FROM proposals WHERE freelancer_id=$1 AND status IN ('submitted','shortlisted')) t`, [u.id])).rows[0];
    return { items: db_(r) };
  }
  /** Thời gian từ báo giá đến được nhận của tôi. */
  async acceptDelay(u: AuthUser) {
    this.fl(u);
    const r = (await this.db.query(`SELECT ${HB('d')} FROM (SELECT c.created_at - p.created_at AS d FROM contracts c JOIN proposals p ON p.id=c.proposal_id WHERE c.freelancer_id=$1) t`, [u.id])).rows[0];
    return { items: hb(r) };
  }
  /** Giá theo giờ của tôi so với trung vị thị trường. */
  async rateVsMarket(u: AuthUser) {
    this.fl(u);
    const r = (await this.db.query(
      `SELECT (SELECT hourly_rate FROM freelancer_profiles WHERE user_id=$1) AS mine,
              percentile_cont(0.5) WITHIN GROUP (ORDER BY hourly_rate) AS median, count(*)::int AS peers
       FROM freelancer_profiles p JOIN users u ON u.id=p.user_id WHERE p.hourly_rate IS NOT NULL AND u.is_active AND u.anonymized_at IS NULL`, [u.id])).rows[0];
    const mine = r.mine == null ? null : num(r.mine);
    const median = r.median == null ? null : Math.round(num(r.median));
    return { mine, median, peers: r.peers, diffPct: mine != null && median ? round1(((mine - median) * 100) / median) : null };
  }
  /** Lời mời nhận được: đã báo giá hay chưa. */
  async inviteFollowUp(u: AuthUser) {
    this.fl(u);
    const r = (await this.db.query(
      `SELECT count(*)::int AS invites, count(*) FILTER (WHERE EXISTS (SELECT 1 FROM proposals p WHERE p.job_id=i.job_id AND p.freelancer_id=i.freelancer_id))::int AS answered
       FROM job_invites i WHERE i.freelancer_id=$1`, [u.id])).rows[0];
    return { invites: r.invites, answered: r.answered, pending: r.invites - r.answered };
  }
  /** Số việc đang mở theo từng kỹ năng của tôi (top 10). */
  async skillDemand(u: AuthUser) {
    this.fl(u);
    const { rows } = await this.db.query(
      `SELECT s.name::text AS name, count(DISTINCT j.id)::int AS open_jobs FROM freelancer_skills fs JOIN skills s ON s.id=fs.skill_id
       LEFT JOIN job_skills js ON js.skill_id=s.id LEFT JOIN jobs j ON j.id=js.job_id AND j.status='open'
       WHERE fs.freelancer_id=$1 GROUP BY s.name ORDER BY open_jobs DESC, s.name LIMIT 10`, [u.id]);
    return { items: rows.map((r) => ({ name: r.name, openJobs: r.open_jobs })) };
  }

  // ----- Khách hàng -----
  async openJobAge(u: AuthUser) {
    this.cl(u);
    const r = (await this.db.query(`SELECT ${DB('d')} FROM (SELECT now() - created_at AS d FROM jobs WHERE client_id=$1 AND status='open') t`, [u.id])).rows[0];
    return { items: db_(r) };
  }
  /** Từ lúc đăng việc đến báo giá đầu tiên trên các việc của tôi. */
  async firstProposal(u: AuthUser) {
    this.cl(u);
    const r = (await this.db.query(`SELECT ${HB('d')} FROM (SELECT min(p.created_at) - j.created_at AS d FROM jobs j JOIN proposals p ON p.job_id=j.id WHERE j.client_id=$1 GROUP BY j.id) t`, [u.id])).rows[0];
    return { items: hb(r) };
  }
  /** Thời gian tôi nhận báo giá (từ lúc gửi đến lúc có hợp đồng). */
  async hireDelay(u: AuthUser) {
    this.cl(u);
    const r = (await this.db.query(`SELECT ${HB('d')} FROM (SELECT c.created_at - p.created_at AS d FROM contracts c JOIN proposals p ON p.id=c.proposal_id WHERE c.client_id=$1) t`, [u.id])).rows[0];
    return { items: hb(r) };
  }
  async jobStatus(u: AuthUser) {
    this.cl(u);
    const { rows } = await this.db.query(`SELECT status::text AS key, count(*)::int AS total FROM jobs WHERE client_id=$1 GROUP BY 1`, [u.id]);
    return { items: fill(JOB_STATUS, rows).map((r) => ({ status: r.key, total: r.total })) };
  }
  /** Báo giá đang chờ tôi trả lời: tổng và số đã quá 3 ngày. */
  async proposalBacklog(u: AuthUser) {
    this.cl(u);
    const r = (await this.db.query(
      `SELECT count(*)::int AS waiting, count(*) FILTER (WHERE p.created_at < now() - interval '3 days')::int AS stale, coalesce(max(extract(day FROM now() - p.created_at)), 0)::int AS oldest_days
       FROM proposals p JOIN jobs j ON j.id=p.job_id WHERE j.client_id=$1 AND j.status='open' AND p.status IN ('submitted','shortlisted')`, [u.id])).rows[0];
    return { waiting: r.waiting, stale: r.stale, oldestDays: r.oldest_days };
  }
}

@Injectable()
export class TempoAdminService {
  constructor(@Inject(PG) private db: Pool) {}
  async jobStatus() {
    const { rows } = await this.db.query(`SELECT status::text AS key, count(*)::int AS total FROM jobs GROUP BY 1`);
    return { items: fill(JOB_STATUS, rows).map((r) => ({ status: r.key, total: r.total })) };
  }
  async kycStatus() {
    const { rows } = await this.db.query(`SELECT kyc_status::text AS key, count(*)::int AS total FROM users WHERE role <> 'admin' GROUP BY 1`);
    return { items: fill(KYC, rows).map((r) => ({ status: r.key, total: r.total })) };
  }
  async openJobAge() {
    const r = (await this.db.query(`SELECT ${DB('d')} FROM (SELECT now() - created_at AS d FROM jobs WHERE status='open') t`)).rows[0];
    return { items: db_(r) };
  }
  async pendingProposalAge() {
    const r = (await this.db.query(`SELECT ${DB('d')} FROM (SELECT now() - created_at AS d FROM proposals WHERE status IN ('submitted','shortlisted')) t`)).rows[0];
    return { items: db_(r) };
  }
  async openDisputeAge() {
    const r = (await this.db.query(`SELECT ${HB('d')} FROM (SELECT now() - created_at AS d FROM disputes WHERE status IN ('open','under_review')) t`)).rows[0];
    return { items: hb(r) };
  }
  /** Phiên đăng nhập: còn hiệu lực, đã thu hồi, đã hết hạn. */
  async sessions() {
    const r = (await this.db.query(
      `SELECT count(*) FILTER (WHERE revoked_at IS NULL AND expires_at > now())::int AS live, count(*) FILTER (WHERE revoked_at IS NOT NULL)::int AS revoked,
              count(*) FILTER (WHERE revoked_at IS NULL AND expires_at <= now())::int AS expired FROM sessions`)).rows[0];
    return { live: r.live, revoked: r.revoked, expired: r.expired };
  }
  /** Yêu cầu dữ liệu theo loại và trạng thái; luôn đủ 4 loại. */
  async dataRequests() {
    const { rows } = await this.db.query(`SELECT kind AS key, count(*)::int AS total, count(*) FILTER (WHERE status='pending')::int AS pending FROM data_requests GROUP BY 1`);
    return { items: ['export', 'delete', 'restrict', 'rectify'].map((k) => ({ kind: k, total: rows.find((r) => r.key === k)?.total ?? 0, pending: rows.find((r) => r.key === k)?.pending ?? 0 })) };
  }
  /** Báo cáo vi phạm theo trạng thái, luôn đủ 3. */
  async reportStatus() {
    const { rows } = await this.db.query(`SELECT status AS key, count(*)::int AS total FROM reports GROUP BY 1`);
    return { items: fill(['open', 'resolved', 'dismissed'], rows).map((r) => ({ status: r.key, total: r.total })) };
  }
  /** Thời gian xử lý báo cáo vi phạm đã xong. */
  async reportResolution() {
    const r = (await this.db.query(`SELECT ${HB('d')} FROM (SELECT resolved_at - created_at AS d FROM reports WHERE resolved_at IS NOT NULL) t`)).rows[0];
    return { items: hb(r) };
  }
  /** Đăng ký mới mỗi tuần (8 tuần gần nhất, luôn đủ 8). */
  async signupsWeekly() {
    const { rows } = await this.db.query(
      `SELECT to_char(w, 'YYYY-MM-DD') AS week, (SELECT count(*)::int FROM users u WHERE u.role <> 'admin' AND date_trunc('week', u.created_at) = w) AS total
       FROM generate_series(date_trunc('week', now()) - interval '7 weeks', date_trunc('week', now()), interval '1 week') w ORDER BY 1`);
    return monthly(rows, (r) => ({ week: r.week, total: r.total }));
  }
}

@Controller()
export class TempoPublicController {
  constructor(private s: TempoPublicService) {}
  @Get('market/timing/first-proposal') a() { return this.s.firstProposal(); }
  @Get('market/timing/proposal-to-accept') b() { return this.s.proposalToAccept(); }
  @Get('market/timing/active-contract-age') c() { return this.s.activeContractAge(); }
  @Get('market/timing/open-job-age') d() { return this.s.openJobAge(); }
  @Get('market/timing/review-delay') e() { return this.s.reviewDelay(); }
  @Get('market/timing/dispute-resolution') f() { return this.s.disputeResolution(); }
  @Get('market/timing/proposals-monthly') g() { return this.s.proposalsMonthly(); }
  @Get('market/timing/rating-monthly') h() { return this.s.ratingMonthly(); }
  @Get('market/timing/contracts-monthly') i() { return this.s.contractsMonthly(); }
  @Get('skills/:name/pace') j(@Param('name') n: string) { return this.s.skillPace(n); }
}

@Controller()
@UseGuards(AuthGuard)
export class TempoMeController {
  constructor(private s: TempoMeService) {}
  @Get('me/pace/active-days') a(@CurrentUser() u: AuthUser) { return this.s.activeDays(u); }
  @Get('me/pace/unread-age') b(@CurrentUser() u: AuthUser) { return this.s.unreadAge(u); }
  @Get('me/pace/contract-age') c(@CurrentUser() u: AuthUser) { return this.s.contractAge(u); }
  @Get('me/pace/milestones-due') d(@CurrentUser() u: AuthUser) { return this.s.milestonesDue(u); }
  @Get('me/pace/milestone-status') e(@CurrentUser() u: AuthUser) { return this.s.milestoneStatus(u); }
  @Get('me/pace/milestone-amounts') f(@CurrentUser() u: AuthUser) { return this.s.milestoneAmounts(u); }
  @Get('me/pace/reviews-given-received') g(@CurrentUser() u: AuthUser) { return this.s.reviewsGivenReceived(u); }
  @Get('me/pace/review-delay') h(@CurrentUser() u: AuthUser) { return this.s.myReviewDelay(u); }
  @Get('me/pace/dispute-resolution') i(@CurrentUser() u: AuthUser) { return this.s.disputeResolution(u); }
  @Get('me/pace/file-types') j(@CurrentUser() u: AuthUser) { return this.s.fileTypes(u); }
  @Get('me/pace/first-contract') k(@CurrentUser() u: AuthUser) { return this.s.firstContract(u); }
  @Get('me/pace/revisions') l(@CurrentUser() u: AuthUser) { return this.s.revisionMix(u); }
  @Get('me/pace/pending-proposal-age') m(@CurrentUser() u: AuthUser) { return this.s.pendingProposalAge(u); }
  @Get('me/pace/accept-delay') n(@CurrentUser() u: AuthUser) { return this.s.acceptDelay(u); }
  @Get('me/pace/rate-vs-market') o(@CurrentUser() u: AuthUser) { return this.s.rateVsMarket(u); }
  @Get('me/pace/invite-follow-up') p(@CurrentUser() u: AuthUser) { return this.s.inviteFollowUp(u); }
  @Get('me/pace/skill-demand') q(@CurrentUser() u: AuthUser) { return this.s.skillDemand(u); }
  @Get('me/pace/open-job-age') r(@CurrentUser() u: AuthUser) { return this.s.openJobAge(u); }
  @Get('me/pace/first-proposal') t(@CurrentUser() u: AuthUser) { return this.s.firstProposal(u); }
  @Get('me/pace/hire-delay') v(@CurrentUser() u: AuthUser) { return this.s.hireDelay(u); }
  @Get('me/pace/job-status') w(@CurrentUser() u: AuthUser) { return this.s.jobStatus(u); }
  @Get('me/pace/proposal-backlog') x(@CurrentUser() u: AuthUser) { return this.s.proposalBacklog(u); }
}

@Controller('admin')
@UseGuards(AuthGuard)
@Roles('admin')
export class TempoAdminController {
  constructor(private s: TempoAdminService) {}
  @Get('timing/job-status') a() { return this.s.jobStatus(); }
  @Get('timing/kyc-status') b() { return this.s.kycStatus(); }
  @Get('timing/open-job-age') c() { return this.s.openJobAge(); }
  @Get('timing/pending-proposal-age') d() { return this.s.pendingProposalAge(); }
  @Get('timing/open-dispute-age') e() { return this.s.openDisputeAge(); }
  @Get('timing/sessions') f() { return this.s.sessions(); }
  @Get('timing/data-requests') g() { return this.s.dataRequests(); }
  @Get('timing/report-status') h() { return this.s.reportStatus(); }
  @Get('timing/report-resolution') i() { return this.s.reportResolution(); }
  @Get('timing/signups-weekly') j() { return this.s.signupsWeekly(); }
}

@Module({
  providers: [TempoPublicService, TempoMeService, TempoAdminService],
  controllers: [TempoPublicController, TempoMeController, TempoAdminController],
})
export class TempoModule {}
