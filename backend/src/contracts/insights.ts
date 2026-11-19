import { BadRequestException, Body, ConflictException, Controller, ForbiddenException, Get, Inject, Injectable, NotFoundException, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { IsInt, IsOptional, IsDateString, Matches, Max, Min } from 'class-validator';
import { Pool, PoolClient } from 'pg';
import { PG } from '../db';
import { AuthGuard, AuthUser, CurrentUser, Roles } from '../auth';

const EVENT_LABELS: Record<string, string> = {
  'contract.created': 'Hợp đồng được tạo',
  'milestone.funded': 'Khách hàng nạp tiền vào giai đoạn',
  'milestone.submitted': 'Freelancer nộp giai đoạn',
  'milestone.changes_requested': 'Khách hàng yêu cầu chỉnh sửa',
  'milestone.released': 'Giai đoạn được duyệt, tiền giải ngân',
  'milestone.due_soon': 'Nhắc giai đoạn sắp đến hạn',
  'dispute.opened': 'Mở tranh chấp',
  'dispute.resolved': 'Tranh chấp được phân xử',
  'contract.cancelled': 'Hợp đồng bị hủy',
};

export class PromoDto {
  @Matches(/^[A-Za-z0-9_-]{3,32}$/) code: string;
  @IsInt() @Min(1) @Max(5000) discountBps: number;
  @IsOptional() @IsInt() @Min(1) maxUses?: number;
  @IsOptional() @IsDateString() expiresAt?: string;
}

/** Áp mã giảm phí trong giao dịch tạo hợp đồng: trả về phí hiệu lực (bps). Khoá dòng mã để đếm lượt dùng chính xác. */
export async function applyPromo(c: PoolClient, clientId: string, baseBps: number, codeRaw?: string) {
  if (!codeRaw) return { feeBps: baseBps, code: null as string | null };
  const code = codeRaw.trim().toUpperCase();
  const { rows } = await c.query('SELECT * FROM fee_promos WHERE code=$1 FOR UPDATE', [code]);
  const p = rows[0];
  if (!p) throw new BadRequestException('Mã giảm phí không hợp lệ');
  if (p.expires_at && new Date(p.expires_at) <= new Date()) throw new BadRequestException('Mã giảm phí đã hết hạn');
  if (p.max_uses != null && p.used_count >= p.max_uses) throw new BadRequestException('Mã giảm phí đã hết lượt dùng');
  if (p.first_contract_only) {
    const prior = await c.query('SELECT 1 FROM contracts WHERE client_id=$1 LIMIT 1', [clientId]);
    if (prior.rowCount) throw new BadRequestException('Mã này chỉ áp dụng cho hợp đồng đầu tiên');
  }
  await c.query('UPDATE fee_promos SET used_count=used_count+1 WHERE code=$1', [code]);
  return { feeBps: Math.max(0, baseBps - p.discount_bps), code };
}

@Injectable()
export class InsightsService {
  constructor(@Inject(PG) private db: Pool) {}

  private async party(contractId: string, userId: string, role: string) {
    const { rows } = await this.db.query('SELECT id, client_id, freelancer_id, currency, platform_fee_bps, promo_code, status FROM contracts WHERE id=$1', [contractId]);
    const c = rows[0];
    if (!c) throw new NotFoundException();
    if (role !== 'admin' && c.client_id !== userId && c.freelancer_id !== userId) throw new ForbiddenException();
    return c;
  }

  /** Tiến độ (theo tiền) và dòng thời gian hoạt động của hợp đồng, lấy từ outbox (sự kiện miền) — chỉ hai bên và admin xem. */
  async timeline(contractId: string, userId: string, role: string) {
    const c = await this.party(contractId, userId, role);
    const m = await this.db.query('SELECT id, amount, status FROM milestones WHERE contract_id=$1', [contractId]);
    const total = m.rows.reduce((s, r) => s + Number(r.amount), 0);
    const sum = (st: string[]) => m.rows.filter((r) => st.includes(r.status)).reduce((s, r) => s + Number(r.amount), 0);
    const ids = m.rows.map((r) => r.id);
    const ev = await this.db.query(
      `SELECT o.id, o.event_type AS type, o.created_at FROM outbox o
       WHERE (o.aggregate_type='contract' AND o.aggregate_id=$1)
          OR (o.aggregate_type='milestone' AND o.aggregate_id = ANY($2::text[]))
          OR (o.aggregate_type='dispute' AND o.aggregate_id IN (SELECT d.id::text FROM disputes d WHERE d.milestone_id = ANY($3::uuid[])))
       ORDER BY o.id`, [contractId, ids, ids]);
    return {
      progress: { total, released: sum(['released']), funded: sum(['funded', 'submitted', 'disputed']),
                  milestones: m.rowCount, done: m.rows.filter((r) => ['released', 'refunded'].includes(r.status)).length,
                  percent: total ? Math.round((sum(['released']) * 100) / total) : 0 },
      events: ev.rows.filter((e) => EVENT_LABELS[e.type]).map((e) => ({ id: e.id, type: e.type, label: EVENT_LABELS[e.type], at: e.created_at })),
    };
  }

  /**
   * Biên nhận theo từng nhóm bút toán của giai đoạn (nạp tiền, giải ngân, hoàn tiền). Số tiền lấy trực tiếp từ sổ cái
   * nên luôn khớp: gross = phần freelancer + phí nền tảng.
   */
  async receipts(milestoneId: string, userId: string, role: string) {
    const mr = await this.db.query('SELECT m.id, m.title, m.contract_id FROM milestones m WHERE m.id=$1', [milestoneId]);
    if (!mr.rows[0]) throw new NotFoundException();
    const c = await this.party(mr.rows[0].contract_id, userId, role);
    const { rows } = await this.db.query(
      `SELECT id, idempotency_key, account, amount, created_at FROM ledger_entries WHERE milestone_id=$1 ORDER BY id`, [milestoneId]);
    const groups = new Map<string, typeof rows>();
    for (const r of rows) {
      const g = (r.idempotency_key as string).replace(/:\d+$/, '');
      groups.set(g, [...(groups.get(g) ?? []), r]);
    }
    const receipts = [...groups.entries()].map(([key, es]) => {
      const by = (a: string) => es.filter((e) => e.account === a).reduce((s, e) => s + Number(e.amount), 0);
      const kind = by('client') < 0 ? 'fund' : by('refund') > 0 ? 'refund' : 'release';
      return {
        number: `BN-${es[0].id}`, kind, key, at: es[0].created_at, currency: c.currency,
        gross: kind === 'fund' ? by('escrow') : -by('escrow'),
        fee: by('platform_fee'), net: by('freelancer'), refunded: by('refund'),
        feeBps: kind === 'release' ? c.platform_fee_bps : null, promoCode: kind === 'release' ? c.promo_code : null,
      };
    });
    return { milestone: { id: mr.rows[0].id, title: mr.rows[0].title, contractId: c.id }, receipts };
  }

  async createPromo(adminId: string, d: PromoDto) {
    try {
      const { rows } = await this.db.query(
        `INSERT INTO fee_promos(code, discount_bps, max_uses, expires_at, created_by) VALUES($1,$2,$3,$4,$5) RETURNING *`,
        [d.code.toUpperCase(), d.discountBps, d.maxUses ?? null, d.expiresAt ?? null, adminId]);
      await this.db.query(`INSERT INTO audit_log(actor_id, action, entity, entity_id, detail) VALUES($1::uuid,'promo.created','fee_promo',$2::text,$3)`,
        [adminId, rows[0].code, JSON.stringify({ discountBps: d.discountBps, maxUses: d.maxUses ?? null })]);
      return rows[0];
    } catch (e: any) {
      if (e.code === '23505') throw new ConflictException('Mã đã tồn tại');
      throw e;
    }
  }
  listPromos() { return this.db.query('SELECT * FROM fee_promos ORDER BY created_at DESC LIMIT 200').then((r) => ({ items: r.rows })); }
}

@Controller()
@UseGuards(AuthGuard)
export class InsightsController {
  constructor(private s: InsightsService) {}
  @Get('contracts/:id/timeline') timeline(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) { return this.s.timeline(id, u.id, u.role); }
  @Get('milestones/:id/receipts') receipts(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) { return this.s.receipts(id, u.id, u.role); }
  @Post('admin/fee-promos') @Roles('admin') createPromo(@CurrentUser() u: AuthUser, @Body() d: PromoDto) { return this.s.createPromo(u.id, d); }
  @Get('admin/fee-promos') @Roles('admin') listPromos() { return this.s.listPromos(); }
}
