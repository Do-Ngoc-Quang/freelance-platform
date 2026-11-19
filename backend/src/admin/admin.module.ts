import { BadRequestException, ConflictException, Controller, ForbiddenException, HttpCode, Inject, Injectable, Module, NotFoundException, Param, ParseUUIDPipe, Post, UseGuards, Body } from '@nestjs/common';
import { IsString, MaxLength, MinLength } from 'class-validator';
import { Pool } from 'pg';
import { PG } from '../db';
import { AuthGuard, AuthUser, CurrentUser, Roles } from '../auth';

class LockDto { @IsString() @MinLength(3) @MaxLength(500) reason: string; }

/** Khóa/mở khóa người dùng. Khóa thu hồi mọi phiên ngay, nên token cũ hết hiệu lực tức thì. */
@Injectable()
export class AdminService {
  constructor(@Inject(PG) private db: Pool) {}

  private async setActive(id: string, adminId: string, active: boolean, reason: string) {
    if (id === adminId) throw new BadRequestException('Không thể tự khóa chính mình');
    const c = await this.db.connect();
    try {
      await c.query('BEGIN');
      const u = (await c.query('SELECT id, role, is_active, anonymized_at FROM users WHERE id=$1 FOR UPDATE', [id])).rows[0];
      if (!u) throw new NotFoundException();
      if (u.role === 'admin') throw new ForbiddenException('Không khóa được tài khoản quản trị');
      if (u.anonymized_at) throw new ConflictException('Tài khoản đã bị xóa dữ liệu');
      if (u.is_active === active) throw new ConflictException(active ? 'Tài khoản đang hoạt động' : 'Tài khoản đã bị khóa');
      await c.query('UPDATE users SET is_active=$2 WHERE id=$1', [id, active]);
      if (!active) await c.query('UPDATE sessions SET revoked_at=now() WHERE user_id=$1 AND revoked_at IS NULL', [id]);
      await c.query(`INSERT INTO audit_log(actor_id, action, entity, entity_id, detail) VALUES($1::uuid,$2,'user',$3::text,$4)`,
        [adminId, active ? 'user.unlocked' : 'user.locked', id, { reason }]);
      await c.query('COMMIT');
      return { id, is_active: active };
    } catch (e) { await c.query('ROLLBACK'); throw e; } finally { c.release(); }
  }
  lock(id: string, adminId: string, reason: string) { return this.setActive(id, adminId, false, reason); }
  unlock(id: string, adminId: string, reason: string) { return this.setActive(id, adminId, true, reason); }
}

@Controller('admin/users')
@UseGuards(AuthGuard)
@Roles('admin')
export class AdminController {
  constructor(private s: AdminService) {}
  @Post(':id/lock') @HttpCode(200) lock(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser, @Body() d: LockDto) { return this.s.lock(id, u.id, d.reason); }
  @Post(':id/unlock') @HttpCode(200) unlock(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser, @Body() d: LockDto) { return this.s.unlock(id, u.id, d.reason); }
}

@Module({ providers: [AdminService], controllers: [AdminController] })
export class AdminModule {}
