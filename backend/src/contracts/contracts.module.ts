import { BadRequestException, Body, ConflictException, Controller, ForbiddenException, Get, Headers, Inject, HttpCode, Injectable, Module, OnApplicationBootstrap, OnApplicationShutdown, NotFoundException, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { Type } from 'class-transformer';
import { ArrayMinSize, IsArray, IsDateString, IsInt, IsOptional, IsString, Matches, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';
import { Pool, PoolClient } from 'pg';
import { PG } from '../db';
import { enqueueEvent } from '../outbox';
import { AuthGuard, AuthUser, CurrentUser, Roles } from '../auth';
import { FilesService } from '../files';
import { LedgerService, PAYMENT_PROVIDER, PaymentProvider, PaymentsModule } from '../payments';
import { applyPromo, InsightsController, InsightsService } from './insights';
import { ContractExportController, ContractExportService, FinanceController, FinanceService } from './finance';
import { canApply, MAX_REVISIONS, MilestoneAction } from './milestone-machine';

class MilestoneDto {
  @IsString() title: string;
  @IsInt() @Min(1) amount: number;
  @IsOptional() @IsDateString() dueDate?: string;
}
class SubmitDto {
  @IsOptional() @IsString() @MaxLength(2000) note?: string;
  /** Tệp bài nộp đã tải lên qua POST /files (ảnh/PDF). */
  @IsOptional() @Matches(/^[0-9a-f]{32}$/) fileKey?: string;
}
class RevisionDto { @IsString() @MinLength(5) @MaxLength(1000) note: string; }
class AcceptDto {
  /** Mã giảm phí (tùy chọn); phí hiệu lực lưu vào hợp đồng. */
  @IsOptional() @Matches(/^[A-Za-z0-9_-]{3,32}$/) promoCode?: string;
  @IsArray() @ArrayMinSize(1) @ValidateNested({ each: true }) @Type(() => MilestoneDto) milestones: MilestoneDto[];
}

const feeBps = () => {
  const v = Number(process.env.PLATFORM_FEE_BPS ?? 1000); // mặc định 10% (đề xuất MVP: 8–10%)
  if (!Number.isInteger(v) || v < 0 || v > 5000) throw new Error('PLATFORM_FEE_BPS không hợp lệ');
  return v;
};

@Injectable()
export class ContractsService {
  constructor(
    @Inject(PG) private db: Pool,
    private ledger: LedgerService,
    private files: FilesService,
    @Inject(PAYMENT_PROVIDER) private provider: PaymentProvider,
  ) {}

  /** Client nhận báo giá: tạo hợp đồng và các milestone; tổng milestone phải bằng giá đã chào. */
  async accept(proposalId: string, clientId: string, d: AcceptDto) {
    const c: PoolClient = await this.db.connect();
    try {
      await c.query('BEGIN');
      const { rows } = await c.query(
        `SELECT p.*, j.client_id, j.currency FROM proposals p JOIN jobs j ON j.id=p.job_id
         WHERE p.id=$1 FOR UPDATE OF p`, [proposalId]);
      const p = rows[0];
      if (!p) throw new NotFoundException();
      if (p.client_id !== clientId) throw new ForbiddenException();
      if (!['submitted', 'shortlisted'].includes(p.status)) throw new ConflictException('Báo giá không còn ở trạng thái có thể nhận');
      const sum = d.milestones.reduce((s, m) => s + m.amount, 0);
      if (sum !== Number(p.bid_amount)) throw new BadRequestException('Tổng giai đoạn phải bằng giá đã chào');
      const job = await c.query(`UPDATE jobs SET status='in_progress' WHERE id=$1 AND status='open' RETURNING id`, [p.job_id]);
      if (!job.rowCount) throw new ConflictException('Việc không còn mở');
      await c.query(`UPDATE proposals SET status='accepted' WHERE id=$1`, [proposalId]);
      const { feeBps: fee, code: promo } = await applyPromo(c, clientId, feeBps(), d.promoCode);
      const ct = await c.query(
        `INSERT INTO contracts(job_id,proposal_id,client_id,freelancer_id,currency,platform_fee_bps,promo_code)
         VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
        [p.job_id, proposalId, clientId, p.freelancer_id, p.currency, fee, promo]);
      let pos = 1;
      for (const m of d.milestones) {
        await c.query(
          `INSERT INTO milestones(contract_id,position,title,amount,due_date) VALUES($1,$2,$3,$4,$5)`,
          [ct.rows[0].id, pos++, m.title, m.amount, m.dueDate ?? null]);
      }
      await enqueueEvent(c, { type: 'contract.created', aggregateType: 'contract', aggregateId: ct.rows[0].id, payload: { notify: [p.freelancer_id], link: `/contracts/${ct.rows[0].id}` } });
      await c.query('COMMIT');
      return this.get(ct.rows[0].id, clientId);
    } catch (e) { await c.query('ROLLBACK'); throw e; } finally { c.release(); }
  }

  async get(id: string, userId: string) {
    const { rows } = await this.db.query('SELECT * FROM contracts WHERE id=$1', [id]);
    const c = rows[0];
    if (!c) throw new NotFoundException();
    if (c.client_id !== userId && c.freelancer_id !== userId) throw new ForbiddenException();
    const m = await this.db.query('SELECT * FROM milestones WHERE contract_id=$1 ORDER BY position', [id]);
    return { ...c, milestones: m.rows };
  }

  async mine(userId: string, status?: string) {
    if (status && !['active', 'completed', 'cancelled', 'disputed'].includes(status)) throw new BadRequestException('status không hợp lệ');
    const { rows } = await this.db.query(
      `SELECT * FROM contracts WHERE (client_id=$1 OR freelancer_id=$1) AND ($2::text IS NULL OR status::text = $2) ORDER BY created_at DESC`, [userId, status || null]);
    return rows;
  }

  private async loadMilestone(id: string) {
    const { rows } = await this.db.query(
      `SELECT m.*, c.client_id, c.freelancer_id, c.currency, c.platform_fee_bps, c.status AS contract_status
       FROM milestones m JOIN contracts c ON c.id=m.contract_id WHERE m.id=$1`, [id]);
    if (!rows[0]) throw new NotFoundException();
    return rows[0];
  }

  private async setStatus(id: string, action: MilestoneAction, to: string) {
    const from = { fund: 'pending', submit: 'funded', approve: 'submitted', request_changes: 'submitted' }[action];
    const r = await this.db.query(`UPDATE milestones SET status=$3 WHERE id=$1 AND status=$2 RETURNING *`, [id, from, to]);
    return r.rows[0] ?? (await this.db.query('SELECT * FROM milestones WHERE id=$1', [id])).rows[0];
  }

  /** Mọi bước ghi tiền đều idempotent: gọi lại cùng khoá không tạo thêm bút toán. */
  async fund(id: string, clientId: string, idemKey?: string) {
    const m = await this.loadMilestone(id);
    if (m.client_id !== clientId) throw new ForbiddenException();
    if (m.contract_status !== 'active') throw new ConflictException('Hợp đồng không còn hiệu lực');
    if (!canApply('fund', m.status) && m.status !== 'funded') throw new ConflictException(`Không thể nạp tiền khi giai đoạn đang ${m.status}`);
    const key = idemKey ? `fund:${id}:${idemKey}` : `fund:${id}`;
    const amount = Number(m.amount);
    const { providerRef } = await this.provider.createFunding({ idempotencyKey: key, milestoneId: id, amount, currency: m.currency });
    await this.ledger.fund(`fund:${id}`, id, clientId, amount, m.currency, providerRef);
    const out = await this.setStatus(id, 'fund', 'funded');
    await enqueueEvent(this.db, { type: 'milestone.funded', aggregateType: 'milestone', aggregateId: id, payload: { notify: [m.freelancer_id], link: `/contracts/${m.contract_id}` } });
    return out;
  }

  async submit(id: string, freelancerId: string, d: SubmitDto = {}) {
    const m = await this.loadMilestone(id);
    if (m.freelancer_id !== freelancerId) throw new ForbiddenException();
    if (m.contract_status !== 'active') throw new ConflictException('Hợp đồng không còn hiệu lực');
    if (!canApply('submit', m.status)) throw new ConflictException(`Không thể nộp khi giai đoạn đang ${m.status}`);
    if (d.fileKey) await this.files.assertOwned(freelancerId, d.fileKey);
    await this.db.query(`UPDATE milestones SET submission_note=$2, submission_file_key=$3 WHERE id=$1 AND status='funded'`, [id, d.note ?? null, d.fileKey ?? null]);
    const out = await this.setStatus(id, 'submit', 'submitted');
    await enqueueEvent(this.db, { type: 'milestone.submitted', aggregateType: 'milestone', aggregateId: id, payload: { notify: [m.client_id], link: `/contracts/${m.contract_id}` } });
    return out;
  }

  /** Client yêu cầu chỉnh sửa bài nộp: submitted → funded, kèm ghi chú; tối đa MAX_REVISIONS lần. */
  async requestChanges(id: string, clientId: string, d: RevisionDto) {
    const m = await this.loadMilestone(id);
    if (m.client_id !== clientId) throw new ForbiddenException();
    if (m.contract_status !== 'active') throw new ConflictException('Hợp đồng không còn hiệu lực');
    if (!canApply('request_changes', m.status)) throw new ConflictException(`Không thể yêu cầu chỉnh sửa khi giai đoạn đang ${m.status}`);
    if (m.revision_count >= MAX_REVISIONS) throw new ConflictException(`Đã dùng hết ${MAX_REVISIONS} lần yêu cầu chỉnh sửa; hãy duyệt hoặc mở tranh chấp`);
    const r = await this.db.query(
      `UPDATE milestones SET status='funded', revision_count=revision_count+1, revision_note=$2
       WHERE id=$1 AND status='submitted' RETURNING *`, [id, d.note]);
    if (!r.rowCount) throw new ConflictException('Giai đoạn vừa đổi trạng thái, hãy tải lại');
    await enqueueEvent(this.db, { type: 'milestone.changes_requested', aggregateType: 'milestone', aggregateId: id, payload: { notify: [m.freelancer_id], link: `/contracts/${m.contract_id}` } });
    return r.rows[0];
  }

  /**
   * Hủy hợp đồng (client hoặc freelancer): chỉ khi còn hiệu lực và không có milestone đang chờ duyệt/tranh chấp.
   * Milestone đã nạp mà chưa giải ngân được hoàn lại cho client qua sổ cái; mọi thứ trong một giao dịch.
   */
  async cancel(id: string, userId: string) {
    const c: PoolClient = await this.db.connect();
    try {
      await c.query('BEGIN');
      const ct = (await c.query('SELECT * FROM contracts WHERE id=$1 FOR UPDATE', [id])).rows[0];
      if (!ct) throw new NotFoundException();
      if (ct.client_id !== userId && ct.freelancer_id !== userId) throw new ForbiddenException();
      if (ct.status !== 'active') throw new ConflictException('Hợp đồng không còn ở trạng thái đang thực hiện');
      const ms = (await c.query('SELECT * FROM milestones WHERE contract_id=$1 ORDER BY position FOR UPDATE', [id])).rows;
      if (ms.some((m) => ['submitted', 'disputed'].includes(m.status))) throw new ConflictException('Còn giai đoạn đang chờ duyệt hoặc tranh chấp, hãy xử lý trước khi hủy');
      let refunded = 0;
      for (const m of ms.filter((x) => x.status === 'funded')) {
        const amount = Number(m.amount);
        const p = await this.provider.refund({ idempotencyKey: `cancel:${m.id}`, milestoneId: m.id, amount, currency: ct.currency });
        await this.ledger.refundIn(c, `cancel:${m.id}`, m.id, amount, ct.currency, p.providerRef);
        await c.query(`UPDATE milestones SET status='refunded' WHERE id=$1`, [m.id]);
        refunded += amount;
      }
      await c.query(`UPDATE contracts SET status='cancelled' WHERE id=$1`, [id]);
      await c.query(`UPDATE jobs SET status='closed' WHERE id=$1 AND status='in_progress'`, [ct.job_id]);
      await c.query(`INSERT INTO audit_log(actor_id, action, entity, entity_id, detail) VALUES($1::uuid,'contract.cancelled','contract',$2::text,$3)`,
        [userId, id, { refunded }]);
      const other = userId === ct.client_id ? ct.freelancer_id : ct.client_id;
      await enqueueEvent(c, { type: 'contract.cancelled', aggregateType: 'contract', aggregateId: id, payload: { notify: [other], link: `/contracts/${id}` } });
      await c.query('COMMIT');
      return this.get(id, userId);
    } catch (e) { await c.query('ROLLBACK'); throw e; } finally { c.release(); }
  }

  /**
   * Nhắc milestone sắp đến hạn (trong DUE_REMINDER_DAYS ngày, mặc định 2) cho cả hai bên.
   * Mỗi milestone chỉ nhắc một lần (đánh dấu reminded_at trong cùng giao dịch với sự kiện), nên chạy lại không nhắc trùng.
   */
  async remindDue() {
    const days = Math.max(1, Math.min(Number(process.env.DUE_REMINDER_DAYS ?? 2) || 2, 30));
    const c: PoolClient = await this.db.connect();
    try {
      await c.query('BEGIN');
      const { rows } = await c.query(
        `UPDATE milestones m SET reminded_at=now() FROM contracts ct
         WHERE ct.id=m.contract_id AND ct.status='active' AND m.reminded_at IS NULL
           AND m.status IN ('pending','funded') AND m.due_date IS NOT NULL
           AND m.due_date <= CURRENT_DATE + $1::int
         RETURNING m.id, m.contract_id, ct.client_id, ct.freelancer_id`, [days]);
      for (const r of rows) {
        await enqueueEvent(c, { type: 'milestone.due_soon', aggregateType: 'milestone', aggregateId: r.id, payload: { notify: [r.client_id, r.freelancer_id], link: `/contracts/${r.contract_id}` } });
      }
      await c.query('COMMIT');
      return { reminded: rows.length };
    } catch (e) { await c.query('ROLLBACK'); throw e; } finally { c.release(); }
  }

  async approve(id: string, clientId: string) {
    const m = await this.loadMilestone(id);
    if (m.client_id !== clientId) throw new ForbiddenException();
    if (m.contract_status !== 'active') throw new ConflictException('Hợp đồng không còn hiệu lực');
    if (!canApply('approve', m.status)) throw new ConflictException(`Không thể duyệt khi giai đoạn đang ${m.status}`);
    const amount = Number(m.amount);
    const { providerRef } = await this.provider.payout({
      idempotencyKey: `release:${id}`, milestoneId: id, freelancerId: m.freelancer_id, amount, currency: m.currency });
    await this.ledger.release(`release:${id}`, id, m.freelancer_id, amount, m.platform_fee_bps, m.currency, providerRef);
    const out = await this.setStatus(id, 'approve', 'released');
    await enqueueEvent(this.db, { type: 'milestone.released', aggregateType: 'milestone', aggregateId: id, payload: { notify: [m.freelancer_id], link: `/contracts/${m.contract_id}` } });
    await this.db.query(
      `UPDATE contracts SET status='completed' WHERE id=$1 AND status='active'
         AND NOT EXISTS (SELECT 1 FROM milestones WHERE contract_id=$1 AND status NOT IN ('released','refunded'))`, [m.contract_id]);
    return out;
  }
}

@Controller()
@UseGuards(AuthGuard)
export class ContractsController {
  constructor(private s: ContractsService) {}
  @Post('proposals/:id/accept') @Roles('client')
  accept(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser, @Body() d: AcceptDto) { return this.s.accept(id, u.id, d); }
  @Get('contracts') mine(@CurrentUser() u: AuthUser, @Query('status') status?: string) { return this.s.mine(u.id, status || undefined); }
  @Get('contracts/:id') get(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) { return this.s.get(id, u.id); }
  @Post('milestones/:id/fund') @Roles('client')
  fund(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser, @Headers('idempotency-key') k?: string) { return this.s.fund(id, u.id, k); }
  @Post('milestones/:id/submit') @Roles('freelancer')
  submit(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser, @Body() d: SubmitDto) { return this.s.submit(id, u.id, d); }
  @Post('admin/maintenance/due-reminders') @HttpCode(200) @Roles('admin') remind() { return this.s.remindDue(); }
  @Post('milestones/:id/request-changes') @Roles('client')
  requestChanges(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser, @Body() d: RevisionDto) { return this.s.requestChanges(id, u.id, d); }
  @Post('contracts/:id/cancel')
  cancel(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) { return this.s.cancel(id, u.id); }
  @Post('milestones/:id/approve') @Roles('client')
  approve(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) { return this.s.approve(id, u.id); }
}

/** Chạy nhắc hạn định kỳ khi đặt DUE_REMINDER_INTERVAL_MINUTES (mặc định tắt). */
@Injectable()
export class DueReminderScheduler implements OnApplicationBootstrap, OnApplicationShutdown {
  private timer?: NodeJS.Timeout;
  constructor(private s: ContractsService) {}
  onApplicationBootstrap() {
    const min = Number(process.env.DUE_REMINDER_INTERVAL_MINUTES);
    if (!min || min < 1) return;
    this.timer = setInterval(() => {
      this.s.remindDue().then((r) => console.log(JSON.stringify({ level: 'info', msg: 'due-reminders.done', ...r })))
        .catch((e) => console.error(JSON.stringify({ level: 'error', msg: 'due-reminders.failed', error: String(e) })));
    }, min * 60_000);
    this.timer.unref();
  }
  onApplicationShutdown() { if (this.timer) clearInterval(this.timer); }
}

@Module({ imports: [PaymentsModule], providers: [ContractsService, InsightsService, FinanceService, ContractExportService, DueReminderScheduler], controllers: [ContractsController, InsightsController, FinanceController, ContractExportController] })
export class ContractsModule {}
