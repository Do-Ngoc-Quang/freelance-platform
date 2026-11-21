import { Controller, ForbiddenException, Get, Inject, Injectable, Module, NotFoundException, Param, UseGuards } from '@nestjs/common';
import { Pool } from 'pg';
import { PG } from '../db';
import { AuthGuard, AuthUser, CurrentUser, Roles } from '../auth';

/** Đợt 20 — bức tranh phân bổ: giờ trong ngày, thứ trong tuần, dải kích cỡ, cơ cấu. Chỉ đọc, không đổi schema, không ghi sổ cái. */

const num = (v: unknown) => Number(v ?? 0);
const TZ = `'Asia/Ho_Chi_Minh'`;
const MONEY = (c: string) => `count(*) FILTER (WHERE ${c} < 5000000)::int AS a, count(*) FILTER (WHERE ${c} >= 5000000 AND ${c} < 20000000)::int AS b,
  count(*) FILTER (WHERE ${c} >= 20000000 AND ${c} < 50000000)::int AS c, count(*) FILTER (WHERE ${c} >= 50000000)::int AS d`;
const money = (r: Record<string, number>) => ({ items: [{ band: 'under_5m', total: r.a }, { band: '5m_20m', total: r.b }, { band: '20m_50m', total: r.c }, { band: 'over_50m', total: r.d }] });
/** Bốn dải theo ngưỡng tuỳ ý (3 ngưỡng). */
const BANDS = (c: string, t: [number, number, number]) => `count(*) FILTER (WHERE ${c} < ${t[0]})::int AS a, count(*) FILTER (WHERE ${c} >= ${t[0]} AND ${c} < ${t[1]})::int AS b,
  count(*) FILTER (WHERE ${c} >= ${t[1]} AND ${c} < ${t[2]})::int AS c, count(*) FILTER (WHERE ${c} >= ${t[2]})::int AS d`;
const bands = (names: [string, string, string, string], r: Record<string, number>) => ({ items: [{ band: names[0], total: r.a }, { band: names[1], total: r.b }, { band: names[2], total: r.c }, { band: names[3], total: r.d }] });
const LEN = ['under_200', '200_500', '500_1000', 'over_1000'] as [string, string, string, string];
const TITLE = ['under_20', '20_50', '50_100', 'over_100'] as [string, string, string, string];
const FEE = ['zero', 'under_5pct', '5_10pct', 'over_10pct'] as [string, string, string, string];
const SIZE = ['under_100kb', '100kb_1mb', '1mb_5mb', 'over_5mb'] as [string, string, string, string];
const MS = ['one', 'two', 'three_four', 'five_plus'] as [string, string, string, string];
const ROLE = ['client', 'freelancer', 'admin'];
const SIZE_B: [number, number, number] = [102400, 1048576, 5242880];

@Injectable()
class Q {
  constructor(@Inject(PG) public db: Pool) {}
  /** 24 giờ (giờ Việt Nam), luôn đủ 24. `t` là bảng, `c` là cột thời gian, `w` là điều kiện. */
  async hours(t: string, c: string, w = 'true', p: unknown[] = []) {
    const { rows } = await this.db.query(`SELECT h, (SELECT count(*)::int FROM ${t} x WHERE (${w.replace(/\bx\./g, 'x.')}) AND extract(hour FROM x.${c} AT TIME ZONE ${TZ})::int = h) AS total FROM generate_series(0,23) h ORDER BY 1`, p);
    return { items: rows.map((r) => ({ hour: r.h, total: r.total })) };
  }
  /** 7 thứ (1 = thứ hai … 7 = chủ nhật), luôn đủ 7. */
  async weekdays(t: string, c: string, w = 'true', p: unknown[] = []) {
    const { rows } = await this.db.query(`SELECT d, (SELECT count(*)::int FROM ${t} x WHERE (${w}) AND extract(isodow FROM x.${c} AT TIME ZONE ${TZ})::int = d) AS total FROM generate_series(1,7) d ORDER BY 1`, p);
    return { items: rows.map((r) => ({ weekday: r.d, total: r.total })) };
  }
  /** 12 tháng gần nhất, luôn đủ 12. */
  async months(t: string, c: string, w = 'true', p: unknown[] = []) {
    const { rows } = await this.db.query(
      `SELECT to_char(m,'YYYY-MM') AS month, (SELECT count(*)::int FROM ${t} x WHERE (${w}) AND date_trunc('month', x.${c}) = m) AS total
       FROM generate_series(date_trunc('month', now()) - interval '11 months', date_trunc('month', now()), interval '1 month') m ORDER BY 1`, p);
    return { items: rows.map((r) => ({ month: r.month, total: r.total })) };
  }
  async one(sql: string, p: unknown[] = []) { return (await this.db.query(sql, p)).rows[0]; }
  async rows(sql: string, p: unknown[] = []) { return (await this.db.query(sql, p)).rows; }
}

@Injectable()
export class MosaicPublicService {
  constructor(private q: Q) {}
  jobHours() { return this.q.hours('jobs', 'created_at', `x.status <> 'draft'`); }
  proposalHours() { return this.q.hours('proposals', 'created_at'); }
  messageHours() { return this.q.hours('messages', 'created_at'); }
  jobWeekdays() { return this.q.weekdays('jobs', 'created_at', `x.status <> 'draft'`); }
  contractWeekdays() { return this.q.weekdays('contracts', 'created_at'); }
  reviewWeekdays() { return this.q.weekdays('reviews', 'created_at'); }
  async feeBands() { return bands(FEE, await this.q.one(`SELECT ${BANDS('platform_fee_bps', [1, 500, 1000])} FROM contracts`)); }
  async contractSize() { return money(await this.q.one(`SELECT ${MONEY('t')} FROM (SELECT coalesce(sum(m.amount),0) AS t FROM contracts c LEFT JOIN milestones m ON m.contract_id=c.id GROUP BY c.id) s`)); }
  async milestonesPerContract() { return bands(MS, await this.q.one(`SELECT ${BANDS('n', [2, 3, 5])} FROM (SELECT count(m.id) AS n FROM contracts c LEFT JOIN milestones m ON m.contract_id=c.id GROUP BY c.id) s`)); }
  async jobTitleLength() { return bands(TITLE, await this.q.one(`SELECT ${BANDS('length(title)', [20, 50, 100])} FROM jobs WHERE status <> 'draft'`)); }
  async coverLength() { return bands(LEN, await this.q.one(`SELECT ${BANDS('length(cover_letter)', [200, 500, 1000])} FROM proposals`)); }
  /** Cơ cấu người làm có kỹ năng: theo trạng thái sẵn sàng và mức giá trung bình. */
  async skillMix(name: string) {
    const s = (await this.q.rows(`SELECT id, name::text AS name FROM skills WHERE name=$1`, [name]))[0];
    if (!s) throw new NotFoundException('Không tìm thấy kỹ năng');
    const rows = await this.q.rows(`SELECT fp.availability AS key, count(*)::int AS total FROM freelancer_skills fs JOIN freelancer_profiles fp ON fp.user_id=fs.freelancer_id WHERE fs.skill_id=$1 GROUP BY 1`, [s.id]);
    const r = await this.q.one(`SELECT count(*)::int AS n, avg(fp.hourly_rate) AS avg_rate FROM freelancer_skills fs JOIN freelancer_profiles fp ON fp.user_id=fs.freelancer_id WHERE fs.skill_id=$1`, [s.id]);
    return { skill: s.name, freelancers: r.n, avgRate: Math.round(num(r.avg_rate)), availability: ['available', 'busy', 'away'].map((k) => ({ availability: k, total: rows.find((x) => x.key === k)?.total ?? 0 })) };
  }
}

@Injectable()
export class MosaicMeService {
  constructor(private q: Q) {}
  private fl(u: AuthUser) { if (u.role !== 'freelancer') throw new ForbiddenException(); }
  private cl(u: AuthUser) { if (u.role !== 'client') throw new ForbiddenException(); }
  private any(u: AuthUser) { if (u.role !== 'client' && u.role !== 'freelancer') throw new ForbiddenException(); }
  private side(u: AuthUser) { return u.role === 'client' ? 'client_id' : 'freelancer_id'; }
  private other(u: AuthUser) { return u.role === 'client' ? 'freelancer_id' : 'client_id'; }

  // ----- Cả hai vai trò -----
  hours(u: AuthUser) { this.any(u); return this.q.hours('messages', 'created_at', 'x.sender_id=$1', [u.id]); }
  weekdays(u: AuthUser) { this.any(u); return this.q.weekdays('messages', 'created_at', 'x.sender_id=$1', [u.id]); }
  messagesMonthly(u: AuthUser) { this.any(u); return this.q.months('messages', 'created_at', 'x.sender_id=$1', [u.id]); }
  async contractValue(u: AuthUser) {
    this.any(u);
    return money(await this.q.one(`SELECT ${MONEY('t')} FROM (SELECT coalesce(sum(m.amount),0) AS t FROM contracts c LEFT JOIN milestones m ON m.contract_id=c.id WHERE c.${this.side(u)}=$1 GROUP BY c.id) s`, [u.id]));
  }
  async milestonesPerContract(u: AuthUser) {
    this.any(u);
    return bands(MS, await this.q.one(`SELECT ${BANDS('n', [2, 3, 5])} FROM (SELECT count(m.id) AS n FROM contracts c LEFT JOIN milestones m ON m.contract_id=c.id WHERE c.${this.side(u)}=$1 GROUP BY c.id) s`, [u.id]));
  }
  /** Số đối tác khác nhau và số đối tác đã hợp tác từ 2 hợp đồng trở lên. */
  async counterparties(u: AuthUser) {
    this.any(u);
    const r = await this.q.one(`SELECT count(*)::int AS partners, count(*) FILTER (WHERE n >= 2)::int AS repeat FROM (SELECT ${this.other(u)}, count(*) AS n FROM contracts WHERE ${this.side(u)}=$1 GROUP BY 1) s`, [u.id]);
    return { partners: r.partners, repeat: r.repeat };
  }
  async notificationTypes(u: AuthUser) {
    this.any(u);
    return { items: await this.q.rows(`SELECT type, count(*)::int AS total, count(*) FILTER (WHERE read_at IS NULL)::int AS unread FROM notifications WHERE user_id=$1 GROUP BY type ORDER BY total DESC, type LIMIT 5`, [u.id]) };
  }
  async fileSizes(u: AuthUser) {
    this.any(u);
    return bands(SIZE, await this.q.one(`SELECT ${BANDS('size', SIZE_B)} FROM files WHERE owner_id=$1`, [u.id]));
  }
  private async stars(col: string, u: AuthUser) {
    this.any(u);
    const rows = await this.q.rows(`SELECT rating::int AS k, count(*)::int AS total FROM reviews WHERE ${col}=$1 GROUP BY 1`, [u.id]);
    return { items: [1, 2, 3, 4, 5].map((k) => ({ rating: k, total: rows.find((r) => r.k === k)?.total ?? 0 })) };
  }
  starsGiven(u: AuthUser) { return this.stars('author_id', u); }
  starsReceived(u: AuthUser) { return this.stars('target_id', u); }

  // ----- Freelancer -----
  /** Giá báo so với ngân sách tối đa của việc: dưới 50%, 50–80%, 80–100%, trên 100%. */
  async bidVsBudget(u: AuthUser) {
    this.fl(u);
    return bands(['under_50pct', '50_80pct', '80_100pct', 'over_100pct'], await this.q.one(
      `SELECT ${BANDS('ratio', [50, 80, 101])} FROM (SELECT p.bid_amount * 100.0 / j.budget_max AS ratio FROM proposals p JOIN jobs j ON j.id=p.job_id WHERE p.freelancer_id=$1 AND j.budget_max > 0) s`, [u.id]));
  }
  /** Độ dài thư xin việc và số báo giá được nhận ở mỗi dải. */
  async coverOutcome(u: AuthUser) {
    this.fl(u);
    const r = await this.q.one(
      `SELECT ${BANDS('l', [200, 500, 1000])},
              count(*) FILTER (WHERE l < 200 AND ok)::int AS oa, count(*) FILTER (WHERE l >= 200 AND l < 500 AND ok)::int AS ob,
              count(*) FILTER (WHERE l >= 500 AND l < 1000 AND ok)::int AS oc, count(*) FILTER (WHERE l >= 1000 AND ok)::int AS od
       FROM (SELECT length(cover_letter) AS l, status='accepted' AS ok FROM proposals WHERE freelancer_id=$1) s`, [u.id]);
    return { items: LEN.map((band, i) => ({ band, total: r['abcd'[i]], accepted: r['o' + 'abcd'[i]] })) };
  }
  async proposalStatus(u: AuthUser) {
    this.fl(u);
    const rows = await this.q.rows(`SELECT status::text AS k, count(*)::int AS total FROM proposals WHERE freelancer_id=$1 GROUP BY 1`, [u.id]);
    return { items: ['submitted', 'shortlisted', 'accepted', 'rejected', 'withdrawn'].map((k) => ({ status: k, total: rows.find((r) => r.k === k)?.total ?? 0 })) };
  }
  proposalWeekdays(u: AuthUser) { this.fl(u); return this.q.weekdays('proposals', 'created_at', 'x.freelancer_id=$1', [u.id]); }
  proposalHours(u: AuthUser) { this.fl(u); return this.q.hours('proposals', 'created_at', 'x.freelancer_id=$1', [u.id]); }
  invitesMonthly(u: AuthUser) { this.fl(u); return this.q.months('job_invites', 'created_at', 'x.freelancer_id=$1', [u.id]); }

  // ----- Client -----
  async budgetBands(u: AuthUser) {
    this.cl(u);
    return money(await this.q.one(`SELECT ${MONEY('budget_max')} FROM jobs WHERE client_id=$1 AND budget_max IS NOT NULL`, [u.id]));
  }
  jobsMonthly(u: AuthUser) { this.cl(u); return this.q.months('jobs', 'created_at', 'x.client_id=$1', [u.id]); }
  jobWeekdays(u: AuthUser) { this.cl(u); return this.q.weekdays('jobs', 'created_at', 'x.client_id=$1', [u.id]); }
  contractsMonthly(u: AuthUser) { this.cl(u); return this.q.months('contracts', 'created_at', 'x.client_id=$1', [u.id]); }
  /** Số báo giá trên mỗi việc của tôi: 0, 1–4, 5–9, 10 trở lên. */
  async proposalsPerJob(u: AuthUser) {
    this.cl(u);
    return bands(['none', '1_4', '5_9', '10_plus'], await this.q.one(`SELECT ${BANDS('n', [1, 5, 10])} FROM (SELECT count(p.id) AS n FROM jobs j LEFT JOIN proposals p ON p.job_id=j.id WHERE j.client_id=$1 AND j.status <> 'draft' GROUP BY j.id) s`, [u.id]));
  }
  async topSkills(u: AuthUser) {
    this.cl(u);
    return { items: await this.q.rows(`SELECT s.name::text AS skill, count(*)::int AS jobs FROM jobs j JOIN job_skills js ON js.job_id=j.id JOIN skills s ON s.id=js.skill_id WHERE j.client_id=$1 GROUP BY 1 ORDER BY jobs DESC, skill LIMIT 5`, [u.id]) };
  }
}

@Injectable()
export class MosaicAdminService {
  constructor(private q: Q) {}
  signupHours() { return this.q.hours('users', 'created_at'); }
  signupWeekdays() { return this.q.weekdays('users', 'created_at'); }
  async signupCountries() { return { items: await this.q.rows(`SELECT country_code::text AS country, count(*)::int AS total FROM users GROUP BY 1 ORDER BY total DESC, country LIMIT 10`) }; }
  async roles() {
    const rows = await this.q.rows(`SELECT role::text AS k, count(*)::int AS total FROM users GROUP BY 1`);
    return { items: ROLE.map((k) => ({ role: k, total: rows.find((r) => r.k === k)?.total ?? 0 })) };
  }
  async feeBands() { return bands(FEE, await this.q.one(`SELECT ${BANDS('platform_fee_bps', [1, 500, 1000])} FROM contracts`)); }
  async auditActions() { return { items: await this.q.rows(`SELECT action, count(*)::int AS total FROM audit_log GROUP BY 1 ORDER BY total DESC, action LIMIT 10`) }; }
  /** Độ trễ phát sự kiện outbox (giờ/ngày) và số sự kiện chưa phát. */
  async outboxLag() {
    const r = await this.q.one(
      `SELECT count(*) FILTER (WHERE published_at IS NULL)::int AS pending,
              count(*) FILTER (WHERE d < interval '1 second')::int AS a, count(*) FILTER (WHERE d >= interval '1 second' AND d < interval '1 minute')::int AS b,
              count(*) FILTER (WHERE d >= interval '1 minute' AND d < interval '1 hour')::int AS c, count(*) FILTER (WHERE d >= interval '1 hour')::int AS d
       FROM (SELECT published_at, published_at - created_at AS d FROM outbox) s`);
    return { pending: r.pending, ...bands(['under_1s', '1s_1m', '1m_1h', 'over_1h'], r) };
  }
  async fileSizes() { return bands(SIZE, await this.q.one(`SELECT ${BANDS('size', SIZE_B)} FROM files`)); }
  async notificationReadMonthly() {
    const { rows } = await this.q.db.query(
      `SELECT to_char(m,'YYYY-MM') AS month, (SELECT count(*)::int FROM notifications n WHERE date_trunc('month', n.created_at)=m) AS total,
              (SELECT count(*)::int FROM notifications n WHERE date_trunc('month', n.created_at)=m AND n.read_at IS NOT NULL) AS read
       FROM generate_series(date_trunc('month', now()) - interval '11 months', date_trunc('month', now()), interval '1 month') m ORDER BY 1`);
    return { items: rows.map((r) => ({ month: r.month, total: r.total, read: r.read })) };
  }
}

@Controller()
export class MosaicPublicController {
  constructor(private s: MosaicPublicService) {}
  @Get('market/mix/job-hours') a() { return this.s.jobHours(); }
  @Get('market/mix/proposal-hours') b() { return this.s.proposalHours(); }
  @Get('market/mix/message-hours') c() { return this.s.messageHours(); }
  @Get('market/mix/job-weekdays') d() { return this.s.jobWeekdays(); }
  @Get('market/mix/contract-weekdays') e() { return this.s.contractWeekdays(); }
  @Get('market/mix/review-weekdays') f() { return this.s.reviewWeekdays(); }
  @Get('market/mix/fee-bands') g() { return this.s.feeBands(); }
  @Get('market/mix/contract-size') h() { return this.s.contractSize(); }
  @Get('market/mix/milestones-per-contract') i() { return this.s.milestonesPerContract(); }
  @Get('market/mix/job-title-length') j() { return this.s.jobTitleLength(); }
  @Get('market/mix/cover-length') k() { return this.s.coverLength(); }
  @Get('skills/:name/mix') l(@Param('name') n: string) { return this.s.skillMix(n); }
}

@Controller()
@UseGuards(AuthGuard)
export class MosaicMeController {
  constructor(private s: MosaicMeService) {}
  @Get('me/mix/hours') a(@CurrentUser() u: AuthUser) { return this.s.hours(u); }
  @Get('me/mix/weekdays') b(@CurrentUser() u: AuthUser) { return this.s.weekdays(u); }
  @Get('me/mix/messages-monthly') c(@CurrentUser() u: AuthUser) { return this.s.messagesMonthly(u); }
  @Get('me/mix/contract-value') d(@CurrentUser() u: AuthUser) { return this.s.contractValue(u); }
  @Get('me/mix/milestones-per-contract') e(@CurrentUser() u: AuthUser) { return this.s.milestonesPerContract(u); }
  @Get('me/mix/counterparties') f(@CurrentUser() u: AuthUser) { return this.s.counterparties(u); }
  @Get('me/mix/notification-types') g(@CurrentUser() u: AuthUser) { return this.s.notificationTypes(u); }
  @Get('me/mix/file-sizes') h(@CurrentUser() u: AuthUser) { return this.s.fileSizes(u); }
  @Get('me/mix/stars-given') i(@CurrentUser() u: AuthUser) { return this.s.starsGiven(u); }
  @Get('me/mix/stars-received') j(@CurrentUser() u: AuthUser) { return this.s.starsReceived(u); }
  @Get('me/mix/bid-vs-budget') k(@CurrentUser() u: AuthUser) { return this.s.bidVsBudget(u); }
  @Get('me/mix/cover-outcome') l(@CurrentUser() u: AuthUser) { return this.s.coverOutcome(u); }
  @Get('me/mix/proposal-status') m(@CurrentUser() u: AuthUser) { return this.s.proposalStatus(u); }
  @Get('me/mix/proposal-weekdays') n(@CurrentUser() u: AuthUser) { return this.s.proposalWeekdays(u); }
  @Get('me/mix/proposal-hours') o(@CurrentUser() u: AuthUser) { return this.s.proposalHours(u); }
  @Get('me/mix/invites-monthly') p(@CurrentUser() u: AuthUser) { return this.s.invitesMonthly(u); }
  @Get('me/mix/budget-bands') q(@CurrentUser() u: AuthUser) { return this.s.budgetBands(u); }
  @Get('me/mix/jobs-monthly') r(@CurrentUser() u: AuthUser) { return this.s.jobsMonthly(u); }
  @Get('me/mix/job-weekdays') t(@CurrentUser() u: AuthUser) { return this.s.jobWeekdays(u); }
  @Get('me/mix/contracts-monthly') v(@CurrentUser() u: AuthUser) { return this.s.contractsMonthly(u); }
  @Get('me/mix/proposals-per-job') w(@CurrentUser() u: AuthUser) { return this.s.proposalsPerJob(u); }
  @Get('me/mix/top-skills') x(@CurrentUser() u: AuthUser) { return this.s.topSkills(u); }
}

@Controller('admin')
@UseGuards(AuthGuard)
@Roles('admin')
export class MosaicAdminController {
  constructor(private s: MosaicAdminService) {}
  @Get('mix/signup-hours') a() { return this.s.signupHours(); }
  @Get('mix/signup-weekdays') b() { return this.s.signupWeekdays(); }
  @Get('mix/signup-countries') c() { return this.s.signupCountries(); }
  @Get('mix/roles') d() { return this.s.roles(); }
  @Get('mix/fee-bands') e() { return this.s.feeBands(); }
  @Get('mix/audit-actions') f() { return this.s.auditActions(); }
  @Get('mix/outbox-lag') g() { return this.s.outboxLag(); }
  @Get('mix/file-sizes') h() { return this.s.fileSizes(); }
  @Get('mix/notification-read-monthly') i() { return this.s.notificationReadMonthly(); }
}

@Module({
  providers: [Q, MosaicPublicService, MosaicMeService, MosaicAdminService],
  controllers: [MosaicPublicController, MosaicMeController, MosaicAdminController],
})
export class MosaicModule {}
