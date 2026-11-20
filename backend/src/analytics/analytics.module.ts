import { BadRequestException, Controller, Delete, ForbiddenException, Get, HttpCode, Header, Inject, Injectable, Module, NotFoundException, Param, ParseUUIDPipe, Query, UseGuards } from '@nestjs/common';
import { Pool } from 'pg';
import { PG } from '../db';
import { AuthGuard, AuthUser, CurrentUser, Roles } from '../auth';
import { csvCell } from '../contracts';

const clamp = (v: unknown, def: number, max: number) => Math.min(Math.max(Number(v) || def, 1), max);
const csv = (head: string[], lines: unknown[][]) => '﻿' + [head, ...lines].map((l) => l.map(csvCell).join(',')).join('\r\n') + '\r\n';
const own = (role: string) => (role === 'client' ? 'c.client_id=$1' : 'c.freelancer_id=$1');

/** Số liệu cá nhân (chỉ đọc, suy ra từ dữ liệu có sẵn): hạn giai đoạn, giao dịch, đánh giá chờ, tranh chấp, thống kê báo giá/việc. */
@Injectable()
export class PersonalAnalyticsService {
  constructor(@Inject(PG) private db: Pool) {}

  /** Giai đoạn có hạn trong `days` ngày tới (và quá hạn), của hợp đồng đang chạy. */
  async deadlines(u: AuthUser, days = 14) {
    const n = clamp(days, 14, 90);
    const { rows } = await this.db.query(
      `SELECT m.id AS milestone_id, m.title, m.amount::bigint AS amount, m.status, m.due_date, c.id AS contract_id, j.title AS job_title,
              (m.due_date < current_date) AS overdue
       FROM milestones m JOIN contracts c ON c.id=m.contract_id JOIN jobs j ON j.id=c.job_id
       WHERE (c.client_id=$1 OR c.freelancer_id=$1) AND c.status IN ('active','disputed')
         AND m.status IN ('pending','funded','submitted') AND m.due_date IS NOT NULL AND m.due_date <= current_date + $2::int
       ORDER BY m.due_date, m.position LIMIT 100`, [u.id, n]);
    return { days: n, overdue: rows.filter((r) => r.overdue).length, items: rows.map((r) => ({ ...r, amount: Number(r.amount) })) };
  }

  /** Bút toán sổ cái liên quan đến mình, mới nhất trước, phân trang theo id. */
  async transactions(u: AuthUser, limit = 30, cursor?: string) {
    if (u.role !== 'client' && u.role !== 'freelancer') throw new BadRequestException('Chỉ khách hàng và freelancer có giao dịch');
    if (cursor && !/^\d{1,18}$/.test(cursor)) throw new BadRequestException('cursor không hợp lệ');
    const n = clamp(limit, 30, 100);
    const accs = u.role === 'client' ? ['client', 'refund'] : ['freelancer', 'platform_fee'];
    const { rows } = await this.db.query(
      `SELECT l.id, l.created_at, l.account, l.amount::bigint AS amount, l.currency, m.title AS milestone_title, j.title AS job_title, c.id AS contract_id
       FROM ledger_entries l JOIN milestones m ON m.id=l.milestone_id JOIN contracts c ON c.id=m.contract_id JOIN jobs j ON j.id=c.job_id
       WHERE ${own(u.role)} AND l.account = ANY($2::text[]) AND ($3::bigint IS NULL OR l.id < $3::bigint)
       ORDER BY l.id DESC LIMIT $4`, [u.id, accs, cursor || null, n + 1]);
    const items = rows.slice(0, n).map((r) => ({ ...r, amount: Number(r.amount) }));
    return { items, nextCursor: rows.length > n ? String(items[items.length - 1].id) : null };
  }

  /** Hợp đồng đã hoàn thành mà mình chưa đánh giá. */
  async pendingReviews(u: AuthUser) {
    const { rows } = await this.db.query(
      `SELECT c.id AS contract_id, j.title AS job_title, c.created_at,
              CASE WHEN c.client_id=$1 THEN c.freelancer_id ELSE c.client_id END AS counterpart_id
       FROM contracts c JOIN jobs j ON j.id=c.job_id
       WHERE (c.client_id=$1 OR c.freelancer_id=$1) AND c.status='completed'
         AND NOT EXISTS (SELECT 1 FROM reviews r WHERE r.contract_id=c.id AND r.author_id=$1)
       ORDER BY c.created_at DESC LIMIT 100`, [u.id]);
    return { items: rows };
  }

  /** Số hợp đồng theo trạng thái. */
  async contractCounts(u: AuthUser) {
    const { rows } = await this.db.query(
      `SELECT status, count(*)::int AS n FROM contracts WHERE client_id=$1 OR freelancer_id=$1 GROUP BY status`, [u.id]);
    const out: Record<string, number> = { active: 0, completed: 0, cancelled: 0, disputed: 0 };
    for (const r of rows) out[r.status] = r.n;
    return { ...out, total: Object.values(out).reduce((a, b) => a + b, 0) };
  }

  /** Báo giá của freelancer: số theo trạng thái, tỷ lệ trúng, giá chào trung bình. */
  async proposalStats(freelancerId: string) {
    const { rows } = await this.db.query(
      `SELECT status, count(*)::int AS n, COALESCE(avg(bid_amount),0)::bigint AS avg_bid FROM proposals WHERE freelancer_id=$1 GROUP BY status`, [freelancerId]);
    const by: Record<string, number> = { submitted: 0, shortlisted: 0, accepted: 0, rejected: 0, withdrawn: 0 };
    for (const r of rows) by[r.status] = r.n;
    const total = Object.values(by).reduce((a, b) => a + b, 0);
    const decided = by.accepted + by.rejected;
    const avg = (await this.db.query(`SELECT COALESCE(avg(bid_amount),0)::bigint AS a FROM proposals WHERE freelancer_id=$1`, [freelancerId])).rows[0].a;
    return { total, ...by, winRate: decided ? Math.round((by.accepted / decided) * 1000) / 1000 : null, averageBid: Number(avg) };
  }

  /** Việc của khách hàng: số theo trạng thái, trung bình báo giá/việc, số freelancer đã thuê. */
  async jobStats(clientId: string) {
    const { rows } = await this.db.query(`SELECT status, count(*)::int AS n FROM jobs WHERE client_id=$1 GROUP BY status`, [clientId]);
    const by: Record<string, number> = { draft: 0, open: 0, in_progress: 0, closed: 0, cancelled: 0 };
    for (const r of rows) by[r.status] = r.n;
    const total = Object.values(by).reduce((a, b) => a + b, 0);
    const p = (await this.db.query(
      `SELECT count(*)::int AS n FROM proposals p JOIN jobs j ON j.id=p.job_id WHERE j.client_id=$1 AND p.status <> 'withdrawn'`, [clientId])).rows[0].n;
    const hired = (await this.db.query(
      `SELECT count(DISTINCT freelancer_id)::int AS n FROM contracts WHERE client_id=$1 AND status <> 'cancelled'`, [clientId])).rows[0].n;
    return { total, ...by, proposalsReceived: p, avgProposalsPerJob: total ? Math.round((p / total) * 100) / 100 : 0, freelancersHired: hired };
  }

  /** Tranh chấp liên quan đến mình (tôi mở hoặc thuộc hợp đồng của tôi) theo trạng thái. */
  async disputeCounts(u: AuthUser) {
    const { rows } = await this.db.query(
      `SELECT d.status, count(*)::int AS n FROM disputes d JOIN milestones m ON m.id=d.milestone_id JOIN contracts c ON c.id=m.contract_id
       WHERE c.client_id=$1 OR c.freelancer_id=$1 GROUP BY d.status`, [u.id]);
    const total = rows.reduce((s, r) => s + r.n, 0);
    return { total, byStatus: Object.fromEntries(rows.map((r) => [r.status, r.n])) };
  }

  /** Danh sách tệp mình đã tải lên (chỉ siêu dữ liệu). */
  async myFiles(userId: string) {
    const { rows } = await this.db.query(
      `SELECT key, filename, content_type, size, created_at FROM files WHERE owner_id=$1 ORDER BY created_at DESC LIMIT 100`, [userId]);
    const total = rows.reduce((s, r) => s + r.size, 0);
    return { totalBytes: total, items: rows };
  }

  /** Thông báo chưa đọc và tổng số, gộp theo loại. */
  async notificationSummary(userId: string) {
    const { rows } = await this.db.query(
      `SELECT type, count(*)::int AS total, count(*) FILTER (WHERE read_at IS NULL)::int AS unread FROM notifications WHERE user_id=$1 GROUP BY type ORDER BY type`, [userId]);
    return { items: rows };
  }

  /** Xuất CSV báo giá của một việc (chỉ chủ việc). */
  async proposalsCsv(jobId: string, clientId: string) {
    const j = (await this.db.query(`SELECT client_id FROM jobs WHERE id=$1`, [jobId])).rows[0];
    if (!j) throw new NotFoundException();
    if (j.client_id !== clientId) throw new ForbiddenException();
    const { rows } = await this.db.query(
      `SELECT u.full_name, p.bid_amount::bigint AS bid, p.status, p.created_at FROM proposals p JOIN users u ON u.id=p.freelancer_id
       WHERE p.job_id=$1 ORDER BY p.created_at, p.id LIMIT 5000`, [jobId]);
    return csv(['Freelancer', 'Giá chào', 'Trạng thái', 'Ngày gửi'], rows.map((r) => [r.full_name, Number(r.bid), r.status, new Date(r.created_at).toISOString()]));
  }

  async transactionsCsv(u: AuthUser) {
    const all: any[] = [];
    let cursor: string | undefined;
    do {
      const page = await this.transactions(u, 100, cursor);
      all.push(...page.items);
      cursor = page.nextCursor ?? undefined;
    } while (cursor && all.length < 5000);
    const label: Record<string, string> = { client: 'Nạp tiền', refund: 'Hoàn tiền', freelancer: 'Nhận tiền (sau phí)', platform_fee: 'Phí nền tảng' };
    return csv(['Số bút toán', 'Ngày', 'Loại', 'Số tiền', 'Tiền tệ', 'Việc', 'Giai đoạn'],
      all.map((r) => [`BT-${r.id}`, new Date(r.created_at).toISOString(), label[r.account], u.role === 'client' && r.account === 'client' ? -r.amount : r.amount, r.currency, r.job_title, r.milestone_title]));
  }

  async deadlinesCsv(u: AuthUser) {
    const d = await this.deadlines(u, 90);
    return csv(['Việc', 'Giai đoạn', 'Số tiền', 'Hạn', 'Trạng thái', 'Quá hạn'],
      d.items.map((r: any) => [r.job_title, r.title, r.amount, new Date(r.due_date).toISOString().slice(0, 10), r.status, r.overdue ? 'có' : 'không']));
  }
}

/** Số liệu công khai: tóm tắt đánh giá, thống kê freelancer, xu hướng kỹ năng, mức giá. */
@Injectable()
export class PublicAnalyticsService {
  constructor(@Inject(PG) private db: Pool) {}

  /** Phân bố số sao 1–5 và trung bình của một người dùng. */
  async ratingSummary(userId: string) {
    if (!(await this.db.query(`SELECT 1 FROM users WHERE id=$1 AND anonymized_at IS NULL`, [userId])).rowCount) throw new NotFoundException();
    const { rows } = await this.db.query(`SELECT rating, count(*)::int AS n FROM reviews WHERE target_id=$1 GROUP BY rating`, [userId]);
    const distribution: Record<string, number> = { '1': 0, '2': 0, '3': 0, '4': 0, '5': 0 };
    let sum = 0, count = 0;
    for (const r of rows) { distribution[String(r.rating)] = r.n; sum += r.rating * r.n; count += r.n; }
    return { count, average: count ? Math.round((sum / count) * 100) / 100 : 0, distribution };
  }

  /** Thống kê công khai của freelancer: hợp đồng hoàn thành, số khách quay lại, thời gian tham gia. */
  async freelancerStats(id: string) {
    const u = (await this.db.query(
      `SELECT u.created_at FROM users u JOIN freelancer_profiles p ON p.user_id=u.id WHERE u.id=$1 AND u.anonymized_at IS NULL`, [id])).rows[0];
    if (!u) throw new NotFoundException();
    const c = (await this.db.query(
      `SELECT count(*) FILTER (WHERE status='completed')::int AS completed,
              count(*) FILTER (WHERE status='active')::int AS active,
              count(DISTINCT client_id)::int AS clients,
              (count(*) - count(DISTINCT client_id))::int AS repeat_contracts
       FROM contracts WHERE freelancer_id=$1 AND status <> 'cancelled'`, [id])).rows[0];
    const skills = (await this.db.query(`SELECT count(*)::int AS n FROM freelancer_skills WHERE freelancer_id=$1`, [id])).rows[0].n;
    const portfolio = (await this.db.query(`SELECT count(*)::int AS n FROM portfolio_items WHERE freelancer_id=$1`, [id])).rows[0].n;
    return { memberSince: u.created_at, completedContracts: c.completed, activeContracts: c.active, clients: c.clients, repeatContracts: c.repeat_contracts, skills, portfolioItems: portfolio };
  }

  /** Mức giá giờ của freelancer theo kỹ năng (nhỏ nhất / trung vị / lớn nhất), chỉ tính hồ sơ có giá. */
  async rateStats(skill?: string) {
    const { rows } = await this.db.query(
      `SELECT count(*)::int AS n, min(p.hourly_rate)::bigint AS min, max(p.hourly_rate)::bigint AS max,
              percentile_disc(0.5) WITHIN GROUP (ORDER BY p.hourly_rate)::bigint AS median
       FROM freelancer_profiles p JOIN users u ON u.id=p.user_id
       WHERE p.hourly_rate IS NOT NULL AND u.is_active AND u.anonymized_at IS NULL
         AND ($1::text IS NULL OR EXISTS (SELECT 1 FROM freelancer_skills fs JOIN skills s ON s.id=fs.skill_id WHERE fs.freelancer_id=p.user_id AND s.name=$1::citext))`, [skill?.trim() || null]);
    const r = rows[0];
    return { skill: skill?.trim() || null, count: r.n, min: r.n ? Number(r.min) : null, median: r.n ? Number(r.median) : null, max: r.n ? Number(r.max) : null };
  }

  /** Kỹ năng đang lên: số việc mới 7 ngày gần nhất so với 7 ngày trước đó. */
  async skillTrends(limit = 10) {
    const { rows } = await this.db.query(
      `SELECT s.name::text AS name,
              count(*) FILTER (WHERE j.created_at >= now() - interval '7 days')::int AS recent,
              count(*) FILTER (WHERE j.created_at < now() - interval '7 days' AND j.created_at >= now() - interval '14 days')::int AS previous
       FROM skills s JOIN job_skills js ON js.skill_id=s.id JOIN jobs j ON j.id=js.job_id
       WHERE j.status <> 'draft' AND j.created_at >= now() - interval '14 days'
       GROUP BY s.name ORDER BY recent DESC, previous DESC, s.name LIMIT $1`, [clamp(limit, 10, 50)]);
    return { items: rows.map((r) => ({ ...r, change: r.recent - r.previous })) };
  }

  /** Mức ngân sách của việc đang mở theo kỹ năng. */
  async skillInsights(name: string) {
    const s = (await this.db.query(`SELECT id, name::text AS name FROM skills WHERE name=$1::citext`, [name])).rows[0];
    if (!s) throw new NotFoundException();
    const j = (await this.db.query(
      `SELECT count(*)::int AS open_jobs, COALESCE(avg(j.budget_max),0)::bigint AS avg_budget_max
       FROM job_skills js JOIN jobs j ON j.id=js.job_id WHERE js.skill_id=$1 AND j.status='open'`, [s.id])).rows[0];
    const f = (await this.db.query(
      `SELECT count(*)::int AS freelancers, COALESCE(avg(p.hourly_rate),0)::bigint AS avg_rate
       FROM freelancer_skills fs JOIN freelancer_profiles p ON p.user_id=fs.freelancer_id JOIN users u ON u.id=p.user_id
       WHERE fs.skill_id=$1 AND u.is_active AND u.anonymized_at IS NULL`, [s.id])).rows[0];
    return { name: s.name, openJobs: j.open_jobs, avgBudgetMax: Number(j.avg_budget_max), freelancers: f.freelancers, avgHourlyRate: Number(f.avg_rate) };
  }

  /** Mức độ cạnh tranh của một việc: số báo giá hiện có (không lộ danh tính). */
  async competition(jobId: string) {
    const j = (await this.db.query(`SELECT status FROM jobs WHERE id=$1 AND status <> 'draft'`, [jobId])).rows[0];
    if (!j) throw new NotFoundException();
    const n = (await this.db.query(`SELECT count(*)::int AS n FROM proposals WHERE job_id=$1 AND status <> 'withdrawn'`, [jobId])).rows[0].n;
    return { proposals: n, level: n === 0 ? 'none' : n < 5 ? 'low' : n < 15 ? 'medium' : 'high', status: j.status };
  }
}

/** Số liệu vận hành cho quản trị viên (chỉ đọc). */
@Injectable()
export class AdminAnalyticsService {
  constructor(@Inject(PG) private db: Pool) {}

  async disputeStats() {
    const { rows } = await this.db.query(`SELECT status, count(*)::int AS n FROM disputes GROUP BY status`);
    const t = (await this.db.query(
      `SELECT COALESCE(avg(extract(epoch FROM resolved_at - created_at)/3600),0)::numeric(10,1) AS hrs FROM disputes WHERE resolved_at IS NOT NULL`)).rows[0];
    return { byStatus: Object.fromEntries(rows.map((r) => [r.status, r.n])), total: rows.reduce((s, r) => s + r.n, 0), avgResolutionHours: Number(t.hrs) };
  }

  async reportStats() {
    const st = await this.db.query(`SELECT status, count(*)::int AS n FROM reports GROUP BY status`);
    const re = await this.db.query(`SELECT reason, count(*)::int AS n FROM reports GROUP BY reason ORDER BY n DESC`);
    return { byStatus: Object.fromEntries(st.rows.map((r) => [r.status, r.n])), byReason: Object.fromEntries(re.rows.map((r) => [r.reason, r.n])) };
  }

  /** Doanh thu phí nền tảng theo tháng (từ sổ cái, chỉ đọc). */
  async feeSummary(months = 12) {
    const { rows } = await this.db.query(
      `SELECT to_char(date_trunc('month', created_at), 'YYYY-MM') AS month, sum(amount)::bigint AS fees
       FROM ledger_entries WHERE account='platform_fee' AND created_at >= date_trunc('month', now()) - make_interval(months => $1::int - 1)
       GROUP BY 1 ORDER BY 1`, [clamp(months, 12, 60)]);
    const total = (await this.db.query(`SELECT COALESCE(sum(amount),0)::bigint AS t FROM ledger_entries WHERE account='platform_fee'`)).rows[0].t;
    return { total: Number(total), byMonth: rows.map((r) => ({ month: r.month, fees: Number(r.fees) })) };
  }

  /** Hợp đồng toàn hệ thống, lọc theo trạng thái, phân trang theo thời gian + id. */
  async contracts(status?: string, limit = 30, cursor?: string) {
    if (status && !['active', 'completed', 'cancelled', 'disputed'].includes(status)) throw new BadRequestException('Trạng thái không hợp lệ');
    if (cursor && !/^\d{4}-\d{2}-\d{2}T[\d:.]+Z_[0-9a-f-]{36}$/.test(cursor)) throw new BadRequestException('cursor không hợp lệ');
    const [ts, id] = cursor ? cursor.split('_') : [null, null];
    const n = clamp(limit, 30, 100);
    const { rows } = await this.db.query(
      `SELECT c.id, c.status, c.currency, c.platform_fee_bps, c.created_at, j.title AS job_title,
              cu.full_name AS client_name, fu.full_name AS freelancer_name,
              COALESCE((SELECT sum(amount) FROM milestones m WHERE m.contract_id=c.id),0)::bigint AS total
       FROM contracts c JOIN jobs j ON j.id=c.job_id JOIN users cu ON cu.id=c.client_id JOIN users fu ON fu.id=c.freelancer_id
       WHERE ($1::text IS NULL OR c.status=$1::contract_status)
         AND ($2::timestamptz IS NULL OR (c.created_at, c.id) < ($2::timestamptz, $3::uuid))
       ORDER BY c.created_at DESC, c.id DESC LIMIT $4`, [status || null, ts, id, n + 1]);
    const items = rows.slice(0, n).map((r) => ({ ...r, total: Number(r.total) }));
    const last = items[items.length - 1];
    return { items, nextCursor: rows.length > n ? `${new Date(last.created_at).toISOString()}_${last.id}` : null };
  }

  /** Xếp hạng theo khối lượng đã giải ngân. */
  async top(kind: 'clients' | 'freelancers', limit = 10) {
    const col = kind === 'clients' ? 'client_id' : 'freelancer_id';
    const { rows } = await this.db.query(
      `SELECT u.id, u.full_name, count(DISTINCT c.id)::int AS contracts, COALESCE(sum(m.amount),0)::bigint AS released
       FROM contracts c JOIN users u ON u.id=c.${col} JOIN milestones m ON m.contract_id=c.id AND m.status='released'
       GROUP BY u.id, u.full_name ORDER BY released DESC, u.id LIMIT $1`, [clamp(limit, 10, 50)]);
    return { items: rows.map((r) => ({ ...r, released: Number(r.released) })) };
  }

  /** Sức khỏe hàng đợi sự kiện: số chưa phát và tuổi sự kiện cũ nhất. */
  async outboxHealth() {
    const r = (await this.db.query(
      `SELECT count(*) FILTER (WHERE published_at IS NULL)::int AS pending, count(*)::int AS total,
              COALESCE(max(extract(epoch FROM now() - created_at)) FILTER (WHERE published_at IS NULL),0)::int AS oldest_pending_seconds
       FROM outbox`)).rows[0];
    return { pending: r.pending, total: r.total, oldestPendingSeconds: r.oldest_pending_seconds, healthy: r.oldest_pending_seconds < 300 };
  }

  /** Tìm nhanh người dùng và việc theo chuỗi con (không dùng ký tự đại diện). */
  async search(q: string) {
    const term = (q || '').trim();
    if (term.length < 2) throw new BadRequestException('Từ khóa tối thiểu 2 ký tự');
    const users = await this.db.query(
      `SELECT id, email::text AS email, full_name, role FROM users
       WHERE strpos(lower(email::text), lower($1)) > 0 OR strpos(lower(full_name), lower($1)) > 0 ORDER BY created_at DESC LIMIT 10`, [term]);
    const jobs = await this.db.query(
      `SELECT id, title, status FROM jobs WHERE strpos(lower(title), lower($1)) > 0 ORDER BY created_at DESC LIMIT 10`, [term]);
    return { users: users.rows, jobs: jobs.rows };
  }

  /** Phiên còn hiệu lực của một người dùng. */
  async userSessions(id: string) {
    if (!(await this.db.query(`SELECT 1 FROM users WHERE id=$1`, [id])).rowCount) throw new NotFoundException();
    const { rows } = await this.db.query(
      `SELECT id, created_at, expires_at FROM sessions WHERE user_id=$1 AND revoked_at IS NULL AND expires_at > now() ORDER BY created_at DESC`, [id]);
    return { items: rows };
  }

  /** Thu hồi mọi phiên của một người dùng (đăng xuất khỏi mọi thiết bị); ghi nhật ký kiểm toán. */
  async revokeSessions(adminId: string, id: string) {
    if (!(await this.db.query(`SELECT 1 FROM users WHERE id=$1`, [id])).rowCount) throw new NotFoundException();
    const { rowCount } = await this.db.query(`UPDATE sessions SET revoked_at=now() WHERE user_id=$1 AND revoked_at IS NULL`, [id]);
    await this.db.query(`INSERT INTO audit_log (actor_id, action, entity, entity_id, detail) VALUES ($1,'user.sessions_revoked','user',$2,$3)`,
      [adminId, id, JSON.stringify({ revoked: rowCount })]);
    return { revoked: rowCount };
  }
}

@Controller()
@UseGuards(AuthGuard)
export class PersonalAnalyticsController {
  constructor(private s: PersonalAnalyticsService) {}
  @Get('me/deadlines') deadlines(@CurrentUser() u: AuthUser, @Query('days') days?: string) { return this.s.deadlines(u, Number(days)); }
  @Get('me/deadlines/export') @Header('Content-Type', 'text/csv; charset=utf-8') @Header('Content-Disposition', 'attachment; filename="han-giai-doan.csv"')
  deadlinesCsv(@CurrentUser() u: AuthUser) { return this.s.deadlinesCsv(u); }
  @Get('me/transactions') transactions(@CurrentUser() u: AuthUser, @Query('limit') limit?: string, @Query('cursor') cursor?: string) { return this.s.transactions(u, Number(limit), cursor); }
  @Get('me/transactions/export') @Header('Content-Type', 'text/csv; charset=utf-8') @Header('Content-Disposition', 'attachment; filename="giao-dich.csv"')
  transactionsCsv(@CurrentUser() u: AuthUser) { return this.s.transactionsCsv(u); }
  @Get('me/reviews/pending') pendingReviews(@CurrentUser() u: AuthUser) { return this.s.pendingReviews(u); }
  @Get('me/contracts/summary') contractCounts(@CurrentUser() u: AuthUser) { return this.s.contractCounts(u); }
  @Get('me/proposal-stats') @Roles('freelancer') proposalStats(@CurrentUser() u: AuthUser) { return this.s.proposalStats(u.id); }
  @Get('me/job-stats') @Roles('client') jobStats(@CurrentUser() u: AuthUser) { return this.s.jobStats(u.id); }
  @Get('me/disputes/summary') disputeCounts(@CurrentUser() u: AuthUser) { return this.s.disputeCounts(u); }
  @Get('me/notifications/summary') notificationSummary(@CurrentUser() u: AuthUser) { return this.s.notificationSummary(u.id); }
  @Get('jobs/:id/proposals/export') @Roles('client') @Header('Content-Type', 'text/csv; charset=utf-8') @Header('Content-Disposition', 'attachment; filename="bao-gia.csv"')
  proposalsCsv(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) { return this.s.proposalsCsv(id, u.id); }
  @Get('me/files') myFiles(@CurrentUser() u: AuthUser) { return this.s.myFiles(u.id); }
}

@Controller()
export class PublicAnalyticsController {
  constructor(private s: PublicAnalyticsService) {}
  @Get('users/:id/rating-summary') ratingSummary(@Param('id', ParseUUIDPipe) id: string) { return this.s.ratingSummary(id); }
  @Get('freelancers/:id/stats') freelancerStats(@Param('id', ParseUUIDPipe) id: string) { return this.s.freelancerStats(id); }
  @Get('market/rates') rates(@Query('skill') skill?: string) { return this.s.rateStats(skill); }
  @Get('market/skill-trends') trends(@Query('limit') limit?: string) { return this.s.skillTrends(Number(limit)); }
  @Get('skills/:name/insights') skill(@Param('name') name: string) { return this.s.skillInsights(name); }
  @Get('jobs/:id/competition') competition(@Param('id', ParseUUIDPipe) id: string) { return this.s.competition(id); }
}

@Controller('admin')
@UseGuards(AuthGuard)
@Roles('admin')
export class AdminAnalyticsController {
  constructor(private s: AdminAnalyticsService) {}
  @Get('disputes/stats') disputeStats() { return this.s.disputeStats(); }
  @Get('reports/stats') reportStats() { return this.s.reportStats(); }
  @Get('fees/summary') fees(@Query('months') months?: string) { return this.s.feeSummary(Number(months)); }
  @Get('contracts') contracts(@Query('status') status?: string, @Query('limit') limit?: string, @Query('cursor') cursor?: string) { return this.s.contracts(status || undefined, Number(limit), cursor); }
  @Get('top/clients') topClients(@Query('limit') limit?: string) { return this.s.top('clients', Number(limit)); }
  @Get('top/freelancers') topFreelancers(@Query('limit') limit?: string) { return this.s.top('freelancers', Number(limit)); }
  @Get('outbox/health') outbox() { return this.s.outboxHealth(); }
  @Get('search') search(@Query('q') q?: string) { return this.s.search(q || ''); }
  @Get('users/:id/sessions') sessions(@Param('id', ParseUUIDPipe) id: string) { return this.s.userSessions(id); }
  @Delete('users/:id/sessions') @HttpCode(200) revoke(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.s.revokeSessions(u.id, id); }
}

@Module({
  providers: [PersonalAnalyticsService, PublicAnalyticsService, AdminAnalyticsService],
  controllers: [PersonalAnalyticsController, PublicAnalyticsController, AdminAnalyticsController],
})
export class AnalyticsModule {}
