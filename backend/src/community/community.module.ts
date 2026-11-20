import { BadRequestException, Body, ConflictException, Controller, Delete, ForbiddenException, Get, Header, HttpCode, Inject, Injectable, Module, NotFoundException, Param, ParseUUIDPipe, Post, Put, Query, UseGuards } from '@nestjs/common';
import { IsIn, IsString, Length, MaxLength, MinLength } from 'class-validator';
import { Pool } from 'pg';
import { PG } from '../db';
import { AuthGuard, AuthUser, CurrentUser, Roles } from '../auth';
import { csvCell } from '../contracts';

const clamp = (v: unknown, def: number, max: number) => Math.min(Math.max(Number(v) || def, 1), max);
const csv = (head: string[], lines: unknown[][]) => '﻿' + [head, ...lines].map((l) => l.map(csvCell).join(',')).join('\r\n') + '\r\n';
const UUID0 = '00000000-0000-0000-0000-000000000000';

class AccountDto { @IsString() @MinLength(2) @MaxLength(100) fullName: string; @IsString() @Length(2, 2) countryCode: string; }
class AvailabilityDto { @IsIn(['available', 'busy', 'away']) availability: string; }
class NoteDto { @IsString() @MinLength(3) @MaxLength(1000) note: string; }

/** Hồ sơ công khai của khách hàng, danh mục đầu tư, số liệu trang chủ, gợi ý freelancer cho việc. Chỉ đọc. */
@Injectable()
export class CommunityPublicService {
  constructor(@Inject(PG) private db: Pool) {}

  /** Hồ sơ công khai của khách hàng: không lộ email; đánh giá là điểm freelancer chấm cho họ. */
  async client(id: string) {
    const u = (await this.db.query(`SELECT id, full_name, country_code, created_at FROM users WHERE id=$1 AND role='client' AND anonymized_at IS NULL AND is_active`, [id])).rows[0];
    if (!u) throw new NotFoundException();
    const j = (await this.db.query(
      `SELECT count(*) FILTER (WHERE status <> 'draft')::int AS posted, count(*) FILTER (WHERE status='open')::int AS open FROM jobs WHERE client_id=$1`, [id])).rows[0];
    const c = (await this.db.query(
      `SELECT count(*) FILTER (WHERE status='completed')::int AS completed, count(DISTINCT freelancer_id)::int AS freelancers
       FROM contracts WHERE client_id=$1 AND status <> 'cancelled'`, [id])).rows[0];
    const r = (await this.db.query(`SELECT count(*)::int AS n, COALESCE(avg(rating),0)::numeric(3,2) AS avg FROM reviews WHERE target_id=$1`, [id])).rows[0];
    return { id: u.id, fullName: u.full_name, countryCode: u.country_code, memberSince: u.created_at,
      jobsPosted: j.posted, openJobs: j.open, contractsCompleted: c.completed, freelancersHired: c.freelancers,
      hireRate: j.posted ? Math.round((c.freelancers / j.posted) * 100) / 100 : 0, ratingCount: r.n, ratingAvg: Number(r.avg) };
  }

  async clientJobs(id: string, limit = 20) {
    if (!(await this.db.query(`SELECT 1 FROM users WHERE id=$1 AND role='client' AND anonymized_at IS NULL`, [id])).rowCount) throw new NotFoundException();
    const { rows } = await this.db.query(
      `SELECT id, title, budget_min, budget_max, created_at FROM jobs WHERE client_id=$1 AND status='open' ORDER BY created_at DESC, id LIMIT $2`, [id, clamp(limit, 20, 50)]);
    return { items: rows };
  }

  async portfolio(id: string) {
    if (!(await this.db.query(`SELECT 1 FROM freelancer_profiles WHERE user_id=$1`, [id])).rowCount) throw new NotFoundException();
    const { rows } = await this.db.query(`SELECT id, title, description, file_key, created_at FROM portfolio_items WHERE freelancer_id=$1 ORDER BY created_at DESC, id`, [id]);
    return { items: rows };
  }

  /** Số liệu tổng cho trang chủ, không chứa dữ liệu cá nhân. */
  async publicStats() {
    const r = (await this.db.query(
      `SELECT (SELECT count(*) FROM users WHERE role='freelancer' AND is_active AND anonymized_at IS NULL)::int AS freelancers,
              (SELECT count(*) FROM users WHERE role='client' AND is_active AND anonymized_at IS NULL)::int AS clients,
              (SELECT count(*) FROM jobs WHERE status='open')::int AS open_jobs,
              (SELECT count(*) FROM contracts WHERE status='completed')::int AS completed_contracts`)).rows[0];
    return { freelancers: r.freelancers, clients: r.clients, openJobs: r.open_jobs, completedContracts: r.completed_contracts };
  }

  /** Phân bố ngân sách tối đa của việc đang mở theo các khoảng cố định. */
  async budgetHistogram() {
    const edges = [0, 1_000_000, 5_000_000, 20_000_000, 50_000_000];
    const { rows } = await this.db.query(`SELECT budget_max FROM jobs WHERE status='open' AND budget_max IS NOT NULL`);
    const labels = ['dưới 1 triệu', '1–5 triệu', '5–20 triệu', '20–50 triệu', 'trên 50 triệu'];
    const counts = edges.map(() => 0);
    for (const r of rows) { const v = Number(r.budget_max); let i = edges.length - 1; while (i > 0 && v < edges[i]) i--; counts[i]++; }
    return { items: labels.map((label, i) => ({ label, count: counts[i] })) };
  }

  /** Freelancer đang rảnh phù hợp với việc (chủ việc), xếp theo số kỹ năng trùng. */
  async matches(jobId: string, clientId: string) {
    const j = (await this.db.query(`SELECT client_id FROM jobs WHERE id=$1`, [jobId])).rows[0];
    if (!j) throw new NotFoundException();
    if (j.client_id !== clientId) throw new ForbiddenException();
    const { rows } = await this.db.query(
      `SELECT u.id, u.full_name, p.headline, p.hourly_rate, p.rating_avg, count(*)::int AS shared_skills
       FROM job_skills js JOIN freelancer_skills fs ON fs.skill_id=js.skill_id JOIN freelancer_profiles p ON p.user_id=fs.freelancer_id JOIN users u ON u.id=p.user_id
       WHERE js.job_id=$1 AND p.availability='available' AND u.is_active AND u.anonymized_at IS NULL
         AND NOT EXISTS (SELECT 1 FROM proposals pr WHERE pr.job_id=$1 AND pr.freelancer_id=u.id)
       GROUP BY u.id, u.full_name, p.headline, p.hourly_rate, p.rating_avg
       ORDER BY shared_skills DESC, p.rating_avg DESC, u.id LIMIT 10`, [jobId]);
    return { items: rows };
  }
}

/** Công cụ cá nhân: đánh giá, hội thoại, tóm tắt hợp đồng, tài khoản, tệp, lịch sử việc. */
@Injectable()
export class CommunityMeService {
  constructor(@Inject(PG) private db: Pool) {}

  private async reviews(userId: string, col: 'target_id' | 'author_id', limit = 20, cursor?: string) {
    if (cursor && !/^\d{4}-\d{2}-\d{2}T[\d:.]+Z_[0-9a-f-]{36}$/.test(cursor)) throw new BadRequestException('cursor không hợp lệ');
    const [ts, id] = cursor ? cursor.split('_') : [null, null];
    const n = clamp(limit, 20, 50);
    const other = col === 'target_id' ? 'author_id' : 'target_id';
    const { rows } = await this.db.query(
      `SELECT r.id, r.contract_id, r.rating, r.comment, r.reply, r.created_at, o.full_name AS other_name, j.title AS job_title
       FROM reviews r JOIN users o ON o.id=r.${other} JOIN contracts c ON c.id=r.contract_id JOIN jobs j ON j.id=c.job_id
       WHERE r.${col}=$1 AND ($2::timestamptz IS NULL OR (r.created_at, r.id) < ($2::timestamptz, $3::uuid))
       ORDER BY r.created_at DESC, r.id DESC LIMIT $4`, [userId, ts, id, n + 1]);
    const items = rows.slice(0, n); const last = items[items.length - 1];
    return { items, nextCursor: rows.length > n ? `${new Date(last.created_at).toISOString()}_${last.id}` : null };
  }
  received(u: string, limit?: number, cursor?: string) { return this.reviews(u, 'target_id', limit, cursor); }
  given(u: string, limit?: number, cursor?: string) { return this.reviews(u, 'author_id', limit, cursor); }

  /** Mỗi hợp đồng một dòng: người bên kia, tin mới nhất, số tin chưa đọc; mới nhất trước. */
  async conversations(userId: string) {
    const { rows } = await this.db.query(
      `SELECT c.id AS contract_id, j.title AS job_title, o.full_name AS other_name, c.status,
              lm.body AS last_body, lm.created_at AS last_at, lm.sender_id AS last_sender,
              (SELECT count(*)::int FROM messages m WHERE m.contract_id=c.id AND m.sender_id <> $1
                 AND m.id > COALESCE((SELECT last_message_id FROM message_reads r WHERE r.user_id=$1 AND r.contract_id=c.id), 0)) AS unread
       FROM contracts c JOIN jobs j ON j.id=c.job_id
       JOIN users o ON o.id = CASE WHEN c.client_id=$1 THEN c.freelancer_id ELSE c.client_id END
       JOIN LATERAL (SELECT body, created_at, sender_id FROM messages m WHERE m.contract_id=c.id ORDER BY m.id DESC LIMIT 1) lm ON true
       WHERE c.client_id=$1 OR c.freelancer_id=$1 ORDER BY lm.created_at DESC LIMIT 100`, [userId]);
    return { items: rows.map((r) => ({ ...r, last_body: String(r.last_body).slice(0, 140) })) };
  }

  private async party(contractId: string, u: AuthUser) {
    const c = (await this.db.query(`SELECT c.*, j.title AS job_title FROM contracts c JOIN jobs j ON j.id=c.job_id WHERE c.id=$1`, [contractId])).rows[0];
    if (!c) throw new NotFoundException();
    if (u.role !== 'admin' && c.client_id !== u.id && c.freelancer_id !== u.id) throw new ForbiddenException();
    return c;
  }

  /** Tiến độ hợp đồng: giai đoạn theo trạng thái, đã trả, còn lại, hạn gần nhất. */
  async contractSummary(contractId: string, u: AuthUser) {
    const c = await this.party(contractId, u);
    const { rows } = await this.db.query(`SELECT status, count(*)::int AS n, sum(amount)::bigint AS total FROM milestones WHERE contract_id=$1 GROUP BY status`, [contractId]);
    const next = (await this.db.query(
      `SELECT id, title, due_date FROM milestones WHERE contract_id=$1 AND status IN ('pending','funded','submitted') AND due_date IS NOT NULL ORDER BY due_date, position LIMIT 1`, [contractId])).rows[0] ?? null;
    const sum = (f: (s: string) => boolean) => rows.filter((r) => f(r.status)).reduce((a, r) => a + Number(r.total), 0);
    const count = rows.reduce((a, r) => a + r.n, 0);
    const done = rows.filter((r) => r.status === 'released').reduce((a, r) => a + r.n, 0);
    return { contractId, jobTitle: c.job_title, status: c.status, currency: c.currency, milestones: count, released: done,
      progressPercent: count ? Math.round((done / count) * 100) : 0,
      total: sum(() => true), paid: sum((s) => s === 'released'), inEscrow: sum((s) => ['funded', 'submitted', 'approved', 'disputed'].includes(s)),
      remaining: sum((s) => !['released', 'refunded'].includes(s)), nextDue: next };
  }

  async milestone(id: string, u: AuthUser) {
    const m = (await this.db.query(
      `SELECT m.id, m.contract_id, m.position, m.title, m.amount::bigint AS amount, m.due_date, m.status, m.revision_count, m.revision_note, m.submission_note, m.submission_file_key,
              c.client_id, c.freelancer_id FROM milestones m JOIN contracts c ON c.id=m.contract_id WHERE m.id=$1`, [id])).rows[0];
    if (!m) throw new NotFoundException();
    if (u.role !== 'admin' && m.client_id !== u.id && m.freelancer_id !== u.id) throw new ForbiddenException();
    const { client_id, freelancer_id, ...out } = m;
    return { ...out, amount: Number(out.amount) };
  }

  /** Tệp bài nộp của các giai đoạn trong hợp đồng. */
  async contractFiles(contractId: string, u: AuthUser) {
    await this.party(contractId, u);
    const { rows } = await this.db.query(
      `SELECT m.id AS milestone_id, m.title AS milestone_title, f.key, f.filename, f.content_type, f.size, f.created_at
       FROM milestones m JOIN files f ON f.key=m.submission_file_key WHERE m.contract_id=$1 ORDER BY m.position`, [contractId]);
    return { items: rows };
  }

  async messagesCsv(contractId: string, u: AuthUser) {
    const c = await this.party(contractId, u);
    const { rows } = await this.db.query(
      `SELECT m.created_at, s.full_name, m.body FROM messages m JOIN users s ON s.id=m.sender_id WHERE m.contract_id=$1 ORDER BY m.id LIMIT 10000`, [contractId]);
    void c;
    return csv(['Thời gian', 'Người gửi', 'Nội dung'], rows.map((r) => [new Date(r.created_at).toISOString(), r.full_name, r.body]));
  }

  /** Cập nhật tên hiển thị và quốc gia (email và vai trò không đổi ở đây). */
  async updateAccount(u: AuthUser, d: AccountDto) {
    const cc = d.countryCode.toLowerCase();
    if (!/^[a-z]{2}$/.test(cc)) throw new BadRequestException('Mã quốc gia gồm 2 chữ cái');
    const { rows } = await this.db.query(
      `UPDATE users SET full_name=$2, country_code=$3 WHERE id=$1 RETURNING id, email, role, full_name, country_code`, [u.id, d.fullName.trim(), cc]);
    await this.db.query(`INSERT INTO audit_log (actor_id, action, entity, entity_id) VALUES ($1::uuid,'account.updated','user',$1::text)`, [u.id]);
    return rows[0];
  }

  /** Đăng xuất mọi nơi khác, giữ phiên hiện tại. */
  async revokeOthers(u: AuthUser) {
    const { rowCount } = await this.db.query(`UPDATE sessions SET revoked_at=now() WHERE user_id=$1 AND id <> $2 AND revoked_at IS NULL`, [u.id, u.sid]);
    return { revoked: rowCount };
  }

  async savedSummary(userId: string) {
    const { rows } = await this.db.query(`SELECT kind, count(*)::int AS n FROM saved_items WHERE user_id=$1 GROUP BY kind`, [userId]);
    const out = { job: 0, freelancer: 0 } as Record<string, number>;
    for (const r of rows) out[r.kind] = r.n;
    return out;
  }

  async clearSaved(userId: string, kind?: string) {
    if (kind && !['job', 'freelancer'].includes(kind)) throw new BadRequestException('kind không hợp lệ');
    const { rowCount } = await this.db.query(`DELETE FROM saved_items WHERE user_id=$1 AND ($2::text IS NULL OR kind=$2)`, [userId, kind || null]);
    return { removed: rowCount };
  }

  async setAvailability(userId: string, availability: string) {
    const { rowCount } = await this.db.query(`UPDATE freelancer_profiles SET availability=$2 WHERE user_id=$1`, [userId, availability]);
    if (!rowCount) throw new NotFoundException('Chưa có hồ sơ freelancer');
    return { availability };
  }

  /** Xóa tệp của mình nếu chưa gắn vào bài nộp hay danh mục đầu tư. */
  async deleteFile(userId: string, key: string) {
    if (!/^[0-9a-f]{32}$/.test(key)) throw new NotFoundException();
    const f = (await this.db.query(`SELECT owner_id FROM files WHERE key=$1`, [key])).rows[0];
    if (!f || f.owner_id !== userId) throw new NotFoundException();
    const used = (await this.db.query(
      `SELECT (SELECT count(*) FROM milestones WHERE submission_file_key=$1) + (SELECT count(*) FROM portfolio_items WHERE file_key=$1) AS n`, [key])).rows[0].n;
    if (Number(used) > 0) throw new ConflictException('Tệp đang được dùng trong bài nộp hoặc danh mục đầu tư');
    await this.db.query(`DELETE FROM files WHERE key=$1`, [key]);
    return { key };
  }

  /** Lịch sử thao tác trên một việc (chủ việc): lấy từ nhật ký kiểm toán. */
  async jobHistory(jobId: string, clientId: string) {
    const j = (await this.db.query(`SELECT client_id FROM jobs WHERE id=$1`, [jobId])).rows[0];
    if (!j) throw new NotFoundException();
    if (j.client_id !== clientId) throw new ForbiddenException();
    const { rows } = await this.db.query(`SELECT id, action, created_at FROM audit_log WHERE entity='job' AND entity_id=$1 ORDER BY id DESC LIMIT 100`, [jobId]);
    return { items: rows };
  }

  /** Tóm tắt một việc cho chủ việc: báo giá theo trạng thái, số lời mời, hợp đồng. */
  async jobSummary(jobId: string, clientId: string) {
    const j = (await this.db.query(`SELECT client_id, status FROM jobs WHERE id=$1`, [jobId])).rows[0];
    if (!j) throw new NotFoundException();
    if (j.client_id !== clientId) throw new ForbiddenException();
    const p = await this.db.query(`SELECT status, count(*)::int AS n FROM proposals WHERE job_id=$1 GROUP BY status`, [jobId]);
    const inv = (await this.db.query(`SELECT count(*)::int AS n FROM job_invites WHERE job_id=$1`, [jobId])).rows[0].n;
    const c = (await this.db.query(`SELECT id, status FROM contracts WHERE job_id=$1 AND status <> 'cancelled' LIMIT 1`, [jobId])).rows[0] ?? null;
    return { status: j.status, proposals: Object.fromEntries(p.rows.map((r) => [r.status, r.n])), invites: inv, contract: c };
  }

  /** Chi tiết một báo giá: freelancer gửi hoặc chủ việc. */
  async proposal(id: string, u: AuthUser) {
    const p = (await this.db.query(
      `SELECT p.id, p.job_id, p.freelancer_id, p.cover_letter, p.bid_amount::bigint AS bid_amount, p.status, p.created_at, j.title AS job_title, j.client_id, f.full_name AS freelancer_name
       FROM proposals p JOIN jobs j ON j.id=p.job_id JOIN users f ON f.id=p.freelancer_id WHERE p.id=$1`, [id])).rows[0];
    if (!p) throw new NotFoundException();
    if (u.role !== 'admin' && p.freelancer_id !== u.id && p.client_id !== u.id) throw new ForbiddenException();
    const { client_id, ...out } = p;
    return { ...out, bid_amount: Number(out.bid_amount) };
  }
}

/** Công cụ quản trị: ghi chú nội bộ (lưu trong nhật ký kiểm toán), hợp đồng của người dùng, đánh giá, tệp, xuất hợp đồng. */
@Injectable()
export class CommunityAdminService {
  constructor(@Inject(PG) private db: Pool) {}

  private async exists(id: string) { if (!(await this.db.query(`SELECT 1 FROM users WHERE id=$1`, [id])).rowCount) throw new NotFoundException(); }

  async addNote(adminId: string, userId: string, note: string) {
    await this.exists(userId);
    const { rows } = await this.db.query(
      `INSERT INTO audit_log (actor_id, action, entity, entity_id, detail) VALUES ($1,'user.note','user',$2,$3) RETURNING id, created_at`, [adminId, userId, JSON.stringify({ note: note.trim() })]);
    return rows[0];
  }
  async notes(userId: string) {
    await this.exists(userId);
    const { rows } = await this.db.query(
      `SELECT a.id, a.detail->>'note' AS note, a.created_at, u.full_name AS author FROM audit_log a LEFT JOIN users u ON u.id=a.actor_id
       WHERE a.action='user.note' AND a.entity='user' AND a.entity_id=$1 ORDER BY a.id DESC LIMIT 100`, [userId]);
    return { items: rows };
  }
  async userContracts(userId: string) {
    await this.exists(userId);
    const { rows } = await this.db.query(
      `SELECT c.id, c.status, c.created_at, j.title AS job_title, CASE WHEN c.client_id=$1 THEN 'client' ELSE 'freelancer' END AS as_role,
              COALESCE((SELECT sum(amount) FROM milestones m WHERE m.contract_id=c.id),0)::bigint AS total
       FROM contracts c JOIN jobs j ON j.id=c.job_id WHERE c.client_id=$1 OR c.freelancer_id=$1 ORDER BY c.created_at DESC LIMIT 100`, [userId]);
    return { items: rows.map((r) => ({ ...r, total: Number(r.total) })) };
  }
  /** Đánh giá toàn hệ thống, lọc theo số sao tối đa (để rà đánh giá thấp). */
  async reviews(maxRating?: string, limit = 30) {
    const mr = maxRating ? Number(maxRating) : null;
    if (mr !== null && (!Number.isInteger(mr) || mr < 1 || mr > 5)) throw new BadRequestException('maxRating phải từ 1 đến 5');
    const { rows } = await this.db.query(
      `SELECT r.id, r.rating, r.comment, r.created_at, a.full_name AS author_name, t.full_name AS target_name
       FROM reviews r JOIN users a ON a.id=r.author_id JOIN users t ON t.id=r.target_id
       WHERE ($1::int IS NULL OR r.rating <= $1::int) ORDER BY r.created_at DESC, r.id LIMIT $2`, [mr, clamp(limit, 30, 100)]);
    return { items: rows };
  }
  async fileStats() {
    const r = (await this.db.query(`SELECT count(*)::int AS n, COALESCE(sum(size),0)::bigint AS bytes FROM files`)).rows[0];
    const by = await this.db.query(`SELECT content_type, count(*)::int AS n FROM files GROUP BY content_type ORDER BY n DESC`);
    return { files: r.n, totalBytes: Number(r.bytes), byType: Object.fromEntries(by.rows.map((x) => [x.content_type, x.n])) };
  }
  async contractsCsv() {
    const { rows } = await this.db.query(
      `SELECT c.id, c.status, c.currency, c.platform_fee_bps, c.created_at, j.title, cu.full_name AS client_name, fu.full_name AS freelancer_name,
              COALESCE((SELECT sum(amount) FROM milestones m WHERE m.contract_id=c.id),0)::bigint AS total
       FROM contracts c JOIN jobs j ON j.id=c.job_id JOIN users cu ON cu.id=c.client_id JOIN users fu ON fu.id=c.freelancer_id ORDER BY c.created_at DESC LIMIT 10000`);
    return csv(['Mã', 'Việc', 'Khách hàng', 'Freelancer', 'Trạng thái', 'Tổng giá trị', 'Tiền tệ', 'Phí (bps)', 'Ngày tạo'],
      rows.map((r) => [r.id, r.title, r.client_name, r.freelancer_name, r.status, Number(r.total), r.currency, r.platform_fee_bps, new Date(r.created_at).toISOString()]));
  }
}

@Controller()
export class CommunityPublicController {
  constructor(private s: CommunityPublicService) {}
  @Get('clients/:id') client(@Param('id', ParseUUIDPipe) id: string) { return this.s.client(id); }
  @Get('clients/:id/jobs') clientJobs(@Param('id', ParseUUIDPipe) id: string, @Query('limit') limit?: string) { return this.s.clientJobs(id, Number(limit)); }
  @Get('freelancers/:id/portfolio') portfolio(@Param('id', ParseUUIDPipe) id: string) { return this.s.portfolio(id); }
  @Get('stats/public') publicStats() { return this.s.publicStats(); }
  @Get('market/budget-histogram') hist() { return this.s.budgetHistogram(); }
  @Get('jobs/:id/matches') @UseGuards(AuthGuard) @Roles('client') matches(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) { return this.s.matches(id, u.id); }
}

@Controller()
@UseGuards(AuthGuard)
export class CommunityMeController {
  constructor(private s: CommunityMeService) {}
  @Get('reviews/received') received(@CurrentUser() u: AuthUser, @Query('limit') l?: string, @Query('cursor') c?: string) { return this.s.received(u.id, Number(l), c); }
  @Get('reviews/given') given(@CurrentUser() u: AuthUser, @Query('limit') l?: string, @Query('cursor') c?: string) { return this.s.given(u.id, Number(l), c); }
  @Get('me/conversations') conversations(@CurrentUser() u: AuthUser) { return this.s.conversations(u.id); }
  @Get('contracts/:id/summary') cSummary(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) { return this.s.contractSummary(id, u); }
  @Get('contracts/:id/files') cFiles(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) { return this.s.contractFiles(id, u); }
  @Get('contracts/:id/messages/export') @Header('Content-Type', 'text/csv; charset=utf-8') @Header('Content-Disposition', 'attachment; filename="tin-nhan.csv"')
  mCsv(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) { return this.s.messagesCsv(id, u); }
  @Get('milestones/:id') milestone(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) { return this.s.milestone(id, u); }
  @Put('me/account') account(@CurrentUser() u: AuthUser, @Body() d: AccountDto) { return this.s.updateAccount(u, d); }
  @Post('me/sessions/revoke-others') @HttpCode(200) revokeOthers(@CurrentUser() u: AuthUser) { return this.s.revokeOthers(u); }
  @Get('me/saved/summary') savedSummary(@CurrentUser() u: AuthUser) { return this.s.savedSummary(u.id); }
  @Delete('me/saved') @HttpCode(200) clearSaved(@CurrentUser() u: AuthUser, @Query('kind') kind?: string) { return this.s.clearSaved(u.id, kind || undefined); }
  @Put('freelancers/me/availability') @Roles('freelancer') availability(@CurrentUser() u: AuthUser, @Body() d: AvailabilityDto) { return this.s.setAvailability(u.id, d.availability); }
  @Delete('files/:key') @HttpCode(200) deleteFile(@CurrentUser() u: AuthUser, @Param('key') key: string) { return this.s.deleteFile(u.id, key); }
  @Get('jobs/:id/history') @Roles('client') jobHistory(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) { return this.s.jobHistory(id, u.id); }
  @Get('jobs/:id/summary') @Roles('client') jobSummary(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) { return this.s.jobSummary(id, u.id); }
  @Get('proposals/:id') proposal(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) { return this.s.proposal(id, u); }
}

@Controller('admin')
@UseGuards(AuthGuard)
@Roles('admin')
export class CommunityAdminController {
  constructor(private s: CommunityAdminService) {}
  @Post('users/:id/notes') addNote(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() d: NoteDto) { return this.s.addNote(u.id, id, d.note); }
  @Get('users/:id/notes') notes(@Param('id', ParseUUIDPipe) id: string) { return this.s.notes(id); }
  @Get('users/:id/contracts') contracts(@Param('id', ParseUUIDPipe) id: string) { return this.s.userContracts(id); }
  @Get('reviews') reviews(@Query('maxRating') m?: string, @Query('limit') l?: string) { return this.s.reviews(m, Number(l)); }
  @Get('files/stats') fileStats() { return this.s.fileStats(); }
  @Get('contracts/export') @Header('Content-Type', 'text/csv; charset=utf-8') @Header('Content-Disposition', 'attachment; filename="hop-dong-he-thong.csv"')
  contractsCsv() { return this.s.contractsCsv(); }
}

@Module({
  providers: [CommunityPublicService, CommunityMeService, CommunityAdminService],
  controllers: [CommunityPublicController, CommunityMeController, CommunityAdminController],
})
export class CommunityModule {}
