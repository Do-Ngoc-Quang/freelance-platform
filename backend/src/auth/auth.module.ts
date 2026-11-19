import { BadRequestException, Body, Controller, Global, HttpCode, HttpException, HttpStatus, UseGuards, Inject, Injectable, Module, Post, Req, UnauthorizedException } from '@nestjs/common';
import { createHash, randomBytes } from 'crypto';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { IsEmail, IsIn, IsString, Length, MinLength } from 'class-validator';
import * as argon2 from 'argon2';
import * as bcrypt from 'bcryptjs';
import { Pool } from 'pg';
import { PG } from '../db';
import { AuthGuard, AuthUser, CurrentUser } from './auth';
import { ConsentInput, recordConsents } from '../legal';
import { MAILER, Mailer } from '../notifications';

class RegisterDto extends ConsentInput {
  @IsEmail() email: string;
  @IsString() @MinLength(8) password: string;
  @IsIn(['client', 'freelancer']) role: 'client' | 'freelancer'; // admin chỉ tạo thủ công
  @IsString() @MinLength(1) fullName: string;
  @IsString() @Length(2, 2) countryCode: string;
}
class LoginDto {
  @IsEmail() email: string;
  @IsString() password: string;
}

class ForgotDto { @IsEmail() email: string; }
class ResetDto {
  @IsString() @Length(20, 200) token: string;
  @IsString() @MinLength(8) newPassword: string;
}
class ChangePasswordDto {
  @IsString() currentPassword: string;
  @IsString() @MinLength(8) newPassword: string;
}

const MAX_FAILS = 5;            // số lần sai tối đa
const WINDOW = '15 minutes';    // trong cửa sổ này
const RESET_TTL = '30 minutes'; // mã đặt lại hết hạn sau
const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

@Injectable()
export class AuthService {
  constructor(@Inject(PG) private db: Pool, private jwt: JwtService, @Inject(MAILER) private mailer: Mailer) {}

  private async assertNotLocked(email: string, ip?: string) {
    const { rows } = await this.db.query(
      `SELECT count(*) FILTER (WHERE email = $1)::int AS by_email, count(*) FILTER (WHERE ip = $2)::int AS by_ip
       FROM login_failures WHERE created_at > now() - interval '${WINDOW}'`, [email, ip ?? null]);
    if (rows[0].by_email >= MAX_FAILS || (ip && rows[0].by_ip >= MAX_FAILS * 4))
      throw new HttpException('Đăng nhập sai quá nhiều lần, thử lại sau 15 phút', HttpStatus.TOO_MANY_REQUESTS);
  }

  /** Đổi mật khẩu: thu hồi mọi phiên khác (giữ phiên hiện tại nếu có). */
  private async setPassword(userId: string, password: string, keepSid?: string) {
    await this.db.query('UPDATE users SET password_hash = $1 WHERE id = $2', [await this.hash(password), userId]);
    await this.db.query(
      'UPDATE sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL AND ($2::uuid IS NULL OR id <> $2::uuid)',
      [userId, keepSid ?? null]);
  }

  async changePassword(userId: string, sid: string, d: ChangePasswordDto) {
    const { rows } = await this.db.query('SELECT password_hash FROM users WHERE id=$1 AND is_active', [userId]);
    const v = rows[0]?.password_hash ? await this.verify(d.currentPassword, rows[0].password_hash) : { ok: false };
    if (!v.ok) throw new UnauthorizedException('Mật khẩu hiện tại không đúng');
    await this.setPassword(userId, d.newPassword, sid);
  }

  /** Luôn trả về như nhau dù email có tồn tại hay không (không lộ tài khoản). */
  async forgotPassword(email: string) {
    const { rows } = await this.db.query('SELECT id, email FROM users WHERE email=$1 AND is_active AND password_hash IS NOT NULL', [email]);
    if (!rows[0]) return;
    const token = randomBytes(32).toString('hex');
    const r = await this.db.query(
      `INSERT INTO password_resets(user_id, token_hash, expires_at) VALUES($1,$2, now() + interval '${RESET_TTL}') RETURNING id`,
      [rows[0].id, sha256(token)]);
    await this.mailer.send({ key: `reset:${r.rows[0].id}`, to: rows[0].email, template: 'password.reset', data: { token } });
  }

  async resetPassword(d: ResetDto) {
    const { rows } = await this.db.query(
      `UPDATE password_resets SET used_at = now()
       WHERE token_hash = $1 AND used_at IS NULL AND expires_at > now() RETURNING user_id`, [sha256(d.token)]);
    if (!rows[0]) throw new BadRequestException('Mã đặt lại không hợp lệ hoặc đã hết hạn');
    await this.setPassword(rows[0].user_id, d.newPassword);
    await this.db.query('UPDATE password_resets SET used_at = now() WHERE user_id = $1 AND used_at IS NULL', [rows[0].user_id]);
  }

  /** Tạo phiên mới trong DB rồi ký token chứa sid. Thu hồi phiên = token hết hiệu lực ngay. */
  private async token(u: { id: string; role: string }) {
    const { rows } = await this.db.query(
      `INSERT INTO sessions(user_id, expires_at) VALUES($1, now() + interval '7 days') RETURNING id`, [u.id]);
    return this.jwt.signAsync({ sub: u.id, role: u.role, sid: rows[0].id });
  }

  private hash(password: string) {
    return argon2.hash(password, { type: argon2.argon2id });
  }

  /** Hỗ trợ băm bcrypt cũ; trả về hash mới nếu cần nâng cấp lên Argon2id. */
  private async verify(password: string, stored: string): Promise<{ ok: boolean; upgraded?: string }> {
    if (stored.startsWith('$argon2')) return { ok: await argon2.verify(stored, password) };
    const ok = await bcrypt.compare(password, stored);
    return ok ? { ok, upgraded: await this.hash(password) } : { ok };
  }

  async logout(sid: string) {
    await this.db.query('UPDATE sessions SET revoked_at = now() WHERE id = $1 AND revoked_at IS NULL', [sid]);
  }

  async logoutAll(userId: string) {
    await this.db.query('UPDATE sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL', [userId]);
  }

  async register(d: RegisterDto, meta: { ip?: string; ua?: string } = {}) {
    const hash = await this.hash(d.password);
    try {
      const { rows } = await this.db.query(
        `INSERT INTO users(email,password_hash,role,full_name,country_code)
         VALUES($1,$2,$3,$4,upper($5)) RETURNING id, role`,
        [d.email, hash, d.role, d.fullName, d.countryCode]);
      if (d.role === 'freelancer') {
        await this.db.query(`INSERT INTO freelancer_profiles(user_id, headline) VALUES($1,'')`, [rows[0].id]);
      }
      await recordConsents(this.db, rows[0].id, d, meta);
      return { token: await this.token(rows[0]) };
    } catch (e: any) {
      if (e.code === '23505') throw new BadRequestException('Email đã tồn tại');
      throw e;
    }
  }

  async login(d: LoginDto, ip?: string) {
    await this.assertNotLocked(d.email, ip);
    const { rows } = await this.db.query(
      `SELECT id, role, password_hash FROM users WHERE email=$1 AND is_active`, [d.email]);
    const u = rows[0];
    const v = u?.password_hash ? await this.verify(d.password, u.password_hash) : { ok: false };
    if (!v.ok) {
      await this.db.query('INSERT INTO login_failures(email, ip) VALUES($1,$2)', [d.email, ip ?? null]);
      throw new UnauthorizedException('Sai email hoặc mật khẩu');
    }
    await this.db.query('DELETE FROM login_failures WHERE email = $1', [d.email]);
    if (v.upgraded) await this.db.query('UPDATE users SET password_hash = $1 WHERE id = $2', [v.upgraded, u.id]);
    return { token: await this.token(u) };
  }
}

@Controller('auth')
export class AuthController {
  constructor(private s: AuthService) {}
  @Post('register') register(@Body() d: RegisterDto, @Req() req: any) {
    return this.s.register(d, { ip: req.ip, ua: req.headers?.['user-agent'] });
  }
  @Post('login') login(@Body() d: LoginDto, @Req() req: any) { return this.s.login(d, req.ip); }
  @Post('forgot-password') @HttpCode(204) forgot(@Body() d: ForgotDto) { return this.s.forgotPassword(d.email); }
  @Post('reset-password') @HttpCode(204) reset(@Body() d: ResetDto) { return this.s.resetPassword(d); }
  @Post('change-password') @HttpCode(204) @UseGuards(AuthGuard)
  change(@CurrentUser() u: AuthUser, @Body() d: ChangePasswordDto) { return this.s.changePassword(u.id, u.sid, d); }
  @Post('logout') @HttpCode(204) @UseGuards(AuthGuard)
  logout(@CurrentUser() u: AuthUser) { return this.s.logout(u.sid); }
  @Post('logout-all') @HttpCode(204) @UseGuards(AuthGuard)
  logoutAll(@CurrentUser() u: AuthUser) { return this.s.logoutAll(u.id); }
}

@Global()
@Module({
  imports: [JwtModule.register({
    global: true,
    secret: process.env.JWT_SECRET ?? (() => { throw new Error('JWT_SECRET chưa được đặt'); })(),
    signOptions: { expiresIn: '7d' },
  })],
  providers: [AuthService, AuthGuard],
  controllers: [AuthController],
  exports: [AuthGuard],
})
export class AuthModule {}
