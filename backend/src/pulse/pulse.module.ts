import { Controller, ForbiddenException, Get, Inject, Injectable, Module, NotFoundException, Param, ParseUUIDPipe, Query, UseGuards } from '@nestjs/common';
import { Pool } from 'pg';
import { PG } from '../db';
import { AuthGuard, AuthUser, CurrentUser, Roles } from '../auth';
import { splitFee } from '../payments';

const clamp = (v: unknown, def: number, max: number) => Math.min(Math.max(Number(v) || def, 1), max);
const num = (v: unknown) => Number(v);
const round1 = (v: unknown) => Math.round(Number(v ?? 0) * 10) / 10;

/** Số liệu thị trường công khai, tổng hợp ẩn danh. Chỉ đọc. */
@Injectable()
export class PulsePublicService {
  constructor(@Inject(PG) private db: Pool) {}

  /** Việc theo trạng thái và ngân sách trung vị của việc đang mở. */
  async jobSummary() {
    const st = await this.db.query(`SELECT status::text AS status, count(*)::int AS total FROM jobs WHERE status <> 'draft' GROUP BY status ORDER BY status`);
    const b = (await this.db.query(
      `SELECT count(*)::int AS total, percentile_cont(0.5) WITHIN GROUP (ORDER BY (budget_min + budget_max) / 2.0) AS median
       FROM jobs WHERE status='open' AND budget_min IS NOT NULL AND budget_max IS NOT NULL`)).rows[0];
    return { byStatus: st.rows, openWithBudget: b.total, medianBudget: b.median == null ? null : Math.round(num(b.median)) };
  }

  /** Số báo giá trung bình trên mỗi việc đang mở và tỉ lệ việc chưa có báo giá. */
  async proposalLoad() {
    const r = (await this.db.query(
      `SELECT count(*)::int AS open_jobs, coalesce(sum(c),0)::int AS proposals, count(*) FILTER (WHERE c = 0)::int AS without
       FROM (SELECT j.id, (SELECT count(*) FROM proposals p WHERE p.job_id=j.id) AS c FROM jobs j WHERE j.status='open') t`)).rows[0];
    return { openJobs: r.open_jobs, proposals: r.proposals, withoutProposals: r.without, avgPerJob: r.open_jobs ? round1(r.proposals / r.open_jobs) : 0 };
  }

  /** Tỉ lệ báo giá được chấp nhận trên các báo giá đã có kết quả. */
  async winRate() {
    const r = (await this.db.query(
      `SELECT count(*) FILTER (WHERE status='accepted')::int AS accepted, count(*) FILTER (WHERE status IN ('accepted','rejected'))::int AS decided, count(*)::int AS total FROM proposals`)).rows[0];
    return { total: r.total, decided: r.decided, accepted: r.accepted, rate: r.decided ? round1((r.accepted * 100) / r.decided) : 0 };
  }

  async contractStats() {
    const { rows } = await this.db.query(
      `SELECT c.status::text AS status, count(*)::int AS total, coalesce(avg(t.v),0)::bigint AS avg_value
       FROM contracts c LEFT JOIN LATERAL (SELECT sum(amount) AS v FROM milestones m WHERE m.contract_id=c.id) t ON true GROUP BY c.status ORDER BY c.status`);
    return { items: rows.map((r) => ({ status: r.status, total: r.total, avgValue: num(r.avg_value) })) };
  }

  async newFreelancers(limit = 8) {
    const { rows } = await this.db.query(
      `SELECT u.id, u.full_name, p.headline, p.availability, u.created_at FROM users u JOIN freelancer_profiles p ON p.user_id=u.id
       WHERE u.is_active AND u.anonymized_at IS NULL ORDER BY u.created_at DESC, u.id LIMIT $1`, [clamp(limit, 8, 30)]);
    return { items: rows };
  }

  async availability() {
    const { rows } = await this.db.query(
      `SELECT p.availability, count(*)::int AS total FROM freelancer_profiles p JOIN users u ON u.id=p.user_id WHERE u.is_active AND u.anonymized_at IS NULL GROUP BY p.availability ORDER BY p.availability`);
    return { items: rows };
  }

  /** Số đánh giá theo từng mức sao (luôn đủ 5 mức). */
  async ratingDistribution() {
    const { rows } = await this.db.query(`SELECT rating::int AS stars, count(*)::int AS total FROM reviews GROUP BY rating`);
    return { items: [5, 4, 3, 2, 1].map((s) => ({ stars: s, total: rows.find((r) => r.stars === s)?.total ?? 0 })) };
  }

  /** Kỹ năng được yêu cầu nhiều nhất trong các việc đăng mới `days` ngày qua. */
  async trendingSkills(days = 30) {
    const n = clamp(days, 30, 365);
    const { rows } = await this.db.query(
      `SELECT s.name::text AS name, count(*)::int AS new_jobs FROM job_skills js JOIN skills s ON s.id=js.skill_id JOIN jobs j ON j.id=js.job_id
       WHERE j.status <> 'draft' AND j.created_at >= now() - make_interval(days => $1::int) GROUP BY s.name ORDER BY new_jobs DESC, s.name LIMIT 20`, [n]);
    return { days: n, items: rows };
  }

  /** Kỹ năng thường đi cùng một kỹ năng trong các việc. */
  async relatedSkills(name: string) {
    const s = (await this.db.query(`SELECT id, name::text AS name FROM skills WHERE name=$1`, [name])).rows[0];
    if (!s) throw new NotFoundException();
    const { rows } = await this.db.query(
      `SELECT k.name::text AS name, count(*)::int AS together FROM job_skills a JOIN job_skills b ON b.job_id=a.job_id AND b.skill_id<>a.skill_id JOIN skills k ON k.id=b.skill_id
       WHERE a.skill_id=$1 GROUP BY k.name ORDER BY together DESC, k.name LIMIT 10`, [s.id]);
    return { skill: s.name, items: rows };
  }

  /** Thống kê tuyển dụng công khai của một khách hàng. */
  async clientHiring(id: string) {
    const c = (await this.db.query(`SELECT 1 FROM users WHERE id=$1 AND role='client' AND is_active AND anonymized_at IS NULL`, [id])).rowCount;
    if (!c) throw new NotFoundException();
    const r = (await this.db.query(
      `SELECT (SELECT count(*) FROM jobs WHERE client_id=$1 AND status <> 'draft')::int AS jobs_posted,
              (SELECT count(*) FROM contracts WHERE client_id=$1)::int AS hires,
              (SELECT count(*) FROM contracts WHERE client_id=$1 AND status='completed')::int AS completed,
              (SELECT round(avg(rating)::numeric,2) FROM reviews WHERE target_id=$1) AS rating_avg`, [id])).rows[0];
    return { jobsPosted: r.jobs_posted, hires: r.hires, completed: r.completed, hireRate: r.jobs_posted ? round1((r.hires * 100) / r.jobs_posted) : 0, ratingAvg: r.rating_avg == null ? null : num(r.rating_avg) };
  }
}

/** Số liệu cá nhân (cả hai vai trò hoặc theo vai trò). Chỉ đọc. */
@Injectable()
export class PulseMeService {
  constructor(@Inject(PG) private db: Pool) {}
  private fl(u: AuthUser) { if (u.role !== 'freelancer') throw new ForbiddenException(); }
  private cl(u: AuthUser) { if (u.role !== 'client') throw new ForbiddenException(); }
  private any(u: AuthUser) { if (u.role !== 'client' && u.role !== 'freelancer') throw new ForbiddenException(); }
  private side(u: AuthUser) { return u.role === 'client' ? 'client_id' : 'freelancer_id'; }

  /** Tổng giá trị hợp đồng của tôi theo trạng thái. */
  async contractValue(u: AuthUser) {
    this.any(u);
    const { rows } = await this.db.query(
      `SELECT c.status::text AS status, count(DISTINCT c.id)::int AS contracts, coalesce(sum(m.amount),0)::bigint AS value
       FROM contracts c LEFT JOIN milestones m ON m.contract_id=c.id WHERE c.${this.side(u)}=$1 GROUP BY c.status ORDER BY c.status`, [u.id]);
    return { items: rows.map((r) => ({ ...r, value: num(r.value) })) };
  }

  async milestonesByStatus(u: AuthUser) {
    this.any(u);
    const { rows } = await this.db.query(
      `SELECT m.status::text AS status, count(*)::int AS total, sum(m.amount)::bigint AS amount FROM milestones m JOIN contracts c ON c.id=m.contract_id
       WHERE c.${this.side(u)}=$1 GROUP BY m.status ORDER BY m.status`, [u.id]);
    return { items: rows.map((r) => ({ ...r, amount: num(r.amount) })) };
  }

  async ratingBreakdown(u: AuthUser) {
    this.any(u);
    const { rows } = await this.db.query(`SELECT rating::int AS stars, count(*)::int AS total FROM reviews WHERE target_id=$1 GROUP BY rating`, [u.id]);
    const items = [5, 4, 3, 2, 1].map((s) => ({ stars: s, total: rows.find((r) => r.stars === s)?.total ?? 0 }));
    const total = items.reduce((a, r) => a + r.total, 0);
    return { total, avg: total ? round1(items.reduce((a, r) => a + r.stars * r.total, 0) / total) : 0, items };
  }

  async ratingTrend(u: AuthUser, months = 6) {
    this.any(u);
    const n = clamp(months, 6, 24);
    const { rows } = await this.db.query(
      `SELECT to_char(date_trunc('month', created_at), 'YYYY-MM') AS month, count(*)::int AS reviews, round(avg(rating)::numeric,2) AS avg
       FROM reviews WHERE target_id=$1 AND created_at >= date_trunc('month', now()) - make_interval(months => $2::int - 1) GROUP BY 1 ORDER BY 1`, [u.id, n]);
    return { months: n, items: rows.map((r) => ({ ...r, avg: num(r.avg) })) };
  }

  /** Luồng hợp đồng mà tin cuối là của bên kia và đã quá `hours` giờ chưa trả lời. */
  async unanswered(u: AuthUser, hours = 24) {
    this.any(u);
    const n = clamp(hours, 24, 720);
    const { rows } = await this.db.query(
      `SELECT c.id AS contract_id, j.title, l.created_at AS last_at FROM contracts c JOIN jobs j ON j.id=c.job_id
       JOIN LATERAL (SELECT sender_id, created_at FROM messages WHERE contract_id=c.id ORDER BY created_at DESC, id DESC LIMIT 1) l ON true
       WHERE (c.client_id=$1 OR c.freelancer_id=$1) AND l.sender_id <> $1 AND l.created_at < now() - make_interval(hours => $2::int)
       ORDER BY l.created_at LIMIT 50`, [u.id, n]);
    return { hours: n, items: rows };
  }

  async messageStats(u: AuthUser, days = 30) {
    this.any(u);
    const n = clamp(days, 30, 365);
    const r = (await this.db.query(
      `SELECT count(*) FILTER (WHERE m.sender_id=$1)::int AS sent, count(*) FILTER (WHERE m.sender_id<>$1)::int AS received
       FROM messages m LEFT JOIN contracts c ON c.id=m.contract_id LEFT JOIN jobs j ON j.id=m.job_id
       WHERE m.created_at >= now() - make_interval(days => $2::int)
         AND (c.client_id=$1 OR c.freelancer_id=$1 OR j.client_id=$1 OR m.thread_freelancer_id=$1)`, [u.id, n])).rows[0];
    return { days: n, sent: r.sent, received: r.received };
  }

  async unreadByType(u: AuthUser) {
    const { rows } = await this.db.query(`SELECT type, count(*)::int AS total FROM notifications WHERE user_id=$1 AND read_at IS NULL GROUP BY type ORDER BY total DESC, type`, [u.id]);
    return { total: rows.reduce((a, r) => a + r.total, 0), items: rows };
  }

  async openDisputes(u: AuthUser) {
    this.any(u);
    const { rows } = await this.db.query(
      `SELECT d.id, d.status::text AS status, d.created_at, m.title AS milestone_title, c.id AS contract_id FROM disputes d JOIN milestones m ON m.id=d.milestone_id JOIN contracts c ON c.id=m.contract_id
       WHERE (c.client_id=$1 OR c.freelancer_id=$1) AND d.status IN ('open','under_review') ORDER BY d.created_at DESC, d.id LIMIT 50`, [u.id]);
    return { items: rows };
  }

  /** Giai đoạn chưa kết thúc có hạn trong `days` ngày tới, gộp theo hợp đồng. */
  async endingSoon(u: AuthUser, days = 14) {
    this.any(u);
    const n = clamp(days, 14, 90);
    const { rows } = await this.db.query(
      `SELECT c.id AS contract_id, j.title, min(m.due_date) AS next_due, count(*)::int AS milestones FROM contracts c JOIN jobs j ON j.id=c.job_id JOIN milestones m ON m.contract_id=c.id
       WHERE c.${this.side(u)}=$1 AND c.status='active' AND m.status IN ('pending','funded','submitted') AND m.due_date BETWEEN current_date AND current_date + $2::int
       GROUP BY c.id, j.title ORDER BY next_due, c.id`, [u.id, n]);
    return { days: n, items: rows };
  }

  async weeklyActivity(u: AuthUser, weeks = 8) {
    const n = clamp(weeks, 8, 52);
    const { rows } = await this.db.query(
      `SELECT to_char(date_trunc('week', created_at), 'YYYY-MM-DD') AS week, count(*)::int AS actions FROM audit_log
       WHERE actor_id=$1 AND created_at >= date_trunc('week', now()) - make_interval(weeks => $2::int - 1) GROUP BY 1 ORDER BY 1`, [u.id, n]);
    return { weeks: n, items: rows };
  }

  // ----- Freelancer -----
  async proposalsByStatus(u: AuthUser) {
    this.fl(u);
    const { rows } = await this.db.query(`SELECT status::text AS status, count(*)::int AS total FROM proposals WHERE freelancer_id=$1 GROUP BY status ORDER BY status`, [u.id]);
    return { items: rows };
  }

  async proposalOutcomes(u: AuthUser, months = 6) {
    this.fl(u);
    const n = clamp(months, 6, 24);
    const { rows } = await this.db.query(
      `SELECT to_char(date_trunc('month', created_at), 'YYYY-MM') AS month, count(*)::int AS submitted, count(*) FILTER (WHERE status='accepted')::int AS accepted
       FROM proposals WHERE freelancer_id=$1 AND created_at >= date_trunc('month', now()) - make_interval(months => $2::int - 1) GROUP BY 1 ORDER BY 1`, [u.id, n]);
    return { months: n, items: rows };
  }

  /** Khách hàng đã thuê tôi từ 2 hợp đồng trở lên. */
  async repeatClients(u: AuthUser) {
    this.fl(u);
    const { rows } = await this.db.query(
      `SELECT c.client_id, us.full_name, count(*)::int AS contracts FROM contracts c JOIN users us ON us.id=c.client_id WHERE c.freelancer_id=$1
       GROUP BY c.client_id, us.full_name HAVING count(*) >= 2 ORDER BY contracts DESC, us.full_name`, [u.id]);
    return { items: rows };
  }

  /** Dự báo tiền thực nhận (sau phí) từ giai đoạn chưa giải ngân, chia theo hạn 30/60/90 ngày. */
  async earningsForecast(u: AuthUser) {
    this.fl(u);
    const { rows } = await this.db.query(
      `SELECT m.amount::bigint AS amount, c.platform_fee_bps, m.due_date, (m.due_date - current_date)::int AS in_days
       FROM milestones m JOIN contracts c ON c.id=m.contract_id WHERE c.freelancer_id=$1 AND c.status IN ('active','disputed') AND m.status IN ('pending','funded','submitted','approved')`, [u.id]);
    const sum = (f: (d: number | null) => boolean) => rows.filter((r) => f(r.in_days)).reduce((a, r) => a + splitFee(num(r.amount), r.platform_fee_bps).net, 0);
    return {
      within30: sum((d) => d != null && d <= 30), within60: sum((d) => d != null && d > 30 && d <= 60), within90: sum((d) => d != null && d > 60 && d <= 90),
      later: sum((d) => d != null && d > 90), noDueDate: sum((d) => d == null),
    };
  }

  /** Tổng quan cơ hội: việc đang mở khớp kỹ năng của tôi, mới trong 7 ngày, lời mời chưa trả lời. */
  async opportunities(u: AuthUser) {
    this.fl(u);
    const r = (await this.db.query(
      `WITH m AS (SELECT DISTINCT j.id, j.created_at FROM jobs j JOIN job_skills js ON js.job_id=j.id JOIN freelancer_skills fs ON fs.skill_id=js.skill_id AND fs.freelancer_id=$1
                  WHERE j.status='open' AND NOT EXISTS (SELECT 1 FROM proposals p WHERE p.job_id=j.id AND p.freelancer_id=$1))
       SELECT (SELECT count(*) FROM m)::int AS matching, (SELECT count(*) FROM m WHERE created_at >= now() - interval '7 days')::int AS new_week,
              (SELECT count(*) FROM job_invites i JOIN jobs j ON j.id=i.job_id WHERE i.freelancer_id=$1 AND j.status='open'
                 AND NOT EXISTS (SELECT 1 FROM proposals p WHERE p.job_id=i.job_id AND p.freelancer_id=$1))::int AS pending_invites`, [u.id])).rows[0];
    return { matching: r.matching, newThisWeek: r.new_week, pendingInvites: r.pending_invites };
  }

  // ----- Khách hàng -----
  /** Phễu tuyển dụng trên toàn bộ việc của tôi. */
  async hiringFunnel(u: AuthUser) {
    this.cl(u);
    const r = (await this.db.query(
      `SELECT (SELECT count(*) FROM jobs WHERE client_id=$1 AND status <> 'draft')::int AS jobs,
              count(*)::int AS proposals, count(*) FILTER (WHERE p.status IN ('shortlisted','accepted'))::int AS shortlisted, count(*) FILTER (WHERE p.status='accepted')::int AS hired
       FROM proposals p JOIN jobs j ON j.id=p.job_id WHERE j.client_id=$1`, [u.id])).rows[0];
    return r;
  }

  /** Số ngày trung bình từ lúc đăng việc đến khi chốt hợp đồng. */
  async timeToHire(u: AuthUser) {
    this.cl(u);
    const r = (await this.db.query(
      `SELECT count(*)::int AS hires, avg(extract(epoch FROM c.created_at - j.created_at) / 86400.0) AS days FROM contracts c JOIN jobs j ON j.id=c.job_id WHERE c.client_id=$1`, [u.id])).rows[0];
    return { hires: r.hires, avgDays: r.days == null ? null : round1(r.days) };
  }

  async spendingMonthly(u: AuthUser, months = 6) {
    this.cl(u);
    const n = clamp(months, 6, 24);
    const { rows } = await this.db.query(
      `SELECT to_char(date_trunc('month', created_at), 'YYYY-MM') AS month, (-sum(amount))::bigint AS funded FROM ledger_entries
       WHERE user_id=$1 AND account='client' AND created_at >= date_trunc('month', now()) - make_interval(months => $2::int - 1) GROUP BY 1 ORDER BY 1`, [u.id, n]);
    return { months: n, items: rows.map((r) => ({ month: r.month, funded: num(r.funded) })) };
  }

  /** Mỗi hợp đồng: tổng giá trị, đã giải ngân và phần trăm tiến độ. */
  async costOverview(u: AuthUser) {
    this.cl(u);
    const { rows } = await this.db.query(
      `SELECT c.id AS contract_id, j.title, c.status::text AS status, sum(m.amount)::bigint AS total, coalesce(sum(m.amount) FILTER (WHERE m.status IN ('approved','released')),0)::bigint AS released
       FROM contracts c JOIN jobs j ON j.id=c.job_id JOIN milestones m ON m.contract_id=c.id WHERE c.client_id=$1 GROUP BY c.id, j.title ORDER BY c.created_at DESC, c.id LIMIT 100`, [u.id]);
    return { items: rows.map((r) => ({ ...r, total: num(r.total), released: num(r.released), percent: Math.round((num(r.released) * 100) / num(r.total)) })) };
  }
}

/** Công cụ vận hành cho quản trị viên. Chỉ đọc. */
@Injectable()
export class PulseAdminService {
  constructor(@Inject(PG) private db: Pool) {}

  async kycSummary() {
    const { rows } = await this.db.query(`SELECT kyc_status::text AS status, count(*)::int AS total FROM users WHERE role <> 'admin' GROUP BY kyc_status ORDER BY kyc_status`);
    return { items: rows };
  }

  /** Tranh chấp đang mở theo nhóm tuổi. */
  async disputeAging() {
    const r = (await this.db.query(
      `SELECT count(*) FILTER (WHERE age < 3)::int AS d0_2, count(*) FILTER (WHERE age >= 3 AND age < 7)::int AS d3_6, count(*) FILTER (WHERE age >= 7 AND age < 14)::int AS d7_13, count(*) FILTER (WHERE age >= 14)::int AS d14_plus
       FROM (SELECT extract(day FROM now() - created_at) AS age FROM disputes WHERE status IN ('open','under_review')) t`)).rows[0];
    return { d0_2: r.d0_2, d3_6: r.d3_6, d7_13: r.d7_13, d14_plus: r.d14_plus };
  }

  /** Phí nền tảng thu theo tháng (đọc từ sổ cái). */
  async feesMonthly(months = 6) {
    const n = clamp(months, 6, 24);
    const { rows } = await this.db.query(
      `SELECT to_char(date_trunc('month', created_at), 'YYYY-MM') AS month, currency, sum(amount)::bigint AS fees FROM ledger_entries
       WHERE account='platform_fee' AND created_at >= date_trunc('month', now()) - make_interval(months => $1::int - 1) GROUP BY 1, 2 ORDER BY 1, 2`, [n]);
    return { months: n, items: rows.map((r) => ({ ...r, fees: num(r.fees) })) };
  }

  async contractHealth() {
    const { rows } = await this.db.query(`SELECT status::text AS status, count(*)::int AS total FROM contracts GROUP BY status ORDER BY status`);
    const total = rows.reduce((a, r) => a + r.total, 0);
    const bad = rows.filter((r) => r.status === 'cancelled' || r.status === 'disputed').reduce((a, r) => a + r.total, 0);
    return { total, problemRate: total ? round1((bad * 100) / total) : 0, items: rows };
  }

  /** Người dùng có phiên đăng nhập trong 7 và 30 ngày qua so với tổng. */
  async retention() {
    const r = (await this.db.query(
      `SELECT (SELECT count(*) FROM users WHERE role <> 'admin' AND is_active)::int AS total,
              (SELECT count(DISTINCT user_id) FROM sessions WHERE created_at >= now() - interval '7 days')::int AS active7,
              (SELECT count(DISTINCT user_id) FROM sessions WHERE created_at >= now() - interval '30 days')::int AS active30`)).rows[0];
    return { total: r.total, active7: r.active7, active30: r.active30 };
  }

  async messageVolume(days = 14) {
    const n = clamp(days, 14, 90);
    const { rows } = await this.db.query(
      `SELECT to_char(d, 'YYYY-MM-DD') AS day, (SELECT count(*) FROM messages WHERE created_at::date = d)::int AS messages
       FROM generate_series(current_date - ($1::int - 1), current_date, interval '1 day') AS g(d) ORDER BY d`, [n]);
    return { days: n, total: rows.reduce((a, r) => a + r.messages, 0), items: rows };
  }

  async notificationVolume(days = 14) {
    const n = clamp(days, 14, 90);
    const { rows } = await this.db.query(
      `SELECT type, count(*)::int AS total, count(*) FILTER (WHERE read_at IS NULL)::int AS unread FROM notifications WHERE created_at >= now() - make_interval(days => $1::int) GROUP BY type ORDER BY total DESC, type LIMIT 50`, [n]);
    return { days: n, items: rows };
  }

  /** Phễu việc: đã đăng, có báo giá, có hợp đồng, hoàn thành. */
  async jobFunnel() {
    const r = (await this.db.query(
      `SELECT count(*)::int AS posted, count(*) FILTER (WHERE EXISTS (SELECT 1 FROM proposals p WHERE p.job_id=j.id))::int AS with_proposals,
              count(*) FILTER (WHERE EXISTS (SELECT 1 FROM contracts c WHERE c.job_id=j.id))::int AS with_contract,
              count(*) FILTER (WHERE EXISTS (SELECT 1 FROM contracts c WHERE c.job_id=j.id AND c.status='completed'))::int AS completed
       FROM jobs j WHERE j.status <> 'draft'`)).rows[0];
    return { posted: r.posted, withProposals: r.with_proposals, withContract: r.with_contract, completed: r.completed };
  }

  /** Người dùng bị khoá và lý do gần nhất trong nhật ký. */
  async lockedUsers() {
    const { rows } = await this.db.query(
      `SELECT u.id, u.full_name, u.role, (SELECT max(created_at) FROM audit_log a WHERE a.entity='user' AND a.entity_id=u.id::text AND a.action LIKE '%lock%') AS locked_at
       FROM users u WHERE NOT u.is_active AND u.anonymized_at IS NULL ORDER BY u.full_name, u.id LIMIT 100`);
    return { items: rows };
  }

  /** Số lần đăng nhập thất bại theo ngày. */
  async failedLogins(days = 7) {
    const n = clamp(days, 7, 90);
    const { rows } = await this.db.query(`SELECT to_char(created_at::date, 'YYYY-MM-DD') AS day, count(*)::int AS failures FROM login_failures WHERE created_at >= now() - make_interval(days => $1::int) GROUP BY 1 ORDER BY 1`, [n]);
    return { days: n, items: rows };
  }

  /** Hợp đồng đang chạy không có tin nhắn nào trong `days` ngày. */
  async quietContracts(days = 14) {
    const n = clamp(days, 14, 180);
    const { rows } = await this.db.query(
      `SELECT c.id AS contract_id, j.title, c.created_at, (SELECT max(created_at) FROM messages m WHERE m.contract_id=c.id) AS last_message
       FROM contracts c JOIN jobs j ON j.id=c.job_id WHERE c.status='active' AND c.created_at < now() - make_interval(days => $1::int)
         AND NOT EXISTS (SELECT 1 FROM messages m WHERE m.contract_id=c.id AND m.created_at >= now() - make_interval(days => $1::int)) ORDER BY c.created_at, c.id LIMIT 100`, [n]);
    return { days: n, items: rows };
  }
}

@Controller()
export class PulsePublicController {
  constructor(private s: PulsePublicService) {}
  @Get('market/job-summary') jobSummary() { return this.s.jobSummary(); }
  @Get('market/proposal-load') load() { return this.s.proposalLoad(); }
  @Get('market/win-rate') win() { return this.s.winRate(); }
  @Get('market/contract-stats') contracts() { return this.s.contractStats(); }
  @Get('market/new-freelancers') fresh(@Query('limit') l?: string) { return this.s.newFreelancers(Number(l)); }
  @Get('market/availability') availability() { return this.s.availability(); }
  @Get('market/rating-distribution') ratings() { return this.s.ratingDistribution(); }
  @Get('skills/trending') trending(@Query('days') d?: string) { return this.s.trendingSkills(Number(d)); }
  @Get('skills/:name/related') related(@Param('name') n: string) { return this.s.relatedSkills(n); }
  @Get('clients/:id/hiring-stats') hiring(@Param('id', ParseUUIDPipe) id: string) { return this.s.clientHiring(id); }
}

@Controller()
@UseGuards(AuthGuard)
export class PulseMeController {
  constructor(private s: PulseMeService) {}
  @Get('me/contracts/value') value(@CurrentUser() u: AuthUser) { return this.s.contractValue(u); }
  @Get('me/milestones/by-status') ms(@CurrentUser() u: AuthUser) { return this.s.milestonesByStatus(u); }
  @Get('me/reviews/breakdown') breakdown(@CurrentUser() u: AuthUser) { return this.s.ratingBreakdown(u); }
  @Get('me/reviews/trend') trend(@CurrentUser() u: AuthUser, @Query('months') m?: string) { return this.s.ratingTrend(u, Number(m)); }
  @Get('me/messages/unanswered') unanswered(@CurrentUser() u: AuthUser, @Query('hours') h?: string) { return this.s.unanswered(u, Number(h)); }
  @Get('me/messages/stats') msgStats(@CurrentUser() u: AuthUser, @Query('days') d?: string) { return this.s.messageStats(u, Number(d)); }
  @Get('me/notifications/unread-by-type') unread(@CurrentUser() u: AuthUser) { return this.s.unreadByType(u); }
  @Get('me/disputes/open') disputes(@CurrentUser() u: AuthUser) { return this.s.openDisputes(u); }
  @Get('me/contracts/ending-soon') ending(@CurrentUser() u: AuthUser, @Query('days') d?: string) { return this.s.endingSoon(u, Number(d)); }
  @Get('me/activity/weekly') weekly(@CurrentUser() u: AuthUser, @Query('weeks') w?: string) { return this.s.weeklyActivity(u, Number(w)); }
  @Get('me/proposals/by-status') pStatus(@CurrentUser() u: AuthUser) { return this.s.proposalsByStatus(u); }
  @Get('me/proposals/outcomes') outcomes(@CurrentUser() u: AuthUser, @Query('months') m?: string) { return this.s.proposalOutcomes(u, Number(m)); }
  @Get('me/clients/repeat') repeat(@CurrentUser() u: AuthUser) { return this.s.repeatClients(u); }
  @Get('me/earnings/forecast') forecast(@CurrentUser() u: AuthUser) { return this.s.earningsForecast(u); }
  @Get('me/opportunities') opportunities(@CurrentUser() u: AuthUser) { return this.s.opportunities(u); }
  @Get('me/hiring/funnel') funnel(@CurrentUser() u: AuthUser) { return this.s.hiringFunnel(u); }
  @Get('me/hiring/time-to-hire') tth(@CurrentUser() u: AuthUser) { return this.s.timeToHire(u); }
  @Get('me/spending/monthly') spending(@CurrentUser() u: AuthUser, @Query('months') m?: string) { return this.s.spendingMonthly(u, Number(m)); }
  @Get('me/contracts/cost-overview') cost(@CurrentUser() u: AuthUser) { return this.s.costOverview(u); }
}

@Controller('admin')
@UseGuards(AuthGuard)
@Roles('admin')
export class PulseAdminController {
  constructor(private s: PulseAdminService) {}
  @Get('kyc/summary') kyc() { return this.s.kycSummary(); }
  @Get('disputes/aging') aging() { return this.s.disputeAging(); }
  @Get('fees/monthly') fees(@Query('months') m?: string) { return this.s.feesMonthly(Number(m)); }
  @Get('contracts/health') health() { return this.s.contractHealth(); }
  @Get('retention') retention() { return this.s.retention(); }
  @Get('messages/volume') msgs(@Query('days') d?: string) { return this.s.messageVolume(Number(d)); }
  @Get('notifications/volume') notifs(@Query('days') d?: string) { return this.s.notificationVolume(Number(d)); }
  @Get('jobs/funnel') funnel() { return this.s.jobFunnel(); }
  @Get('locked-users') locked() { return this.s.lockedUsers(); }
  @Get('security/failed-logins') failed(@Query('days') d?: string) { return this.s.failedLogins(Number(d)); }
  @Get('contracts/quiet') quiet(@Query('days') d?: string) { return this.s.quietContracts(Number(d)); }
}

@Module({
  providers: [PulsePublicService, PulseMeService, PulseAdminService],
  controllers: [PulsePublicController, PulseMeController, PulseAdminController],
})
export class PulseModule {}
