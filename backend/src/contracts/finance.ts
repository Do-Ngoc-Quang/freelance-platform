import { BadRequestException, Controller, ForbiddenException, Get, Header, Inject, Injectable, NotFoundException, Param, ParseUUIDPipe, Query, UseGuards } from '@nestjs/common';
import { Pool } from 'pg';
import { PG } from '../db';
import { AuthGuard, AuthUser, CurrentUser, Roles } from '../auth';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Chống chèn công thức khi mở CSV bằng bảng tính: ô bắt đầu bằng = + - @ được thêm dấu nháy đơn. */
export function csvCell(v: unknown): string {
  let s = String(v ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Tổng hợp thu/chi cá nhân từ sổ cái (số liệu luôn khớp biên nhận). */
@Injectable()
export class FinanceService {
  constructor(@Inject(PG) private db: Pool) {}

  private range(from?: string, to?: string) {
    for (const v of [from, to]) if (v && (!DATE.test(v) || isNaN(Date.parse(v)))) throw new BadRequestException('Ngày phải có dạng YYYY-MM-DD');
    return [from || null, to || null];
  }

  /** Tài khoản sổ cái thuộc về từng vai: khách hàng thấy tiền nạp và hoàn; freelancer thấy tiền nhận (sau phí) và phí. */
  private accounts(role: string) {
    if (role === 'client') return ['client', 'refund'];
    if (role === 'freelancer') return ['freelancer', 'platform_fee'];
    throw new BadRequestException('Chỉ khách hàng và freelancer có báo cáo thu chi');
  }

  async summary(userId: string, role: string, from?: string, to?: string) {
    const accs = this.accounts(role);
    const [f, t] = this.range(from, to);
    const own = role === 'client' ? 'c.client_id=$1' : 'c.freelancer_id=$1';
    const { rows } = await this.db.query(
      `SELECT to_char(date_trunc('month', l.created_at), 'YYYY-MM') AS month, l.account, sum(l.amount)::bigint AS total
         FROM ledger_entries l JOIN milestones m ON m.id=l.milestone_id JOIN contracts c ON c.id=m.contract_id
        WHERE ${own} AND l.account = ANY($2::text[])
          AND ($3::date IS NULL OR l.created_at >= $3::date) AND ($4::date IS NULL OR l.created_at < $4::date + 1)
        GROUP BY 1, 2 ORDER BY 1`, [userId, accs, f, t]);
    const pend = await this.db.query(
      `SELECT COALESCE(sum(m.amount),0)::bigint AS pending FROM milestones m JOIN contracts c ON c.id=m.contract_id
        WHERE ${own} AND m.status IN ('funded','submitted','disputed')`, [userId]);
    const cur = await this.db.query(`SELECT COALESCE(max(currency),'VND') AS currency FROM contracts c WHERE ${own}`, [userId]);
    const sum = (a: string) => rows.filter((r) => r.account === a).reduce((s, r) => s + Number(r.total), 0);
    const months = new Map<string, number>();
    for (const r of rows) {
      const v = Number(r.total);
      // khách hàng: chi = -tiền nạp (âm) + hoàn; freelancer: thu = tiền nhận (phí không tính vào thu)
      if (role === 'client') months.set(r.month, (months.get(r.month) ?? 0) + -v);
      else if (r.account === 'freelancer') months.set(r.month, (months.get(r.month) ?? 0) + v);
    }
    const base = { currency: cur.rows[0].currency as string, pendingInEscrow: Number(pend.rows[0].pending),
      byMonth: [...months.entries()].map(([month, amount]) => ({ month, amount })) };
    if (role === 'client') {
      const funded = -sum('client'), refunded = sum('refund');
      return { role, ...base, funded, refunded, netSpent: funded - refunded };
    }
    return { role, ...base, earned: sum('freelancer'), feesPaid: sum('platform_fee') };
  }

  async exportCsv(userId: string, role: string, from?: string, to?: string) {
    const accs = this.accounts(role);
    const [f, t] = this.range(from, to);
    const own = role === 'client' ? 'c.client_id=$1' : 'c.freelancer_id=$1';
    const { rows } = await this.db.query(
      `SELECT l.id, l.created_at, l.account, l.amount, l.currency, j.title AS job_title, m.title AS milestone_title, c.id AS contract_id
         FROM ledger_entries l JOIN milestones m ON m.id=l.milestone_id JOIN contracts c ON c.id=m.contract_id JOIN jobs j ON j.id=c.job_id
        WHERE ${own} AND l.account = ANY($2::text[])
          AND ($3::date IS NULL OR l.created_at >= $3::date) AND ($4::date IS NULL OR l.created_at < $4::date + 1)
        ORDER BY l.id LIMIT 10000`, [userId, accs, f, t]);
    const label: Record<string, string> = { client: 'Nạp tiền', refund: 'Hoàn tiền', freelancer: 'Nhận tiền (sau phí)', platform_fee: 'Phí nền tảng' };
    const head = ['Số bút toán', 'Ngày', 'Loại', 'Số tiền', 'Tiền tệ', 'Việc', 'Giai đoạn', 'Mã hợp đồng'];
    const lines = rows.map((r) => [`BT-${r.id}`, new Date(r.created_at).toISOString(), label[r.account],
      // client: nạp hiển thị dương là khoản chi; refund dương là khoản được hoàn
      r.account === 'client' ? -Number(r.amount) : Number(r.amount), r.currency, r.job_title, r.milestone_title, r.contract_id]);
    return '﻿' + [head, ...lines].map((l) => l.map(csvCell).join(',')).join('\r\n') + '\r\n';
  }
}

/** Xuất CSV các giai đoạn của một hợp đồng (chỉ hai bên và quản trị). */
@Injectable()
export class ContractExportService {
  constructor(@Inject(PG) private db: Pool) {}
  async csv(contractId: string, userId: string, role: string) {
    const c = (await this.db.query(
      `SELECT c.client_id, c.freelancer_id, c.currency, j.title FROM contracts c JOIN jobs j ON j.id=c.job_id WHERE c.id=$1`, [contractId])).rows[0];
    if (!c) throw new NotFoundException();
    if (role !== 'admin' && c.client_id !== userId && c.freelancer_id !== userId) throw new ForbiddenException();
    const { rows } = await this.db.query(
      `SELECT position, title, amount, due_date, status, revision_count FROM milestones WHERE contract_id=$1 ORDER BY position`, [contractId]);
    const head = ['STT', 'Giai đoạn', 'Số tiền', 'Tiền tệ', 'Hạn', 'Trạng thái', 'Số lần chỉnh sửa'];
    const lines = rows.map((r) => [r.position, r.title, Number(r.amount), c.currency,
      r.due_date ? new Date(r.due_date).toISOString().slice(0, 10) : '', r.status, r.revision_count]);
    return '﻿' + [head, ...lines].map((l) => l.map(csvCell).join(',')).join('\r\n') + '\r\n';
  }
}

@Controller('contracts/:id/export')
@UseGuards(AuthGuard)
export class ContractExportController {
  constructor(private s: ContractExportService) {}
  @Get() @Header('Content-Type', 'text/csv; charset=utf-8') @Header('Content-Disposition', 'attachment; filename="hop-dong.csv"')
  export(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) { return this.s.csv(id, u.id, u.role); }
}

@Controller('me/finance')
@UseGuards(AuthGuard)
@Roles('client', 'freelancer')
export class FinanceController {
  constructor(private s: FinanceService) {}
  @Get() summary(@CurrentUser() u: AuthUser, @Query('from') from?: string, @Query('to') to?: string) { return this.s.summary(u.id, u.role, from, to); }
  @Get('export') @Header('Content-Type', 'text/csv; charset=utf-8') @Header('Content-Disposition', 'attachment; filename="thu-chi.csv"')
  export(@CurrentUser() u: AuthUser, @Query('from') from?: string, @Query('to') to?: string) { return this.s.exportCsv(u.id, u.role, from, to); }
}
