import { BadRequestException, Body, Controller, Global, HttpCode, UseGuards, Inject, Injectable, Module, Post, Req, UnauthorizedException } from '@nestjs/common';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { IsEmail, IsIn, IsString, Length, MinLength } from 'class-validator';
import * as argon2 from 'argon2';
import * as bcrypt from 'bcryptjs';
import { Pool } from 'pg';
import { PG } from '../db';
import { AuthGuard, AuthUser, CurrentUser } from './auth';
import { ConsentInput, recordConsents } from '../legal';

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

@Injectable()
export class AuthService {
  constructor(@Inject(PG) private db: Pool, private jwt: JwtService) {}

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

  async login(d: LoginDto) {
    const { rows } = await this.db.query(
      `SELECT id, role, password_hash FROM users WHERE email=$1 AND is_active`, [d.email]);
    const u = rows[0];
    const v = u?.password_hash ? await this.verify(d.password, u.password_hash) : { ok: false };
    if (!v.ok) throw new UnauthorizedException('Sai email hoặc mật khẩu');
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
  @Post('login') login(@Body() d: LoginDto) { return this.s.login(d); }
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
