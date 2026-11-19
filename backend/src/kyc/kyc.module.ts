import { Body, ConflictException, Controller, Get, HttpCode, Inject, Injectable, Module, NotFoundException, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { IsBoolean, IsString, MaxLength, MinLength } from 'class-validator';
import { randomUUID } from 'crypto';
import { Pool } from 'pg';
import { PG } from '../db';
import { enqueueEvent } from '../outbox';
import { AuthGuard, AuthUser, CurrentUser, Roles } from '../auth';

/**
 * Cổng KYC. Bản giả lập không nhận, không lưu giấy tờ định danh (CCCD): chỉ tạo mã phiên.
 * Nhà cung cấp thật và cách xử lý dữ liệu CCCD cần quyết định pháp lý của chủ dự án (docs/backlog.md).
 */
export interface KycProvider { start(userId: string): Promise<{ sessionRef: string }>; }
export const KYC_PROVIDER = Symbol('KYC_PROVIDER');
@Injectable()
export class SimulatedKycProvider implements KycProvider {
  async start() { return { sessionRef: `sim_kyc_${randomUUID()}` }; }
}

class DecisionDto {
  @IsBoolean() approved: boolean;
  @IsString() @MinLength(3) @MaxLength(500) note: string;
}

@Injectable()
export class KycService {
  constructor(@Inject(PG) private db: Pool, @Inject(KYC_PROVIDER) private provider: KycProvider) {}

  async status(userId: string) {
    const { rows } = await this.db.query('SELECT kyc_status FROM users WHERE id=$1', [userId]);
    return { status: rows[0].kyc_status as string };
  }

  /** Freelancer bắt đầu xác minh: none/rejected → pending. Không chạy lại khi đang chờ hoặc đã xác minh. */
  async start(userId: string) {
    const { sessionRef } = await this.provider.start(userId);
    const c = await this.db.connect();
    try {
      await c.query('BEGIN');
      const r = await c.query(`UPDATE users SET kyc_status='pending' WHERE id=$1 AND kyc_status IN ('none','rejected') RETURNING id`, [userId]);
      if (!r.rowCount) throw new ConflictException('Tài khoản đang chờ xác minh hoặc đã được xác minh');
      await c.query(`INSERT INTO audit_log(actor_id, action, entity, entity_id, detail) VALUES($1::uuid,'kyc.started','user',$1::text,$2)`, [userId, { sessionRef }]);
      await c.query('COMMIT');
      return { status: 'pending', sessionRef };
    } catch (e) { await c.query('ROLLBACK'); throw e; } finally { c.release(); }
  }

  async decide(userId: string, adminId: string, d: DecisionDto) {
    const c = await this.db.connect();
    try {
      await c.query('BEGIN');
      const status = d.approved ? 'verified' : 'rejected';
      const r = await c.query(`UPDATE users SET kyc_status=$2 WHERE id=$1 AND kyc_status='pending' RETURNING id`, [userId, status]);
      if (!r.rowCount) {
        const e = await c.query('SELECT 1 FROM users WHERE id=$1', [userId]);
        throw e.rowCount ? new ConflictException('Người dùng không ở trạng thái chờ xác minh') : new NotFoundException();
      }
      await c.query(`INSERT INTO audit_log(actor_id, action, entity, entity_id, detail) VALUES($1::uuid,$2,'user',$3::text,$4)`, [adminId, `kyc.${status}`, userId, { note: d.note }]);
      await enqueueEvent(c, { type: 'kyc.decided', aggregateType: 'user', aggregateId: userId, payload: { notify: [userId], link: '/profile' } });
      await c.query('COMMIT');
      return { status };
    } catch (e) { await c.query('ROLLBACK'); throw e; } finally { c.release(); }
  }
}

@Controller()
@UseGuards(AuthGuard)
export class KycController {
  constructor(private s: KycService) {}
  @Get('kyc') status(@CurrentUser() u: AuthUser) { return this.s.status(u.id); }
  @Post('kyc/start') @Roles('freelancer') @HttpCode(200) start(@CurrentUser() u: AuthUser) { return this.s.start(u.id); }
  @Post('admin/kyc/:userId/decision') @Roles('admin') @HttpCode(200)
  decide(@Param('userId', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser, @Body() d: DecisionDto) { return this.s.decide(id, u.id, d); }
}

@Module({ providers: [KycService, { provide: KYC_PROVIDER, useClass: SimulatedKycProvider }], controllers: [KycController] })
export class KycModule {}
