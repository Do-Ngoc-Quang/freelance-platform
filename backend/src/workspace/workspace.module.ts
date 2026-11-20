import { BadRequestException, Controller, ForbiddenException, Get, Header, Inject, Injectable, Module, NotFoundException, Param, ParseUUIDPipe, Query, UseGuards } from '@nestjs/common';
import { Pool } from 'pg';
import { PG } from '../db';
import { AuthGuard, AuthUser, CurrentUser, Roles } from '../auth';
import { csvCell } from '../contracts';
import { splitFee } from '../payments';

const clamp = (v: unknown, def: number, max: number) => Math.min(Math.max(Number(v) || def, 1), max);
const csv = (head: string[], lines: unknown[][]) => '﻿' + [head, ...lines].map((l) => l.map(csvCell).join(',')).join('\r\n') + '\r\n';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const num = (v: unknown) => Number(v);
const ids = (raw: string | undefined, max: number) => {
  const list = (raw ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  if (list.length < 2 || list.length > max || list.some((s) => !UUID.test(s)) || new Set(list).size !== list.length) throw new BadRequestException(`ids cần 2–${max} mã khác nhau`);
  return list;
};

/** Dữ liệu công khai theo kỹ năng, thị trường và lịch sử làm việc. Chỉ đọc. */
@Injectable()
export class WorkspacePublicService {
  constructor(@Inject(PG) private db: Pool) {}

  private async skill(name: string) {
    const s = (await this.db.query(`SELECT id, name::text AS name FROM skills WHERE name=$1`, [name])).rows[0];
    if (!s) throw new NotFoundException();
    return s as { id: number; name: string };
  }

  /** Kỹ năng phổ biến: số freelancer có kỹ năng và số việc đang mở cần kỹ năng. */
  async popularSkills(limit = 20) {
    const { rows } = await this.db.query(
      `SELECT name, freelancers, open_jobs FROM (
         SELECT s.name::text AS name,
           (SELECT count(*) FROM freelancer_skills fs JOIN users u ON u.id=fs.freelancer_id WHERE fs.skill_id=s.id AND u.is_active AND u.anonymized_at IS NULL)::int AS freelancers,
           (SELECT count(*) FROM job_skills js JOIN jobs j ON j.id=js.job_id WHERE js.skill_id=s.id AND j.status='open')::int AS open_jobs
         FROM skills s) t WHERE freelancers + open_jobs > 0 ORDER BY freelancers + open_jobs DESC, name LIMIT $1`, [clamp(limit, 20, 50)]);
    return { items: rows };
  }

  async skillFreelancers(name: string, limit = 10) {
    const s = await this.skill(name);
    const { rows } = await this.db.query(
      `SELECT u.id, u.full_name, p.headline, p.hourly_rate, p.rating_avg, p.rating_count, p.availability
       FROM freelancer_skills fs JOIN freelancer_profiles p ON p.user_id=fs.freelancer_id JOIN users u ON u.id=p.user_id
       WHERE fs.skill_id=$1 AND u.is_active AND u.anonymized_at IS NULL
       ORDER BY p.rating_avg DESC, p.rating_count DESC, u.id LIMIT $2`, [s.id, clamp(limit, 10, 30)]);
    return { skill: s.name, items: rows };
  }

  async skillJobs(name: string, limit = 10) {
    const s = await this.skill(name);
    const { rows } = await this.db.query(
      `SELECT j.id, j.title, j.budget_min, j.budget_max, j.created_at FROM job_skills js JOIN jobs j ON j.id=js.job_id
       WHERE js.skill_id=$1 AND j.status='open' ORDER BY j.created_at DESC, j.id LIMIT $2`, [s.id, clamp(limit, 10, 30)]);
    return { skill: s.name, items: rows };
  }

  /** Phân bố người dùng đang hoạt động theo quốc gia. */
  async countries() {
    const { rows } = await this.db.query(
      `SELECT country_code, count(*) FILTER (WHERE role='freelancer')::int AS freelancers, count(*) FILTER (WHERE role='client')::int AS clients
       FROM users WHERE role IN ('freelancer','client') AND is_active AND anonymized_at IS NULL GROUP BY country_code ORDER BY count(*) DESC, country_code LIMIT 50`);
    return { items: rows };
  }

  async recentJobs(limit = 10) {
    const { rows } = await this.db.query(
      `SELECT id, title, budget_min, budget_max, created_at FROM jobs WHERE status='open' ORDER BY created_at DESC, id LIMIT $1`, [clamp(limit, 10, 30)]);
    return { items: rows };
  }

  /** Số việc đăng mới và hợp đồng mới mỗi ngày trong `days` ngày gần nhất (kể cả ngày bằng 0). */
  async activity(days = 30) {
    const n = clamp(days, 30, 90);
    const { rows } = await this.db.query(
      `SELECT to_char(d, 'YYYY-MM-DD') AS day,
         (SELECT count(*) FROM jobs WHERE status <> 'draft' AND created_at::date = d)::int AS jobs,
         (SELECT count(*) FROM contracts WHERE created_at::date = d)::int AS contracts
       FROM generate_series(current_date - ($1::int - 1), current_date, interval '1 day') AS g(d) ORDER BY d`, [n]);
    return { days: n, items: rows };
  }

  /** Hợp đồng đã hoàn thành của freelancer (công khai): việc, ngày bắt đầu, điểm đánh giá nhận được. */
  async workHistory(id: string) {
    if (!(await this.db.query(`SELECT 1 FROM freelancer_profiles WHERE user_id=$1`, [id])).rowCount) throw new NotFoundException();
    const { rows } = await this.db.query(
      `SELECT c.id AS contract_id, j.title AS job_title, c.created_at, r.rating
       FROM contracts c JOIN jobs j ON j.id=c.job_id LEFT JOIN reviews r ON r.contract_id=c.id AND r.target_id=c.freelancer_id
       WHERE c.freelancer_id=$1 AND c.status='completed' ORDER BY c.created_at DESC, c.id LIMIT 50`, [id]);
    return { items: rows };
  }

  /** So sánh 2–3 freelancer cạnh nhau. */
  async compareFreelancers(raw?: string) {
    const list = ids(raw, 3);
    const { rows } = await this.db.query(
      `SELECT u.id, u.full_name, u.country_code, p.headline, p.hourly_rate, p.rating_avg, p.rating_count, p.availability,
         (SELECT count(*)::int FROM contracts c WHERE c.freelancer_id=u.id AND c.status='completed') AS completed,
         COALESCE((SELECT array_agg(s.name::text ORDER BY s.name) FROM freelancer_skills fs JOIN skills s ON s.id=fs.skill_id WHERE fs.freelancer_id=u.id), '{}') AS skills
       FROM users u JOIN freelancer_profiles p ON p.user_id=u.id WHERE u.id = ANY($1::uuid[]) AND u.is_active AND u.anonymized_at IS NULL`, [list]);
    if (rows.length !== list.length) throw new NotFoundException();
    return { items: list.map((id) => rows.find((r) => r.id === id)) };
  }
}

/** Công cụ thu chi, việc cần làm và tìm kiếm cá nhân. */
@Injectable()
export class WorkspaceMeService {
  constructor(@Inject(PG) private db: Pool) {}

  private fl(u: AuthUser) { if (u.role !== 'freelancer') throw new ForbiddenException(); }
  private cl(u: AuthUser) { if (u.role !== 'client') throw new ForbiddenException(); }

  async earningsMonthly(u: AuthUser, months = 12) {
    this.fl(u);
    const n = clamp(months, 12, 36);
    const { rows } = await this.db.query(
      `SELECT to_char(date_trunc('month', l.created_at), 'YYYY-MM') AS month, sum(l.amount)::bigint AS amount
       FROM ledger_entries l JOIN milestones m ON m.id=l.milestone_id JOIN contracts c ON c.id=m.contract_id
       WHERE c.freelancer_id=$1 AND l.account='freelancer' AND l.created_at >= date_trunc('month', now()) - make_interval(months => $2::int - 1)
       GROUP BY 1 ORDER BY 1`, [u.id, n]);
    const items = rows.map((r) => ({ month: r.month, amount: num(r.amount) }));
    const total = items.reduce((a, r) => a + r.amount, 0);
    return { months: n, total, average: items.length ? Math.round(total / items.length) : 0, best: items.reduce<typeof items[0] | null>((b, r) => (!b || r.amount > b.amount ? r : b), null), items };
  }

  async earningsByClient(u: AuthUser) {
    this.fl(u);
    const { rows } = await this.db.query(
      `SELECT cu.id AS client_id, cu.full_name, sum(l.amount)::bigint AS amount, count(DISTINCT c.id)::int AS contracts
       FROM ledger_entries l JOIN milestones m ON m.id=l.milestone_id JOIN contracts c ON c.id=m.contract_id JOIN users cu ON cu.id=c.client_id
       WHERE c.freelancer_id=$1 AND l.account='freelancer' GROUP BY cu.id, cu.full_name ORDER BY amount DESC, cu.id LIMIT 50`, [u.id]);
    return { items: rows.map((r) => ({ ...r, amount: num(r.amount) })) };
  }

  async spendingByFreelancer(u: AuthUser) {
    this.cl(u);
    const { rows } = await this.db.query(
      `SELECT fu.id AS freelancer_id, fu.full_name, (-sum(l.amount))::bigint AS amount, count(DISTINCT c.id)::int AS contracts
       FROM ledger_entries l JOIN milestones m ON m.id=l.milestone_id JOIN contracts c ON c.id=m.contract_id JOIN users fu ON fu.id=c.freelancer_id
       WHERE c.client_id=$1 AND l.account='client' GROUP BY fu.id, fu.full_name ORDER BY amount DESC, fu.id LIMIT 50`, [u.id]);
    return { items: rows.map((r) => ({ ...r, amount: num(r.amount) })) };
  }

  /** Tổng hợp theo năm để kê khai thuế: freelancer thấy thu nhập gộp, phí và thực nhận; khách hàng thấy chi và hoàn. */
  async taxSummary(u: AuthUser, year?: string) {
    if (u.role !== 'client' && u.role !== 'freelancer') throw new ForbiddenException();
    const y = year === undefined ? new Date().getUTCFullYear() : Number(year);
    if (!Number.isInteger(y) || y < 2000 || y > 2100) throw new BadRequestException('year không hợp lệ');
    const own = u.role === 'client' ? 'c.client_id=$1' : 'c.freelancer_id=$1';
    const { rows } = await this.db.query(
      `SELECT l.account, sum(l.amount)::bigint AS total FROM ledger_entries l JOIN milestones m ON m.id=l.milestone_id JOIN contracts c ON c.id=m.contract_id
       WHERE ${own} AND extract(year FROM l.created_at)=$2 GROUP BY l.account`, [u.id, y]);
    const s = (a: string) => num(rows.find((r) => r.account === a)?.total ?? 0);
    if (u.role === 'client') return { year: y, role: u.role, funded: -s('client'), refunded: s('refund'), netSpent: -s('client') - s('refund') };
    return { year: y, role: u.role, gross: s('freelancer') + s('platform_fee'), fees: s('platform_fee'), net: s('freelancer') };
  }

  /** Tiền dự kiến nhận từ giai đoạn đang làm/chờ duyệt, ước tính sau phí theo hợp đồng. */
  async expectedPayments(u: AuthUser) {
    this.fl(u);
    const { rows } = await this.db.query(
      `SELECT m.id AS milestone_id, m.title, m.amount::bigint AS amount, m.status, m.due_date, c.id AS contract_id, c.platform_fee_bps, j.title AS job_title
       FROM milestones m JOIN contracts c ON c.id=m.contract_id JOIN jobs j ON j.id=c.job_id
       WHERE c.freelancer_id=$1 AND c.status IN ('active','disputed') AND m.status IN ('funded','submitted','approved')
       ORDER BY m.due_date NULLS LAST, m.position LIMIT 100`, [u.id]);
    const items = rows.map((r) => ({ milestone_id: r.milestone_id, title: r.title, amount: num(r.amount), status: r.status, due_date: r.due_date,
      contract_id: r.contract_id, job_title: r.job_title, expectedNet: splitFee(num(r.amount), r.platform_fee_bps).net }));
    return { total: items.reduce((a, r) => a + r.amount, 0), expectedNet: items.reduce((a, r) => a + r.expectedNet, 0), items };
  }

  async awaitingApproval(u: AuthUser) {
    this.cl(u);
    const { rows } = await this.db.query(
      `SELECT m.id AS milestone_id, m.title, m.amount::bigint AS amount, m.due_date, c.id AS contract_id, j.title AS job_title
       FROM milestones m JOIN contracts c ON c.id=m.contract_id JOIN jobs j ON j.id=c.job_id
       WHERE c.client_id=$1 AND c.status='active' AND m.status='submitted' ORDER BY m.due_date NULLS LAST, m.position LIMIT 100`, [u.id]);
    return { items: rows.map((r) => ({ ...r, amount: num(r.amount) })) };
  }

  async awaitingFunding(u: AuthUser) {
    this.cl(u);
    const { rows } = await this.db.query(
      `SELECT m.id AS milestone_id, m.title, m.amount::bigint AS amount, m.due_date, c.id AS contract_id, j.title AS job_title
       FROM milestones m JOIN contracts c ON c.id=m.contract_id JOIN jobs j ON j.id=c.job_id
       WHERE c.client_id=$1 AND c.status='active' AND m.status='pending' ORDER BY m.due_date NULLS LAST, m.position LIMIT 100`, [u.id]);
    return { total: rows.reduce((a, r) => a + num(r.amount), 0), items: rows.map((r) => ({ ...r, amount: num(r.amount) })) };
  }

  /** Tiền của khách hàng: chờ nạp, đang ký quỹ, đã giải ngân. */
  async budgetSummary(u: AuthUser) {
    this.cl(u);
    const { rows } = await this.db.query(
      `SELECT m.status, sum(m.amount)::bigint AS total FROM milestones m JOIN contracts c ON c.id=m.contract_id
       WHERE c.client_id=$1 AND c.status IN ('active','disputed','completed') GROUP BY m.status`, [u.id]);
    const s = (...st: string[]) => rows.filter((r) => st.includes(r.status)).reduce((a, r) => a + num(r.total), 0);
    return { pendingFunding: s('pending'), inEscrow: s('funded', 'submitted', 'approved', 'disputed'), released: s('released') };
  }

  async staleJobs(u: AuthUser, days = 7) {
    this.cl(u);
    const n = clamp(days, 7, 90);
    const { rows } = await this.db.query(
      `SELECT j.id, j.title, j.created_at FROM jobs j WHERE j.client_id=$1 AND j.status='open' AND j.created_at < now() - make_interval(days => $2::int)
         AND NOT EXISTS (SELECT 1 FROM proposals p WHERE p.job_id=j.id) ORDER BY j.created_at, j.id LIMIT 50`, [u.id, n]);
    return { days: n, items: rows };
  }

  /** Báo giá chưa có phản hồi sau `days` ngày. */
  async agingProposals(u: AuthUser, days = 7) {
    this.fl(u);
    const n = clamp(days, 7, 90);
    const { rows } = await this.db.query(
      `SELECT p.id, p.bid_amount::bigint AS bid_amount, p.created_at, j.id AS job_id, j.title AS job_title
       FROM proposals p JOIN jobs j ON j.id=p.job_id WHERE p.freelancer_id=$1 AND p.status='submitted' AND j.status='open'
         AND p.created_at < now() - make_interval(days => $2::int) ORDER BY p.created_at, p.id LIMIT 50`, [u.id, n]);
    return { days: n, items: rows.map((r) => ({ ...r, bid_amount: num(r.bid_amount) })) };
  }

  /** Kỹ năng đang được việc mở cần nhiều mà freelancer chưa có. */
  async skillGaps(u: AuthUser) {
    this.fl(u);
    const { rows } = await this.db.query(
      `SELECT s.name::text AS name, count(*)::int AS open_jobs FROM job_skills js JOIN jobs j ON j.id=js.job_id AND j.status='open' JOIN skills s ON s.id=js.skill_id
       WHERE NOT EXISTS (SELECT 1 FROM freelancer_skills fs WHERE fs.freelancer_id=$1 AND fs.skill_id=js.skill_id)
       GROUP BY s.name ORDER BY open_jobs DESC, s.name LIMIT 10`, [u.id]);
    return { items: rows };
  }

  /** So giá theo giờ của mình với freelancer cùng kỹ năng. */
  async rateBenchmark(u: AuthUser) {
    this.fl(u);
    const me = (await this.db.query(`SELECT hourly_rate FROM freelancer_profiles WHERE user_id=$1`, [u.id])).rows[0];
    const mine = me?.hourly_rate === null || me?.hourly_rate === undefined ? null : num(me.hourly_rate);
    const { rows } = await this.db.query(
      `SELECT DISTINCT p.user_id, p.hourly_rate FROM freelancer_skills fs JOIN freelancer_skills mine ON mine.skill_id=fs.skill_id AND mine.freelancer_id=$1
       JOIN freelancer_profiles p ON p.user_id=fs.freelancer_id WHERE fs.freelancer_id <> $1 AND p.hourly_rate IS NOT NULL`, [u.id]);
    const rates = rows.map((r) => num(r.hourly_rate)).sort((a, b) => a - b);
    const avg = rates.length ? Math.round(rates.reduce((a, b) => a + b, 0) / rates.length) : null;
    const median = rates.length ? rates[Math.floor(rates.length / 2)] : null;
    const percentile = mine !== null && rates.length ? Math.round((rates.filter((r) => r < mine).length / rates.length) * 100) : null;
    return { myRate: mine, peers: rates.length, average: avg, median, percentile };
  }

  /** Lời mời còn hiệu lực: việc đang mở và mình chưa báo giá. */
  async inviteSummary(u: AuthUser) {
    this.fl(u);
    const r = (await this.db.query(
      `SELECT count(*)::int AS pending, min(i.created_at) AS oldest FROM job_invites i JOIN jobs j ON j.id=i.job_id
       WHERE i.freelancer_id=$1 AND j.status='open' AND NOT EXISTS (SELECT 1 FROM proposals p WHERE p.job_id=i.job_id AND p.freelancer_id=$1)`, [u.id])).rows[0];
    return { pending: r.pending, oldest: r.oldest };
  }

  /** Số việc cần làm ngay, theo vai trò; dùng cho huy hiệu ở trang tổng quan. */
  async tasks(u: AuthUser) {
    if (u.role === 'client') {
      const [a, f, s] = await Promise.all([this.awaitingApproval(u), this.awaitingFunding(u), this.staleJobs(u)]);
      return { role: u.role, awaitingApproval: a.items.length, awaitingFunding: f.items.length, staleJobs: s.items.length, total: a.items.length + f.items.length + s.items.length };
    }
    if (u.role === 'freelancer') {
      const rev = (await this.db.query(
        `SELECT count(*)::int AS n FROM milestones m JOIN contracts c ON c.id=m.contract_id WHERE c.freelancer_id=$1 AND c.status='active' AND m.status='funded' AND m.revision_count > 0`, [u.id])).rows[0].n;
      const over = (await this.db.query(
        `SELECT count(*)::int AS n FROM milestones m JOIN contracts c ON c.id=m.contract_id WHERE c.freelancer_id=$1 AND c.status='active' AND m.status IN ('funded') AND m.due_date < current_date`, [u.id])).rows[0].n;
      const [inv, ag] = await Promise.all([this.inviteSummary(u), this.agingProposals(u)]);
      return { role: u.role, revisionRequests: rev, overdue: over, pendingInvites: inv.pending, agingProposals: ag.items.length, total: rev + over + inv.pending + ag.items.length };
    }
    throw new ForbiddenException();
  }

  /** Tìm trong tin nhắn các hợp đồng của mình. */
  async searchMessages(u: AuthUser, q?: string) {
    const term = (q ?? '').trim();
    if (term.length < 2 || term.length > 100) throw new BadRequestException('q cần 2–100 ký tự');
    const { rows } = await this.db.query(
      `SELECT m.id, m.contract_id, j.title AS job_title, m.sender_id, left(m.body, 160) AS snippet, m.created_at
       FROM messages m JOIN contracts c ON c.id=m.contract_id JOIN jobs j ON j.id=c.job_id
       WHERE (c.client_id=$1 OR c.freelancer_id=$1) AND strpos(lower(m.body), lower($2)) > 0 ORDER BY m.id DESC LIMIT 30`, [u.id, term]);
    return { items: rows.map((r) => ({ ...r, id: num(r.id), mine: r.sender_id === u.id })) };
  }

  async searchNotifications(u: AuthUser, q?: string) {
    const term = (q ?? '').trim();
    if (term.length < 2 || term.length > 100) throw new BadRequestException('q cần 2–100 ký tự');
    const { rows } = await this.db.query(
      `SELECT id, type, title, link, read_at, created_at FROM notifications WHERE user_id=$1 AND strpos(lower(title), lower($2)) > 0 ORDER BY id DESC LIMIT 30`, [u.id, term]);
    return { items: rows.map((r) => ({ ...r, id: num(r.id) })) };
  }

  async notificationTypes(u: AuthUser) {
    const { rows } = await this.db.query(
      `SELECT type, count(*)::int AS total, count(*) FILTER (WHERE read_at IS NULL)::int AS unread FROM notifications WHERE user_id=$1 GROUP BY type ORDER BY total DESC, type`, [u.id]);
    return { items: rows };
  }

  /** Danh sách kiểm tra bảo mật tài khoản, kèm gợi ý. */
  async security(u: AuthUser) {
    const r = (await this.db.query(
      `SELECT kyc_status, (password_hash IS NOT NULL) AS has_password, (age_confirmed_at IS NOT NULL) AS age_confirmed,
         (SELECT count(*)::int FROM sessions s WHERE s.user_id=u.id AND s.revoked_at IS NULL AND s.expires_at > now()) AS active_sessions
       FROM users u WHERE u.id=$1`, [u.id])).rows[0];
    const tips: string[] = [];
    if (r.active_sessions > 3) tips.push('Có nhiều thiết bị đang đăng nhập; hãy đăng xuất các thiết bị không dùng.');
    if (r.kyc_status !== 'verified') tips.push('Hoàn tất xác minh danh tính để tăng độ tin cậy.');
    if (!r.has_password) tips.push('Tài khoản chưa đặt mật khẩu.');
    return { activeSessions: r.active_sessions, kycStatus: r.kyc_status, hasPassword: r.has_password, ageConfirmed: r.age_confirmed, tips };
  }

  /** Xuất CSV nhật ký thao tác của chính mình. */
  async activityCsv(u: AuthUser) {
    const { rows } = await this.db.query(`SELECT id, created_at, action, entity, entity_id FROM audit_log WHERE actor_id=$1 ORDER BY id DESC LIMIT 5000`, [u.id]);
    return csv(['Số', 'Thời gian', 'Hành động', 'Đối tượng', 'Mã đối tượng'], rows.map((r) => [r.id, new Date(r.created_at).toISOString(), r.action, r.entity, r.entity_id]));
  }

  /** Hai bên của hợp đồng (chỉ các bên hoặc quản trị). */
  async participants(contractId: string, u: AuthUser) {
    const c = (await this.db.query(`SELECT client_id, freelancer_id FROM contracts WHERE id=$1`, [contractId])).rows[0];
    if (!c) throw new NotFoundException();
    if (u.role !== 'admin' && c.client_id !== u.id && c.freelancer_id !== u.id) throw new ForbiddenException();
    const { rows } = await this.db.query(`SELECT id, full_name, role, country_code FROM users WHERE id = ANY($1::uuid[])`, [[c.client_id, c.freelancer_id]]);
    const by = (id: string) => rows.find((r) => r.id === id);
    return { client: by(c.client_id), freelancer: by(c.freelancer_id) };
  }

  /** So sánh 2–4 báo giá của một việc (chủ việc). */
  async compareProposals(jobId: string, u: AuthUser, raw?: string) {
    const list = ids(raw, 4);
    const j = (await this.db.query(`SELECT client_id FROM jobs WHERE id=$1`, [jobId])).rows[0];
    if (!j) throw new NotFoundException();
    if (j.client_id !== u.id) throw new ForbiddenException();
    const { rows } = await this.db.query(
      `SELECT p.id, p.bid_amount::bigint AS bid_amount, p.status, p.created_at, u.id AS freelancer_id, u.full_name, f.hourly_rate, f.rating_avg, f.rating_count,
         (SELECT count(*)::int FROM job_skills js JOIN freelancer_skills fs ON fs.skill_id=js.skill_id AND fs.freelancer_id=p.freelancer_id WHERE js.job_id=p.job_id) AS shared_skills
       FROM proposals p JOIN users u ON u.id=p.freelancer_id LEFT JOIN freelancer_profiles f ON f.user_id=u.id WHERE p.job_id=$1 AND p.id = ANY($2::uuid[])`, [jobId, list]);
    if (rows.length !== list.length) throw new NotFoundException();
    return { items: list.map((id) => rows.find((r) => r.id === id)).map((r) => ({ ...r, bid_amount: num(r.bid_amount) })) };
  }
}

/** Công cụ vận hành cho quản trị viên. */
@Injectable()
export class WorkspaceAdminService {
  constructor(@Inject(PG) private db: Pool) {}

  async signups(days = 30) {
    const n = clamp(days, 30, 90);
    const { rows } = await this.db.query(
      `SELECT to_char(d, 'YYYY-MM-DD') AS day,
         (SELECT count(*) FROM users WHERE role='client' AND created_at::date = d)::int AS clients,
         (SELECT count(*) FROM users WHERE role='freelancer' AND created_at::date = d)::int AS freelancers
       FROM generate_series(current_date - ($1::int - 1), current_date, interval '1 day') AS g(d) ORDER BY d`, [n]);
    return { days: n, total: rows.reduce((a, r) => a + r.clients + r.freelancers, 0), items: rows };
  }

  /** Người dùng đang hoạt động, đăng ký trước `days` ngày và không có phiên đăng nhập nào kể từ đó. */
  async inactiveUsers(days = 30, limit = 50) {
    const n = clamp(days, 30, 365);
    const { rows } = await this.db.query(
      `SELECT u.id, u.full_name, u.role, u.created_at, (SELECT max(created_at) FROM sessions s WHERE s.user_id=u.id) AS last_login
       FROM users u WHERE u.role <> 'admin' AND u.is_active AND u.anonymized_at IS NULL AND u.created_at < now() - make_interval(days => $1::int)
         AND NOT EXISTS (SELECT 1 FROM sessions s WHERE s.user_id=u.id AND s.created_at >= now() - make_interval(days => $1::int))
       ORDER BY u.created_at, u.id LIMIT $2`, [n, clamp(limit, 50, 200)]);
    return { days: n, items: rows };
  }

  async staleJobs(days = 30) {
    const n = clamp(days, 30, 365);
    const { rows } = await this.db.query(
      `SELECT j.id, j.title, j.created_at, u.full_name AS client_name FROM jobs j JOIN users u ON u.id=j.client_id
       WHERE j.status='open' AND j.created_at < now() - make_interval(days => $1::int) AND NOT EXISTS (SELECT 1 FROM proposals p WHERE p.job_id=j.id)
       ORDER BY j.created_at, j.id LIMIT 100`, [n]);
    return { days: n, items: rows };
  }

  /** Số dư từng tài khoản sổ cái theo tiền tệ; tổng phải bằng 0. Chỉ đọc. */
  async ledgerSummary() {
    const { rows } = await this.db.query(`SELECT account, currency, sum(amount)::bigint AS balance, count(*)::int AS entries FROM ledger_entries GROUP BY account, currency ORDER BY currency, account`);
    const items = rows.map((r) => ({ account: r.account, currency: r.currency, balance: num(r.balance), entries: r.entries }));
    const total = items.reduce((a, r) => a + r.balance, 0);
    return { balanced: total === 0, total, items };
  }

  /** Giai đoạn đang làm hoặc chờ duyệt đã quá hạn hơn `days` ngày. */
  async stuckMilestones(days = 7) {
    const n = clamp(days, 7, 365);
    const { rows } = await this.db.query(
      `SELECT m.id AS milestone_id, m.title, m.amount::bigint AS amount, m.status, m.due_date, c.id AS contract_id, j.title AS job_title,
              (current_date - m.due_date)::int AS days_overdue
       FROM milestones m JOIN contracts c ON c.id=m.contract_id JOIN jobs j ON j.id=c.job_id
       WHERE c.status IN ('active','disputed') AND m.status IN ('funded','submitted','disputed') AND m.due_date < current_date - $1::int
       ORDER BY m.due_date, m.id LIMIT 100`, [n]);
    return { days: n, items: rows.map((r) => ({ ...r, amount: num(r.amount) })) };
  }

  async auditActions(days = 30) {
    const n = clamp(days, 30, 365);
    const { rows } = await this.db.query(
      `SELECT action, count(*)::int AS total FROM audit_log WHERE created_at >= now() - make_interval(days => $1::int) GROUP BY action ORDER BY total DESC, action LIMIT 100`, [n]);
    return { days: n, items: rows };
  }

  /** Dòng thời gian gộp của một người dùng: nhật ký, việc đăng, hợp đồng. */
  async userTimeline(id: string) {
    if (!(await this.db.query(`SELECT 1 FROM users WHERE id=$1`, [id])).rowCount) throw new NotFoundException();
    const { rows } = await this.db.query(
      `SELECT * FROM (
         SELECT created_at, 'audit' AS kind, action AS label, entity_id AS ref FROM audit_log WHERE actor_id=$1 OR (entity='user' AND entity_id=$1::text)
         UNION ALL SELECT created_at, 'job', title, id::text FROM jobs WHERE client_id=$1
         UNION ALL SELECT c.created_at, 'contract', j.title, c.id::text FROM contracts c JOIN jobs j ON j.id=c.job_id WHERE c.client_id=$1 OR c.freelancer_id=$1
       ) t ORDER BY created_at DESC, ref LIMIT 50`, [id]);
    return { items: rows };
  }

  async countries() {
    const { rows } = await this.db.query(
      `SELECT country_code, count(*)::int AS total, count(*) FILTER (WHERE NOT is_active)::int AS locked FROM users WHERE role <> 'admin' GROUP BY country_code ORDER BY total DESC, country_code`);
    return { items: rows };
  }
}

@Controller()
export class WorkspacePublicController {
  constructor(private s: WorkspacePublicService) {}
  @Get('skills/popular') popular(@Query('limit') l?: string) { return this.s.popularSkills(Number(l)); }
  @Get('skills/:name/freelancers') skillFreelancers(@Param('name') n: string, @Query('limit') l?: string) { return this.s.skillFreelancers(n, Number(l)); }
  @Get('skills/:name/jobs') skillJobs(@Param('name') n: string, @Query('limit') l?: string) { return this.s.skillJobs(n, Number(l)); }
  @Get('market/countries') countries() { return this.s.countries(); }
  @Get('market/recent-jobs') recent(@Query('limit') l?: string) { return this.s.recentJobs(Number(l)); }
  @Get('market/activity') activity(@Query('days') d?: string) { return this.s.activity(Number(d)); }
  @Get('freelancers/:id/work-history') history(@Param('id', ParseUUIDPipe) id: string) { return this.s.workHistory(id); }
  @Get('compare/freelancers') compare(@Query('ids') ids?: string) { return this.s.compareFreelancers(ids); }
}

@Controller()
@UseGuards(AuthGuard)
export class WorkspaceMeController {
  constructor(private s: WorkspaceMeService) {}
  @Get('me/earnings/monthly') earnings(@CurrentUser() u: AuthUser, @Query('months') m?: string) { return this.s.earningsMonthly(u, Number(m)); }
  @Get('me/earnings/by-client') byClient(@CurrentUser() u: AuthUser) { return this.s.earningsByClient(u); }
  @Get('me/spending/by-freelancer') byFreelancer(@CurrentUser() u: AuthUser) { return this.s.spendingByFreelancer(u); }
  @Get('me/tax-summary') tax(@CurrentUser() u: AuthUser, @Query('year') y?: string) { return this.s.taxSummary(u, y); }
  @Get('me/payments/expected') expected(@CurrentUser() u: AuthUser) { return this.s.expectedPayments(u); }
  @Get('me/milestones/awaiting-approval') approval(@CurrentUser() u: AuthUser) { return this.s.awaitingApproval(u); }
  @Get('me/milestones/awaiting-funding') funding(@CurrentUser() u: AuthUser) { return this.s.awaitingFunding(u); }
  @Get('me/budget-summary') budget(@CurrentUser() u: AuthUser) { return this.s.budgetSummary(u); }
  @Get('me/jobs/stale') stale(@CurrentUser() u: AuthUser, @Query('days') d?: string) { return this.s.staleJobs(u, Number(d)); }
  @Get('me/proposals/aging') aging(@CurrentUser() u: AuthUser, @Query('days') d?: string) { return this.s.agingProposals(u, Number(d)); }
  @Get('me/skills/gaps') gaps(@CurrentUser() u: AuthUser) { return this.s.skillGaps(u); }
  @Get('me/rate-benchmark') rate(@CurrentUser() u: AuthUser) { return this.s.rateBenchmark(u); }
  @Get('me/invites/summary') invites(@CurrentUser() u: AuthUser) { return this.s.inviteSummary(u); }
  @Get('me/tasks') tasks(@CurrentUser() u: AuthUser) { return this.s.tasks(u); }
  @Get('me/messages/search') msgSearch(@CurrentUser() u: AuthUser, @Query('q') q?: string) { return this.s.searchMessages(u, q); }
  @Get('me/notifications/search') notifSearch(@CurrentUser() u: AuthUser, @Query('q') q?: string) { return this.s.searchNotifications(u, q); }
  @Get('me/notifications/by-type') notifTypes(@CurrentUser() u: AuthUser) { return this.s.notificationTypes(u); }
  @Get('me/security') security(@CurrentUser() u: AuthUser) { return this.s.security(u); }
  @Get('me/activity/export') @Header('Content-Type', 'text/csv; charset=utf-8') @Header('Content-Disposition', 'attachment; filename="nhat-ky-cua-toi.csv"')
  activityCsv(@CurrentUser() u: AuthUser) { return this.s.activityCsv(u); }
  @Get('contracts/:id/participants') participants(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) { return this.s.participants(id, u); }
  @Get('jobs/:id/proposals/compare') @Roles('client') compareProposals(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser, @Query('ids') ids?: string) { return this.s.compareProposals(id, u, ids); }
}

@Controller('admin')
@UseGuards(AuthGuard)
@Roles('admin')
export class WorkspaceAdminController {
  constructor(private s: WorkspaceAdminService) {}
  @Get('stats/signups') signups(@Query('days') d?: string) { return this.s.signups(Number(d)); }
  @Get('inactive-users') inactive(@Query('days') d?: string, @Query('limit') l?: string) { return this.s.inactiveUsers(Number(d), Number(l)); }
  @Get('stale-jobs') stale(@Query('days') d?: string) { return this.s.staleJobs(Number(d)); }
  @Get('ledger/summary') ledger() { return this.s.ledgerSummary(); }
  @Get('milestones/stuck') stuck(@Query('days') d?: string) { return this.s.stuckMilestones(Number(d)); }
  @Get('audit/actions') actions(@Query('days') d?: string) { return this.s.auditActions(Number(d)); }
  @Get('users/:id/timeline') timeline(@Param('id', ParseUUIDPipe) id: string) { return this.s.userTimeline(id); }
  @Get('countries') countries() { return this.s.countries(); }
}

@Module({
  providers: [WorkspacePublicService, WorkspaceMeService, WorkspaceAdminService],
  controllers: [WorkspacePublicController, WorkspaceMeController, WorkspaceAdminController],
})
export class WorkspaceModule {}
