import { BadRequestException, Body, ConflictException, Controller, ForbiddenException, Get, Inject, Injectable, Module, NotFoundException, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { IsIn, IsInt, IsOptional, IsString, Min, MinLength } from 'class-validator';
import { Pool } from 'pg';
import { PG } from '../db';
import { enqueueEvent } from '../outbox';
import { AuthGuard, AuthUser, CurrentUser, Roles } from '../auth';
import { LedgerService, PAYMENT_PROVIDER, PaymentProvider, PaymentsModule } from '../payments';

class OpenDto { @IsString() @MinLength(10) reason: string; }
class ResolveDto {
  @IsIn(['client', 'freelancer', 'split']) outcome: 'client' | 'freelancer' | 'split';
  /** Chỉ dùng khi split: số tiền (trước phí) trả cho freelancer, 0 < x < tổng milestone. */
  @IsOptional() @IsInt() @Min(1) freelancerAmount?: number;
  @IsString() @MinLength(5) note: string;
}

@Injectable()
export class DisputesService {
  constructor(
    @Inject(PG) private db: Pool,
    private ledger: LedgerService,
    @Inject(PAYMENT_PROVIDER) private provider: PaymentProvider,
  ) {}

  private audit(actor: string, action: string, id: string, detail: unknown) {
    return this.db.query(`INSERT INTO audit_log(actor_id, action, entity, entity_id, detail) VALUES($1::uuid,$2,'dispute',$3::text,$4)`,
      [actor, action, id, JSON.stringify(detail)]);
  }

  /** Một bên của hợp đồng mở tranh chấp trên milestone đã nạp tiền (funded/submitted). */
  async open(milestoneId: string, userId: string, d: OpenDto) {
    const c = await this.db.connect();
    try {
      await c.query('BEGIN');
      const { rows } = await c.query(
        `SELECT m.id, m.status, m.contract_id, c.client_id, c.freelancer_id FROM milestones m
         JOIN contracts c ON c.id=m.contract_id WHERE m.id=$1 FOR UPDATE OF m`, [milestoneId]);
      const m = rows[0];
      if (!m) throw new NotFoundException();
      if (m.client_id !== userId && m.freelancer_id !== userId) throw new ForbiddenException();
      if (!['funded', 'submitted'].includes(m.status)) throw new ConflictException(`Không thể tranh chấp khi milestone đang ${m.status}`);
      const r = await c.query(`INSERT INTO disputes(milestone_id, opened_by, reason) VALUES($1,$2,$3) RETURNING *`, [milestoneId, userId, d.reason]);
      await c.query(`UPDATE milestones SET status='disputed' WHERE id=$1`, [milestoneId]);
      await c.query(`UPDATE contracts SET status='disputed' WHERE id=$1`, [m.contract_id]);
      await c.query(`INSERT INTO audit_log(actor_id, action, entity, entity_id, detail) VALUES($1::uuid,'dispute.opened','dispute',$2::text,$3)`,
        [userId, r.rows[0].id, JSON.stringify({ milestoneId })]);
      await enqueueEvent(c, { type: 'dispute.opened', aggregateType: 'dispute', aggregateId: r.rows[0].id,
        payload: { notify: [m.client_id === userId ? m.freelancer_id : m.client_id], link: `/contracts/${m.contract_id}` } });
      await c.query('COMMIT');
      return r.rows[0];
    } catch (e) { await c.query('ROLLBACK'); throw e; } finally { c.release(); }
  }

  list() {
    return this.db.query(`SELECT * FROM disputes ORDER BY created_at DESC`).then((r) => r.rows);
  }

  async mine(userId: string) {
    const { rows } = await this.db.query(
      `SELECT d.* FROM disputes d JOIN milestones m ON m.id=d.milestone_id JOIN contracts c ON c.id=m.contract_id
       WHERE c.client_id=$1 OR c.freelancer_id=$1 ORDER BY d.created_at DESC`, [userId]);
    return rows;
  }

  async startReview(id: string, adminId: string) {
    const r = await this.db.query(`UPDATE disputes SET status='under_review' WHERE id=$1 AND status='open' RETURNING *`, [id]);
    if (!r.rowCount) throw new ConflictException('Tranh chấp không ở trạng thái open');
    await this.audit(adminId, 'dispute.under_review', id, {});
    return r.rows[0];
  }

  /**
   * Admin phân xử: trả client, trả freelancer, hoặc chia. Ghi sổ cái idempotent theo khoá `dispute:<id>:*`,
   * nên gọi lại không tạo thêm bút toán. Phí nền tảng chỉ tính trên phần freelancer nhận.
   */
  async resolve(id: string, adminId: string, d: ResolveDto) {
    const { rows } = await this.db.query(
      `SELECT d.*, m.amount, m.contract_id, c.currency, c.platform_fee_bps, c.freelancer_id
       FROM disputes d JOIN milestones m ON m.id=d.milestone_id JOIN contracts c ON c.id=m.contract_id WHERE d.id=$1`, [id]);
    const x = rows[0];
    if (!x) throw new NotFoundException();
    if (!['open', 'under_review'].includes(x.status)) throw new ConflictException('Tranh chấp đã được giải quyết');
    const total = Number(x.amount);
    let toFree = 0, toClient = 0;
    if (d.outcome === 'client') toClient = total;
    else if (d.outcome === 'freelancer') toFree = total;
    else {
      if (d.freelancerAmount == null || d.freelancerAmount <= 0 || d.freelancerAmount >= total)
        throw new BadRequestException('freelancerAmount phải nằm trong (0, tổng milestone)');
      toFree = d.freelancerAmount; toClient = total - toFree;
    }
    const mid = x.milestone_id;
    if (toFree > 0) {
      const p = await this.provider.payout({ idempotencyKey: `dispute:${id}:payout`, milestoneId: mid, freelancerId: x.freelancer_id, amount: toFree, currency: x.currency });
      await this.ledger.release(`dispute:${id}:release`, mid, x.freelancer_id, toFree, x.platform_fee_bps, x.currency, p.providerRef);
    }
    if (toClient > 0) {
      const p = await this.provider.refund({ idempotencyKey: `dispute:${id}:refund`, milestoneId: mid, amount: toClient, currency: x.currency });
      await this.ledger.refund(`dispute:${id}:refund`, mid, toClient, x.currency, p.providerRef);
    }
    const status = { client: 'resolved_client', freelancer: 'resolved_freelancer', split: 'resolved_split' }[d.outcome];
    const r = await this.db.query(
      `UPDATE disputes SET status=$2, resolution_note=$3, resolved_by=$4, resolved_at=now()
       WHERE id=$1 AND status IN ('open','under_review') RETURNING *`, [id, status, d.note, adminId]);
    if (!r.rowCount) throw new ConflictException('Tranh chấp đã được giải quyết');
    await this.db.query(`UPDATE milestones SET status=$2 WHERE id=$1`, [mid, d.outcome === 'client' ? 'refunded' : 'released']);
    await this.db.query(
      `UPDATE contracts SET status = CASE
         WHEN EXISTS (SELECT 1 FROM milestones m JOIN disputes dd ON dd.milestone_id=m.id WHERE m.contract_id=$1 AND dd.status IN ('open','under_review')) THEN 'disputed'::contract_status
         WHEN NOT EXISTS (SELECT 1 FROM milestones WHERE contract_id=$1 AND status NOT IN ('released','refunded')) THEN 'completed'::contract_status
         ELSE 'active'::contract_status END
       WHERE id=$1 AND status IN ('active','disputed')`, [x.contract_id]);
    await this.audit(adminId, 'dispute.resolved', id, { outcome: d.outcome, toFree, toClient, note: d.note });
    const parties = await this.db.query('SELECT client_id, freelancer_id FROM contracts WHERE id=$1', [x.contract_id]);
    await enqueueEvent(this.db, { type: 'dispute.resolved', aggregateType: 'dispute', aggregateId: id,
      payload: { notify: [parties.rows[0].client_id, parties.rows[0].freelancer_id], link: `/contracts/${x.contract_id}` } });
    return r.rows[0];
  }
}

@Controller()
@UseGuards(AuthGuard)
export class DisputesController {
  constructor(private s: DisputesService) {}
  @Post('milestones/:id/dispute') open(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser, @Body() d: OpenDto) {
    if (u.role === 'admin') throw new ForbiddenException();
    return this.s.open(id, u.id, d);
  }
  @Get('disputes') mine(@CurrentUser() u: AuthUser) { return this.s.mine(u.id); }
  @Get('admin/disputes') @Roles('admin') list() { return this.s.list(); }
  @Post('admin/disputes/:id/review') @Roles('admin')
  review(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) { return this.s.startReview(id, u.id); }
  @Post('admin/disputes/:id/resolve') @Roles('admin')
  resolve(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser, @Body() d: ResolveDto) { return this.s.resolve(id, u.id, d); }
}

@Module({ imports: [PaymentsModule], providers: [DisputesService], controllers: [DisputesController] })
export class DisputesModule {}
